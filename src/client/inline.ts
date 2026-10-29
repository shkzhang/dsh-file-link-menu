/**
 * The inline chip layer: a path a message body names in plain prose becomes a
 * file or directory chip, once the Host confirms the path exists here.
 *
 * The markdown renderer chips a path only when a mention resolved it, so the
 * paths an answer writes as ordinary text — a deliverable list, a directory
 * the model tells the user about — render as plain text while the same path
 * chipped elsewhere acts like a file. This layer closes that gap from the DOM,
 * on the same terms the chip display layer (`enhance.ts`) already works:
 *
 * - Nothing the shell owns is removed or moved. A confirmed token is isolated
 *   with `splitText`, whose first part stays the node React tracks, and only
 *   the split-off middle node — one this layer created — is wrapped.
 * - Every chip carries the full path on `data-flm-full-path` and `title`, so
 *   the right-click menu acts on it and the display layer re-dresses it with
 *   the file-type glyph and the short name exactly as it does a mention chip
 *   (`chips.ts` recognizes `button[data-flm-inline]` as one of its shapes).
 * - Existence is the Host's word, not a guess: a token only becomes a chip
 *   after the stat route resolved it into an admitted root, so prose that
 *   merely looks like a path keeps the plain rendering.
 * - Every pass converges: a token already inside one of this layer's chips is
 *   skipped, and a token the Host refused is remembered and never asked for
 *   again. React rebuilding a message restores the raw text, and the observer
 *   simply runs again.
 */
import { FULL_PATH_ATTR } from './surfaces.ts'

/** Attribute marking a chip this layer wrapped. */
export const INLINE_ATTR = 'data-flm-inline'

/** What one confirmed path names, for the click behavior and the sheet. */
export const INLINE_KIND_ATTR = 'data-flm-kind'

/** `NodeFilter.SHOW_TEXT`, inlined: `createTreeWalker` filters by this bit, which is not `TEXT_NODE`. */
const SHOW_TEXT = 4

/**
 * Containers whose text is never a prose path.
 *
 * Tool cards and deliverable rows draw their own chips, the composer belongs
 * to the user's keystrokes, and a `<pre>` block is content to copy verbatim —
 * wrapping inside it would change what a copy yields.
 */
const EXCLUDED = [
  '[data-tool]',
  '[data-message-attachments]',
  '[data-presented-files-row]',
  '[data-produced-files-row]',
  'pre',
  'a',
  'button',
  '[contenteditable]',
  'input',
  'textarea',
  'select',
  `[${INLINE_ATTR}]`,
].join(', ')

/**
 * Characters prose dresses a path with, on either side.
 *
 * CJK punctuation included: a Chinese sentence lists paths the way an English
 * one uses commas and brackets, and the dressing is not part of the path.
 */
const DRESSING = ".,;:!?)]}>\"'`，、。．；：！？）】》」』”’"

/**
 * Characters a path candidate never contains. Whitespace and the ASCII and
 * CJK punctuation prose surrounds a path with all terminate a match; the
 * ASCII period is deliberately ABSENT, because a filename carries its own
 * dots and the trailing-dressing trim handles a sentence's period.
 */
const PATH_CHARS = "[^\\s`*'\"<>[\\](){}|,;:!?，、。．；：！？）】》」』”’“‘（《【「『]"

/** One absolute-path candidate: rooted or `~`-relative. */
const ABSOLUTE = new RegExp(`(?:/|~/)${PATH_CHARS}+`, 'gu')

/** One relative-path candidate: at least two separator-free segments. */
const RELATIVE = new RegExp(`${PATH_CHARS}+/${PATH_CHARS}+`, 'gu')

/**
 * A character that may sit immediately before a candidate: whitespace, an
 * opening quote or bracket, or the start of the text. Without this demand a
 * URL (`https://example.com/a.js`) yields its `//example.com/…` interior and
 * a relative path yields its rooted tail (`paper/sections/…` matching
 * `/sections/…`).
 */
const BEFORE_OK = /[\s`'"(\[{<“‘（《【「『]/u

/** Extensions a relative candidate must end with to be worth asking the Host. */
const RELATIVE_EXTENSION = /\.[A-Za-z0-9]{1,8}$/u

/**
 * Whether a relative candidate is specific enough to ask about.
 *
 * A bare two-word phrase (`requirements analysis`) reads like a path only to
 * this layer, so a relative token must name an extension; an absolute or
 * `~`-relative token is explicit enough without one (a directory list names
 * directories with no extension at all).
 * @param token - candidate after dressing was trimmed.
 * @returns true when the token may be asked about.
 */
function relativeAdmissible(token: string): boolean {
  return RELATIVE_EXTENSION.test(token)
}

/**
 * Trim the prose dressing off one match, from both ends.
 * @param token - the raw matched text.
 * @returns the token without leading or trailing dressing.
 */
function undressed(token: string): string {
  let start = 0
  let end = token.length
  while (start < end && DRESSING.includes(token[start]!) === true) start += 1
  while (end > start && DRESSING.includes(token[end - 1]!) === true) end -= 1
  return token.slice(start, end)
}

/**
 * Whether a token names something this layer never chips.
 *
 * URLs are links the menu already owns, and a markdown artifact (`file:` aside,
 * which the Host route itself translates) is not prose.
 * @param token - undressed candidate.
 * @returns true when the candidate is out of scope.
 */
function outOfScope(token: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/iu.test(token)
}

/**
 * Every path candidate one text node holds, with its character offsets.
 *
 * Offsets index the text node as it was read, so the caller can re-check a
 * node that changed while the Host was asked.
 * @param text - one text node's value.
 * @returns the admissible candidates, in order, offsets included.
 */
export function extractPathCandidates(text: string): readonly { readonly token: string; readonly start: number; readonly end: number }[] {
  const found: { token: string; start: number; end: number }[] = []
  const take = (pattern: RegExp, relative: boolean): void => {
    pattern.lastIndex = 0
    for (let match = pattern.exec(text); match !== null; match = pattern.exec(text)) {
      const previous = match.index > 0 ? text[match.index - 1] : undefined
      if (previous !== undefined && !BEFORE_OK.test(previous)) continue
      const raw = match[0]
      const lead = raw.length - raw.trimStart().length
      const token = undressed(raw)
      if (token.length < 3) continue
      if (outOfScope(token)) continue
      if (relative && !relativeAdmissible(token)) continue
      if (!relative && !/^[/~]/u.test(token)) continue
      if (!relative && token.startsWith('/') && (token.match(/\//gu)?.length ?? 0) < 2) continue
      const start = match.index + lead + raw.trimStart().indexOf(token)
      found.push({ token, start, end: start + token.length })
    }
  }
  take(ABSOLUTE, false)
  const claimed = found.map(candidate => [candidate.start, candidate.end] as const)
  const absolutes = found.length
  take(RELATIVE, true)
  // An absolute match already claims its whole span; a relative pattern can
  // still match the tail of one (`Users/a/…` inside `/Users/a/…`), so any
  // relative candidate inside a claimed span is the same path, not another.
  // Only the relative tail matches are dropped — the absolute candidates are
  // the claims' own owners.
  const relatives = found.slice(absolutes)
    .filter(candidate => !claimed.some(([start, end]) => candidate.start >= start && candidate.end <= end))
  return [...found.slice(0, absolutes), ...relatives]
}

/**
 * The class name an official chip of the same kind carries, to dress a wrapped
 * chip exactly like the shell dresses its own.
 *
 * The official classes are CSS-module tokens with build hashes on the local
 * names (`JXwHVq_fileLink`), so they cannot be spelled out here; a chip
 * already on the page is the only spelling that is always current. The lookup
 * prefers an inline mention chip (the shape a wrapped path most resembles) and
 * falls back to a tool path button's classes; with neither on the page the
 * wrapped chip keeps this layer's minimal sheet.
 * @returns the class attribute value to copy, or undefined when none exists.
 */
function officialChipClass(): string | undefined {
  if (typeof document === 'undefined' || document.body === null) return undefined
  // Query in priority order, first hit wins: the renderer's own inline mention
  // chip and the rendered @ reference are the shapes a wrapped path resembles.
  // A tool card's path button shares the local class name but is laid out as
  // a full row — copying its classes made every wrapped chip break its own
  // line — and `querySelector` answers in document order, so the tool button
  // must not even sit in one selector list with the inline shapes.
  for (const selector of ['code > button[title]', 'button[data-ref-chip="file"]', 'button[class*="fileMention"]']) {
    const dressed = document.querySelector(selector)?.getAttribute('class') ?? undefined
    if (dressed !== undefined && dressed !== '') return dressed
  }
  return undefined
}

/** What one chip layer attachment needs from its host. */
export interface InlineChipOptions {
  /**
   * Resolve one token to the path it names. A refusal answers null and is
   * final: the token is remembered and never asked about again.
   */
  readonly stat: (token: string) => Promise<{ readonly path: string; readonly isDirectory: boolean } | null>
  /** Act on one chip click: open a file, reveal a directory. */
  readonly open: (path: string, isDirectory: boolean) => void
}

/** Handle returned by {@link attachInlinePathChips}. */
export interface InlineChipLayer {
  /** Process everything currently on the page, once. */
  scan(): void
  /** Stop watching; chips already wrapped keep their rendering. */
  dispose(): void
}

/**
 * Watch the document and chip every confirmed path in message prose.
 *
 * The stat round trip is asynchronous, so a pass collects the candidates
 * first, asks about the ones it does not know, and wraps each answer against a
 * re-read of its text node — a node React rewrote in the meantime keeps its
 * plain rendering, and the next mutation brings it back through here.
 * @param options - stat resolver and click action.
 * @returns the scan/dispose handle.
 */
export function attachInlinePathChips(options: InlineChipOptions): InlineChipLayer {
  const known = new Map<string, { readonly path: string; readonly isDirectory: boolean } | null>()
  const asking = new Map<string, Promise<{ readonly path: string; readonly isDirectory: boolean } | null>>()
  const pending = new Set<Node>()
  let frame: number | null = null
  let disposed = false

  const ask = (token: string): Promise<{ readonly path: string; readonly isDirectory: boolean } | null> => {
    const cached = known.get(token)
    if (cached !== undefined) return Promise.resolve(cached)
    let answer = asking.get(token)
    if (answer === undefined) {
      answer = options.stat(token)
        .then(value => {
          known.set(token, value)
          asking.delete(token)
          return value
        })
        .catch(() => {
          known.set(token, null)
          asking.delete(token)
          return null
        })
      asking.set(token, answer)
    }
    return answer
  }

  /** Wrap one confirmed candidate inside its text node. */
  const wrap = (node: Text, start: number, end: number, token: string, resolved: { readonly path: string; readonly isDirectory: boolean }): void => {
    const value = node.nodeValue ?? ''
    if (value.slice(start, end) !== token) return
    // A node React already replaced keeps the plain rendering this pass; the
    // next mutation record walks it through here again.
    if (!node.isConnected) return
    const tail = node.splitText(end)
    const middle = node.splitText(start)
    const chip = node.ownerDocument!.createElement('button')
    chip.type = 'button'
    const dressed = officialChipClass()
    if (dressed !== undefined) chip.className = dressed
    chip.setAttribute(INLINE_ATTR, '')
    chip.setAttribute(INLINE_KIND_ATTR, resolved.isDirectory ? 'dir' : 'file')
    chip.setAttribute(FULL_PATH_ATTR, resolved.path)
    chip.title = resolved.path
    chip.setAttribute('aria-label', resolved.path)
    chip.addEventListener('click', () => options.open(resolved.path, resolved.isDirectory))
    middle.replaceWith(chip)
    chip.append(middle)
    void tail
  }

  /** Collect and chip every candidate one region holds. */
  const process = (root: Node): void => {
    const start = isElement(root) ? root : root.parentElement
    if (start === null || start === undefined) return
    if (typeof start.closest === 'function' && start.closest(EXCLUDED) !== null) return
    const walker = start.ownerDocument!.createTreeWalker(start, SHOW_TEXT)
    const nodes: Text[] = []
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
      const value = node.nodeValue ?? ''
      if (!value.includes('/')) continue
      const parent = node.parentElement
      if (parent === null) continue
      if (parent.closest(EXCLUDED) !== null) continue
      nodes.push(node as Text)
    }
    for (const node of nodes) {
      for (const candidate of extractPathCandidates(node.nodeValue ?? '')) {
        void ask(candidate.token).then(answer => {
          if (disposed || answer === null) return
          wrap(node, candidate.start, candidate.end, candidate.token, answer)
        })
      }
    }
  }

  const flush = (): void => {
    frame = null
    if (disposed) return
    const regions = [...pending]
    pending.clear()
    for (const node of regions) process(node)
  }

  const schedule = (node: Node): void => {
    pending.add(node)
    if (frame !== null) return
    if (typeof requestAnimationFrame === 'function') frame = requestAnimationFrame(flush)
    else if (typeof setTimeout === 'function') frame = setTimeout(flush, 0) as unknown as number
  }

  const scan = (): void => {
    if (typeof document === 'undefined' || document.body === null) return
    for (const root of document.querySelectorAll('[data-chat-flow], #root')) process(root)
  }

  const observer = typeof MutationObserver === 'function' ? new MutationObserver(records => {
    for (const record of records) schedule(record.target)
  }) : null
  observer?.observe(document.body, { childList: true, subtree: true, characterData: true })

  scan()
  return {
    scan,
    dispose: () => {
      disposed = true
      observer?.disconnect()
      if (frame !== null) {
        if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame)
        else clearTimeout(frame)
        frame = null
      }
    },
  }
}

/**
 * Whether one node has the element members this layer uses; a shape test, for
 * the same realm reasons `enhance.ts` records.
 * @param node - node to test.
 * @returns true when the node can be read as an element.
 */
function isElement(node: Node | null | undefined): node is Element {
  if (node === null || node === undefined) return false
  const candidate = node as Partial<Element>
  return typeof candidate.matches === 'function' && typeof candidate.querySelectorAll === 'function'
}

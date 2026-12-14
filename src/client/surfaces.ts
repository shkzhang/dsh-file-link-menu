/**
 * The DOM anchors this plugin claims.
 *
 * The slot map has no file/link menu hole, so the browser half watches
 * `contextmenu` in the capture phase for the menu and `click` in the same
 * phase for the attachment preview, and recognizes a target from published
 * anchors:
 *
 * - external link: `<a href="http…">` (the shell marks external links with
 *   `target="_blank"`; same-page anchors carry no such href);
 * - delivered file card: `[data-presented-files-row]` with the absolute path
 *   on the chip's `title`;
 * - produced file chip: `[data-produced-files-row]`, same `title` convention;
 * - inline path mention: a `button[title]` carrying a path-shaped title and an
 *   accessible label, which is what the markdown renderer builds for a
 *   resolved mention;
 * - rendered `@` reference: a `button[data-ref-chip="file"]` whose `title` is
 *   the whole reference token (`@path`, or `@"path with spaces"`), which is
 *   what a sent message builds for a reference the user wrote. A token that is
 *   a paste name (`paster-…`, the name `dsh-auto-paste` writes) names an
 *   attachment rather than a path, so the Host resolves it against the
 *   attachment store and a click previews it like a card;
 * - tool call argument: the path button inside a `[data-tool]` card, which
 *   prints the path as its own text and carries no `title` (read, write, and
 *   image reads all render it that way). A single file is the official
 *   `.fileLink` button or the `.dsh-claude-file-link` button `dsh-style-plus`
 *   substitutes for it; one file of a multi-file patch is the official
 *   `.fileTargetLink` button;
 * - the conversation a node sits in: `[data-conversation-session]`, the root
 *   the shell wraps every mounted conversation in, carrying its Session id. It
 *   is how a gesture on the page names the Session to act in, instead of the
 *   one that was on screen when a contribution mounted;
 * - a tool call's body (its parameters and output): the elements a card
 *   mounts it in — a body wrapper, a terminal block, a styled file row's body
 *   — and, for a card that owns an expanding row, what sits under its root
 *   outside that row (see `inToolBody`);
 * - attached file: the card the shell draws for one attachment, in the
 *   transcript (`[data-message-attachments]`) and on the composer rail (the
 *   `role="group"` rail whose items hold the card), both carrying the
 *   attachment's display name on `title`. dsh's attachment store is
 *   content-addressed, so the name is not a path: the Host resolves it, and
 *   the browser keeps the name only.
 *
 * Losing an anchor costs the affected surface only: `detectTarget` returns
 * undefined and the shell's own menu opens as usual.
 */

/** Which surface a file target came from. */
export type FileSource = 'presented' | 'produced' | 'mention' | 'tool' | 'attachment'

/** What the menu acts on. */
export type MenuTarget =
  | { readonly kind: 'link'; readonly url: string }
  | {
    readonly kind: 'file'
    readonly path: string
    readonly source: FileSource
    /** Line a position suffix named (`path:12`); vscode-family openers use it. */
    readonly line?: number
  }
  | { readonly kind: 'attachment'; readonly name: string; readonly source: 'attachment' }

/** Anchors owned by the shell's deliverable region. */
const PRESENTED_ROW = '[data-presented-files-row]'
const PRODUCED_ROW = '[data-produced-files-row]'

/** The transcript's attachment row. */
const MESSAGE_ATTACHMENTS = '[data-message-attachments]'

/**
 * Attribute the display layer stamps on a chip it shortened, carrying the full
 * path that chip still stands for.
 *
 * It lives here because this module owns the anchor vocabulary, and because it
 * is what keeps the two layers honest about each other: a shortened chip's
 * visible text is a file name, so every path read must come from the stamp
 * instead. `enhance.ts` writes it, `chips.ts` and this module read it.
 */
export const FULL_PATH_ATTR = 'data-flm-full-path'

/** `Node.TEXT_NODE`, inlined so this module reads no DOM global. */
const TEXT_NODE = 3

/** `Node.ELEMENT_NODE`, inlined for the same reason. */
const ELEMENT_NODE = 1

/**
 * The text a chip displays, EXCLUDING artwork drawn inside it.
 *
 * `textContent` recurses into the whole subtree, so it reads an SVG's drawn
 * content too — and four pieces of DSH's file-type artwork paint their label
 * with an SVG `<text>` element (`.css` draws the literal letters `CSS`, and
 * `.env`, `.ini`, and `objective-c` do the same). Read that way, a chip
 * carrying such a glyph yields the label glued to the path, which still reads
 * as a path, so the display layer writes it back: the chip grows by one copy of
 * the label every pass, without bound.
 *
 * Content inside an `<svg>` is a picture of text, never the document's text, so
 * no SVG subtree contributes here. That rule is about HTML, not about this
 * plugin's own markup, which is why nothing here needs to know which glyphs
 * exist; the rest of the tree is walked, because a produced chip's name
 * legitimately lives in a `<span>` beside its glyph.
 * @param element - the chip control.
 * @returns the concatenated text outside every SVG, trimmed.
 */
export function chipTextOf(element: Element): string {
  let text = ''
  for (const node of element.childNodes) {
    if (node.nodeType === TEXT_NODE) {
      text += node.nodeValue ?? ''
      continue
    }
    if (node.nodeType !== ELEMENT_NODE) continue
    const child = node as Element
    if (child.tagName.toLowerCase() === 'svg') continue
    text += chipTextOf(child)
  }
  return text.trim()
}

/**
 * Whether one element's class attribute holds a class whose local name ends
 * with this suffix.
 *
 * The composer rail is styled by CSS modules, so its class names carry a
 * build-hashed prefix (`Qs40hG_card`) and a multi-class element puts the local
 * name anywhere in the list; the local name is the part that survives a
 * rebuild.
 */
function classNamed(node: Element, suffix: string): boolean {
  const value = node.getAttribute('class')
  if (value === null) return false
  return value.split(/\s+/u).some(name => name.endsWith(suffix))
}

/**
 * The attachment name one card or reference carries, when it is an attachment.
 *
 * Three surfaces draw one: the transcript's attachment row, the composer's
 * pending-attachment rail, and a chip for a pasted file, which names the paste
 * by its file name alone. The first two put the display name on the card's
 * `title` and neither carries a path, so a name with a separator in it is a
 * different surface's path chip (the deliverable and mention anchors) rather
 * than an attachment.
 * @param node - the event target's element, if any.
 * @returns the attachment target, or undefined when this is not an attachment.
 */
export function attachmentTargetOf(node: Element | null): MenuTarget | undefined {
  if (node == null) return undefined
  const chip = chipTargetOf(node)
  if (chip !== undefined) return chip.kind === 'attachment' ? chip : undefined
  const card = node.closest(MESSAGE_ATTACHMENTS) !== null
    ? node.closest<HTMLElement>(`${MESSAGE_ATTACHMENTS} [title]`)
    : composerCardOf(node)
  if (card == null) return undefined
  const name = (card.getAttribute('title') ?? '').trim()
  if (name.length === 0 || name.includes('/') || name.includes('\\')) return undefined
  return { kind: 'attachment', name, source: 'attachment' }
}

/**
 * The composer rail's attachment card under one element.
 *
 * The rail is the labelled group the shell's attachment strip builds, one item
 * per pending attachment, and the card inside the item is what carries the
 * name. The same rail also holds image thumbnails, so the card is recognized
 * by that three-level position rather than by any class of its own.
 */
function composerCardOf(node: Element): HTMLElement | undefined {
  const card = node.closest<HTMLElement>('[title][class]')
  if (card == null || !classNamed(card, '_card')) return undefined
  const item = card.parentElement
  if (item == null || !classNamed(item, '_item')) return undefined
  const rail = item.parentElement
  if (rail == null || !classNamed(rail, '_rail') || rail.getAttribute('role') !== 'group') return undefined
  return card
}

/**
 * Whether one string plausibly names a filesystem path.
 *
 * Spaces are allowed: real paths carry them (`…/DSH Desktop-2.0.9.dmg`), and
 * the value usually arrives on `title`, where the renderer put the whole path.
 * Only control characters disqualify a value outright, so prose is kept out by
 * the separator-or-extension test rather than by a whitespace ban.
 * @param value - candidate string.
 * @returns true when it looks like a path rather than a sentence.
 */
export function looksLikePath(value: string): boolean {
  if (value.length === 0 || value.length > 4096) return false
  if (/[\u0000-\u001f]/u.test(value)) return false
  const trimmed = value.trim()
  return trimmed.includes('/') || trimmed.includes('\\') || /\.[A-Za-z0-9]{1,8}$/u.test(trimmed)
}

/**
 * Matching quote pair a renderer or an agent wraps a path in: `` `/tmp/a.ts` ``
 * or `"/tmp/a b.ts"`. One layer is stripped; nested decoration is not prose the
 * menu should chase.
 */
const WRAPPING_QUOTES = /^(`|'|"){1}([\s\S]*)\1$/u

/**
 * Strip one symmetric wrapping quote/backtick layer off a candidate.
 * @param value - candidate as the DOM carried it.
 * @returns the undecorated candidate.
 */
export function undecoratePath(value: string): string {
  let current = value.trim()
  for (let guard = 0; guard < 2; guard += 1) {
    const match = WRAPPING_QUOTES.exec(current)
    const inner = match?.[2]
    if (match === null || inner === undefined || inner === '') break
    current = inner
  }
  return current
}

/**
 * A position suffix an agent appends to point into a file: `:123`, `:123:45`
 * (line, line:column) or `#L123`/`#L123-L130` (web blame/coverage style). The
 * file itself is what every action needs, and the existence check would refuse
 * the decorated form, so the suffix is split off before validation.
 */
const POSITION_SUFFIX = /(?::(\d{1,7})(?::(\d{1,7}))?|:?#L\d{1,7}(?:-L?\d{1,7})?)$/u

/**
 * Split a position suffix off one candidate path.
 * @param value - candidate as the DOM carried it, already undecorated.
 * @returns the bare path plus the leading line number when a suffix named one.
 */
export function splitPosition(value: string): { path: string; line?: number } {
  const match = POSITION_SUFFIX.exec(value)
  if (match === null) return { path: value }
  const digits = match[1] ?? /#L(\d{1,7})/u.exec(match[0])?.[1]
  const line = digits === undefined ? undefined : Number.parseInt(digits, 10)
  return {
    path: value.slice(0, match.index),
    ...(line === undefined || !Number.isSafeInteger(line) ? {} : { line }),
  }
}

/**
 * Read one candidate into an acting path: strip the wrapping quote layer and
 * the position suffix (quotes may wrap the whole `path:line` token, so both
 * are stripped in turn), then apply the path shape test to what remains. A
 * URL names no local file and stays a link.
 * @param value - candidate as the DOM carried it.
 * @returns the bare path and line, or undefined when nothing path-shaped remains.
 */
export function pathCandidateOf(value: string): { path: string; line?: number } | undefined {
  if (value.length === 0 || value.length > 4096) return undefined
  if (/^[a-z][a-z\d+.-]+:\/\//iu.test(value.trim())) return undefined
  const first = splitPosition(undecoratePath(value))
  const path = undecoratePath(first.path)
  return looksLikePath(path)
    ? { path, ...(first.line === undefined ? {} : { line: first.line }) }
    : undefined
}

/** Whether one string is an absolute http(s) URL. */
export function httpUrlOf(value: string): string | undefined {
  const trimmed = value.trim()
  if (!/^https?:\/\//iu.test(trimmed)) return undefined
  try {
    const url = new URL(trimmed)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : undefined
  } catch {
    return undefined
  }
}

/**
 * Whether a selected text span names the same URL after normalization. A bare
 * selection of an origin (`https://example.com`) fails exact equality because
 * `URL.toString()` appends the root slash, and prose trails punctuation after
 * a pasted URL (`see https://example.com.`); both still name the URL.
 * @param selection - the selected text.
 * @param url - the URL the selection parses to.
 * @returns true when the selection is the URL with only such dressing.
 */
function selectionNamesUrl(selection: string, url: string): boolean {
  // Trailing dressing comes off in turns: prose punctuation after the URL, the
  // URL's own root slash, and a hostname-final dot (`example.com.` parses as a
  // valid FQDN, so the URL keeps the dot the selection never meant).
  const dress = (value: string): string => {
    let current = value.trim()
    for (let round = 0; round < 3; round += 1) {
      const next = current.replace(/[.,;:!?)]+$/u, '').replace(/\/$/u, '')
      if (next === current) break
      current = next
    }
    return current
  }
  return dress(selection) === dress(url)
}

/**
 * The name convention a pasted attachment carries, as `dsh-auto-paste` writes
 * it: `paster-<timestamp>.txt`. One pasted file is referenced by that name
 * alone, so the prefix is what tells such a reference from a workspace path.
 */
const PASTE_NAME = /^paster-[^\s/\\]{1,240}$/u

/**
 * Whether one reference token names a pasted attachment.
 * @param value - the undecorated reference token.
 * @returns true when the token is a paste name rather than a path.
 */
export function isPasteName(value: string): boolean {
  return PASTE_NAME.test(value)
}

/**
 * The path one `@` reference token carries.
 *
 * A rendered reference chip keeps the whole token on its `title` — `@path`, or
 * `@"path with spaces"` — because that token is also what the chip shows on
 * hover. Every action here needs the token alone.
 * @param title - the chip's title text.
 * @returns the undecorated token, or undefined when the title is not such a token.
 */
export function referencePathOf(title: string): string | undefined {
  const token = title.trim()
  if (!token.startsWith('@')) return undefined
  const body = token.slice(1)
  if (!body.startsWith('"')) return body.length === 0 ? undefined : body
  return body.length >= 3 && body.endsWith('"') ? body.slice(1, -1) : undefined
}

/** One recognized reference chip, with the token it carries. */
interface ReferenceChip {
  readonly chip: HTMLElement
  readonly token: string
}

/** The reference chip under one element, when it is a file reference. */
function referenceChipOf(node: Element | null): ReferenceChip | undefined {
  const chip = node?.closest<HTMLElement>('button[data-ref-chip="file"][title]')
  if (chip == null) return undefined
  const token = referencePathOf(chip.title)
  return token === undefined ? undefined : { chip, token }
}

/**
 * What one reference chip names: a pasted attachment, or a path.
 *
 * A paste is referenced by its file name, which the Host's attachment store
 * turns back into a path; anything else in a chip is a path the same file rows
 * can act on. A token that is neither stays with the shell.
 * @param node - the element a click or a right-click landed on.
 * @returns the target, or undefined when the chip names no file.
 */
function chipTargetOf(node: Element | null): MenuTarget | undefined {
  const found = referenceChipOf(node)
  if (found === undefined) return undefined
  if (isPasteName(found.token)) return { kind: 'attachment', name: found.token, source: 'attachment' }
  const candidate = pathCandidateOf(found.token)
  return candidate === undefined
    ? undefined
    : { kind: 'file', path: candidate.path, source: 'mention', ...(candidate.line === undefined ? {} : { line: candidate.line }) }
}

/**
 * The path chip under one element.
 *
 * A mention is `code > button[title]`, and the code element has its own box:
 * a right-click can land on the wrapper, so the button inside the nearest
 * `code` counts as the chip too.
 */
function chipOf(node: Element | null): HTMLElement | undefined {
  const direct = node?.closest<HTMLElement>('button[title]')
  if (direct != null) return direct
  return node?.closest('code')?.querySelector<HTMLElement>('button[title]') ?? undefined
}

/**
 * The full path one chip control stands for, read from the stamps the shell
 * and the display layer publish.
 *
 * The stamp is read BEFORE `title`: `title` holds the author's path for every
 * shape here, while the stamp is what the display layer leaves on a chip whose
 * visible text it replaced with a file name. A shortened chip's text is a name,
 * and acting on it would resolve a different file or none at all.
 * @param control - the path-carrying button.
 * @returns the full path, or undefined when the control publishes none.
 */
function stampedPathOf(control: HTMLElement): { path: string; line?: number } | undefined {
  const stamped = control.getAttribute(FULL_PATH_ATTR)
  if (stamped !== null && stamped !== '') return pathCandidateOf(stamped) ?? undefined
  const title = control.title.trim()
  return title === '' ? undefined : pathCandidateOf(title) ?? undefined
}

/**
 * The file chip under one element, when it is a declared, mentioned, or
 * referenced path.
 */
function fileTargetOf(node: Element | null): MenuTarget | undefined {
  const chip = chipOf(node)
  if (chip == null) return undefined
  // A rendered `@` reference keeps the whole token on its `title`, so its target
  // is read out of the token; `data-ref-chip` is what marks it as one.
  if (chip.dataset.refChip === 'file') return chipTargetOf(node)
  // The markdown renderer's own file-link chip (`button.fileMention.fileLink`,
  // `title` = the fragment-free workspace path): citations like
  // `[appendix.tex:395](paper/sections/appendix.tex#L395)` render as one, and
  // the `:395` in the citation lives ONLY on the visible text — the DOM drops
  // it. Legacy inline mentions instead carry any position on their `title`.
  const markdownChip = isMarkdownFileLinkChip(chip)
  const found = markdownChip
    ? pathCandidateOf(chip.getAttribute('title') ?? '')
    : stampedPathOf(chip)
  if (found === undefined) return undefined
  const textLine = markdownChip ? splitPosition(chipTextOf(chip)).line : undefined
  const line = textLine ?? found.line
  const target = (source: FileSource): MenuTarget => ({
    kind: 'file',
    path: found.path,
    source,
    ...(line === undefined ? {} : { line }),
  })
  if (chip.closest(PRESENTED_ROW) !== null) return target('presented')
  if (chip.closest(PRODUCED_ROW) !== null) return target('produced')
  // Inline mentions and markdown file links are the remaining `button[title]`
  // shapes the renderer builds with a full path; everything else keeps its menu.
  if (!markdownChip && chip.getAttribute('aria-label') === null) return undefined
  return target('mention')
}

/**
 * Whether one button is the markdown renderer's file-link chip: CSS-module
 * class names keep their local tail (`…_fileMention` / `…_fileLink`).
 * @param chip - the candidate `button[title]`.
 * @returns true when a class token names the markdown file-link shapes.
 */
function isMarkdownFileLinkChip(chip: HTMLElement): boolean {
  for (const token of chip.classList) {
    // CSS-module hashes land on either side of the local name depending on
    // the bundling package (`JXwHVq_fileLink` here, `_fileMention_uddqf_85`
    // there), so the check is a containment, not an anchor.
    if (token.includes('fileMention') || token.includes('fileLink')) return true
  }
  return false
}
/**
 * The path button one tool card renders for the file its call names.
 *
 * A bare basename is deliberately not enough here: the Host resolves a
 * relative path against the workspace root, and resolving an ambiguous
 * basename could open a different file than the card shows. A chip the display
 * layer shortened is exempt from that rule — its stamp is the author's own
 * path, so there is nothing ambiguous left to resolve.
 */
function toolTargetOf(node: Element | null): MenuTarget | undefined {
  const card = node?.closest('[data-tool]')
  if (card == null) return undefined
  const button = node?.closest('button')
  if (button == null || !card.contains(button)) return undefined
  const stamped = button.getAttribute(FULL_PATH_ATTR)
  // A tool button publishes no `title`: its path is the button's own text until
  // the display layer shortens it, and the stamp is what remains authoritative
  // afterwards. The text is read as text NODES because a glyph drawn inside the
  // chip contributes letters of its own — the `.css` artwork literally paints
  // `CSS` with an SVG `<text>` element — and those letters are not a path.
  const raw = stamped !== null && stamped !== ''
    ? stamped
    : chipTextOf(button)
  const found = pathCandidateOf(raw)
  if (found === undefined) return undefined
  // An untouched chip carries the path as its text, where a separator is
  // required so a path-shaped word in prose never becomes a file target.
  if (stamped === null || stamped === '') {
    if (!found.path.includes('/')) return undefined
  }
  return { kind: 'file', path: found.path, source: 'tool', ...(found.line === undefined ? {} : { line: found.line }) }
}

/**
 * Recognize the right-click target.
 * @param node - the event target's element, if any.
 * @param selection - current selection text, for right-clicking a bare URL.
 * @returns the target, or undefined when the event must stay with the shell.
 */
export function detectTarget(node: Element | null, selection = ''): MenuTarget | undefined {
  const anchor = node?.closest<HTMLAnchorElement>('a[href]')
  if (anchor != null) {
    // The property is the resolved address, so a same-page `#anchor` or a
    // relative link would read as an absolute URL and steal the shell's own
    // navigation menu. Only the authored value decides.
    const authored = anchor.getAttribute('href') ?? ''
    const url = httpUrlOf(authored)
    if (url !== undefined) return { kind: 'link', url }
    // A `file:` anchor names a local file the Host knows how to translate.
    if (authored.startsWith('file:')) return { kind: 'file', path: authored, source: 'mention' }
    // A markdown link to a workspace file — the shape agents emit for
    // citations (`paper/sections/04_experiments.tex#L34`) — is a file target:
    // the fragment supplies the line for editors that jump, and the Host
    // resolves the relative path against the workspace root.
    const linked = linkedFileOf(authored)
    if (linked !== undefined) {
      return { kind: 'file', path: linked.path, source: 'mention', ...(linked.line === undefined ? {} : { line: linked.line }) }
    }
  }
  const selectionUrl = httpUrlOf(selection)
  if (selectionUrl !== undefined && selectionNamesUrl(selection, selectionUrl)) return { kind: 'link', url: selectionUrl }
  return fileTargetOf(node) ?? attachmentTargetOf(node) ?? toolTargetOf(node)
}

/**
 * Read one relative anchor href as a workspace file target.
 * @param authored - the href exactly as authored (attribute value).
 * @returns the path with any position fragment (`#L34`, `#L12-L30`) or line
 * suffix (`:34`) split off, or undefined when the href names no path.
 */
export function linkedFileOf(authored: string): { path: string; line?: number } | undefined {
  const trimmed = authored.trim()
  if (trimmed === '' || trimmed.startsWith('file:')) return undefined
  // Any scheme (https:, mailto:, …) is not a workspace path; the http shapes
  // were already handled as links by the caller.
  if (/^[a-z][a-z\d+.-]*:/iu.test(trimmed)) return undefined
  const hashIndex = trimmed.indexOf('#')
  const rawPath = hashIndex === -1 ? trimmed : trimmed.slice(0, hashIndex)
  const fragment = hashIndex === -1 ? '' : trimmed.slice(hashIndex + 1)
  // A `#L34`/`#L34-L90` fragment is an editor jump, not part of the path;
  // any other fragment is dropped the same way (an anchor hash never names
  // file content).
  const fragmentLine = /^L(\d{1,7})(?:-L?\d{1,7})?$/u.exec(fragment)?.[1]
  let decoded = rawPath
  try {
    decoded = decodeURIComponent(rawPath)
  } catch {
    // A href the renderer percent-encoded without valid escapes stays raw.
  }
  const found = pathCandidateOf(decoded)
  if (found === undefined) return undefined
  // A file-ish last segment (carries a dot) is required: an extensionless
  // relative href may be same-app navigation, which stays with the shell.
  const lastSegment = found.path.split(/[\\/]/u).filter(Boolean).at(-1) ?? ''
  if (!lastSegment.includes('.')) return undefined
  const fragmentNumber = fragmentLine === undefined ? undefined : Number.parseInt(fragmentLine, 10)
  const line = fragmentNumber ?? found.line
  return { path: found.path, ...(line === undefined ? {} : { line }) }
}

/**
 * The element a node stands for: itself when it is one, otherwise its parent.
 * @param node - element or text node.
 * @returns the element, or null when the node has none.
 */
function elementOf(node: Node | null | undefined): Element | null {
  if (node === null || node === undefined) return null
  return node.nodeType === ELEMENT_NODE ? node as Element : node.parentElement
}

/** Every mounted conversation root; the value is the conversation's Session id. */
const CONVERSATION_SESSION = '[data-conversation-session]'

/**
 * The Session of the conversation a node sits in.
 *
 * The shell mounts more than one conversation at a time (the main chat and a
 * side conversation, or the previous Session while the next one mounts), and a
 * Session captured when a contribution was injected describes whichever of them
 * mounted last. The root is read per gesture instead, so a click resolves its
 * paths against the Session the user is actually looking at.
 * @param node - the node a gesture landed on.
 * @returns the Session id, or undefined outside every conversation.
 */
export function sessionOf(node: Node | null | undefined): string | undefined {
  const conversation = elementOf(node)?.closest(CONVERSATION_SESSION)
  const id = conversation?.getAttribute('data-conversation-session') ?? undefined
  return id === undefined || id === '' ? undefined : id
}

/** Elements a tool card mounts its parameter and output body inside. */
const TOOL_BODY = '.dsh-claude-file-body, [class*="_bodyWrap"], [data-terminal], [data-body]'

/** A tool card's root: the official row, the terminal card, and a styled file row. */
const TOOL_CARD = '[data-tool], [data-sample]'

/** The layout slot the shell mounts one tool call in. */
const TOOL_CALL = '[data-slot="tool.call.toolview"], [data-chat-call-id]'

/**
 * Whether a node sits in a tool call's body — its parameters and output — as
 * opposed to the description line the card collapses to.
 *
 * A card mounts its body in one of two places, and each is recognized by what
 * it is rather than by where it is not:
 *
 * - beside the description row, inside an element that names itself a body:
 *   the official body wrapper, a terminal block, a styled file row's body.
 *   That is the positive evidence, and it is what a body always carries.
 * - or, for a disclosure card whose body wrapper carries no such name,
 *   anywhere under the card root outside the row — but only once the card is
 *   known to be a disclosure, which is read off the card itself (it owns an
 *   expanding row). A card with no row has no body to speak of, and nothing
 *   under it is ever taken for one.
 *
 * The description line is inside the element that expands the card
 * (`[aria-expanded]`), so reaching that element settles the question. A body
 * element alone is not enough for a card that mounts its body beside the card
 * root (a terminal card): the walk must then still reach a tool call, so
 * prose in a container that happens to share such a class is never taken for
 * a tool body.
 * @param node - the node a scan or a gesture is looking at.
 * @returns true when the node belongs to a tool call's body.
 */
export function inToolBody(node: Node | null | undefined): boolean {
  let body = false
  for (let element = elementOf(node); element !== null; element = element.parentElement) {
    if (element.matches(TOOL_BODY)) body = true
    if (element.hasAttribute('aria-expanded')) return false
    if (element.matches(TOOL_CARD)) return body || element.querySelector('[aria-expanded]') !== null
    if (element.matches(TOOL_CALL)) return body
  }
  return false
}

/** What the menu anchor code reads off a pointer or keyboard gesture. */
export interface GesturePoint {
  readonly clientX: number
  readonly clientY: number
  readonly target: EventTarget | null
}

/** The controls a file or link gesture names, nearest first. */
const GESTURE_ANCHOR = 'button, a, [role="button"]'

/**
 * The viewport point a gesture opens the menu at.
 *
 * A pointer gesture carries its own position. One with no position — the
 * keyboard's context-menu key, or an event a script synthesized — reports
 * `(0, 0)`, which is a coordinate like any other and would park the menu in the
 * viewport's top-left corner, far from whatever was aimed at. The shell's own
 * menu trigger treats that pair as "no position" and falls back to the bottom
 * left of the control the gesture named; this does the same, so both menus
 * answer a keyboard gesture alike.
 * @param event - the `contextmenu` event.
 * @returns the viewport point to anchor the menu at.
 */
export function menuPointOf(event: GesturePoint): { readonly x: number; readonly y: number } {
  if (event.clientX !== 0 || event.clientY !== 0) return { x: event.clientX, y: event.clientY }
  const element = elementOf(event.target as Node | null)
  const anchor = element?.closest(GESTURE_ANCHOR) ?? element
  const rect = anchor?.getBoundingClientRect()
  if (rect === undefined || (rect.width === 0 && rect.height === 0)) return { x: 0, y: 0 }
  return { x: rect.left, y: rect.bottom }
}

/**
 * The path chips this plugin re-dresses: recognition, and the display name
 * each one shows in place of its path.
 *
 * The shell draws a file path in four places and exposes no slot to change how
 * any of them renders, so the enhancement layer reads the same DOM anchors the
 * menu reads and rewrites the chip in place:
 *
 * - tool call argument: the path button inside a `[data-tool]` card, which
 *   prints a relativized path as its own text, with no `title`. The shell draws
 *   a single file as a `fileLink` button and one file of a multi-file patch as
 *   a `fileTargetLink` button, both under a build-hashed class prefix;
 *   `dsh-style-plus` substitutes its own `dsh-claude-file-link` button, which
 *   keeps the path in a span of its own.
 * - inline path mention: `code > button[title]` with an accessible label —
 *   what the markdown renderer builds for a token the mention vocabulary
 *   resolved. `title` is the full path and the text is the authored token.
 * - rendered `@` reference: `button[data-ref-chip="file"][title]`, whose
 *   `title` is the whole token (`@path`, or `@"path with spaces"`). A token
 *   that is a paste name (`paster-…`, written by `dsh-auto-paste`) names an
 *   attachment rather than a path and is left alone.
 * - produced file chip: `[data-produced-files-row] button[title]`, which
 *   already prints the basename and draws a coarse category glyph.
 *
 * A delivered file card (`[data-presented-files-row]`) is deliberately not a
 * candidate: it already draws the file-type glyph and the basename.
 *
 * Recognition is narrow on purpose — a chip this module does not recognize
 * keeps the shell's own rendering exactly.
 */
import type { IconStyle } from '../shared.ts'
import { FULL_PATH_ATTR, chipTextOf, isPasteName, looksLikePath, pathCandidateOf, referencePathOf } from './surfaces.ts'

/** Ids the code artwork bakes into its gradients and clip paths. */
const ICON_ID_TOKEN = /dsh-code-icon-[A-Za-z0-9]+/gu

/**
 * Scope one glyph's embedded ids to a single instance.
 *
 * The suffix is APPENDED to each original id rather than replacing it. One
 * piece of artwork declares several — `dsh-code-icon-r0a`, `dsh-code-icon-r0b`,
 * one per gradient — and its shapes reference them by `url(#…)`, so collapsing
 * several ids onto one shared value would leave part of the artwork pointing at
 * a gradient that no longer exists.
 * @param markup - the cached markup for one file type.
 * @param instance - what marks this copy: a number for a stamped chip, a
 *   letter-prefixed token for a surface that renders the markup itself.
 * @returns the markup with every embedded id scoped to the instance.
 */
export function scopeIconIds(markup: string, instance: string | number): string {
  return markup.replace(ICON_ID_TOKEN, id => `${id}-flm${String(instance)}`)
}

/**
 * Which surface a recognized chip belongs to.
 *
 * `tool` covers every path button a tool card's description line draws, whoever
 * drew it: the shell's own single-file and per-file links, and the one a style
 * plugin substitutes. All three print the path as text and carry no `title`.
 */
export type ChipShape = 'tool' | 'mention' | 'reference' | 'produced'

/**
 * Builds the glyph one chip shows.
 * @param path - the full path the chip stands for.
 * @param style - the artwork the `iconStyle` setting asks for.
 * @param directory - whether the chip names a directory.
 * @returns the glyph element, or null when that artwork is unavailable.
 */
export type GlyphBuilder = (path: string, style: IconStyle, directory: boolean) => Element | null

/** One recognized chip with the facts the enhancer needs. */
export interface ChipTarget {
  /** The control to re-dress. */
  readonly element: HTMLElement
  /** Which surface this chip is, deciding how its path is read. */
  readonly shape: ChipShape
  /**
   * The full path the chip stands for. Where the shell publishes one it comes
   * from `title`; on a tool button, from the stamp a previous pass left;
   * otherwise from the button's own text.
   */
  readonly path: string
  /** Whether the chip names a directory, which only a wrapped inline chip declares. */
  readonly directory: boolean
}

/** Attribute marking a chip this plugin already re-dressed. */
export const ENHANCED_ATTR = 'data-flm-enhanced'

/**
 * Attribute marking the glyph this plugin stamped.
 *
 * Declared here rather than beside the glyph builder (`icons.ts`) so the
 * recognition and re-dress layers stay free of the shared primitives module:
 * that module is a browser ESM build importing CSS, which the plugin's own
 * suite cannot load, and the layers under test must not drag it in.
 */
export const ICON_ATTR = 'data-flm-icon'

/**
 * Attribute recording the display name this plugin wrote on a chip.
 *
 * It is what tells the layer's own shortened text from a path the shell wrote
 * afterwards: React rewrites a chip's text whenever its props change, and
 * without that distinction a re-rendered chip would keep showing the name
 * recorded before the change.
 */
export const SHOWN_NAME_ATTR = 'data-flm-shown'

/**
 * Attribute recording the path this plugin built the chip's glyph for.
 *
 * A chip whose file type changes would otherwise keep the glyph it had: a
 * produced chip's name sits in a span React updates on its own, so the
 * button's children — and the glyph among them — are never touched by that
 * update. Comparing this recorded path against the current one is what makes
 * the glyph follow the type instead of continuing to describe the file the
 * chip used to name.
 */
export const ICON_PATH_ATTR = 'data-flm-icon-for'

/**
 * Attribute recording the artwork a chip's glyph was drawn in (an `IconStyle`).
 *
 * A glyph is rebuilt when the setting moves off the style that drew it, and a
 * glyph with no recorded style — one a page kept from an earlier version — is
 * rebuilt once so the record exists.
 */
export const ICON_STYLE_ATTR = 'data-flm-icon-style'

/** Every chip shape, as one selector for a scan pass. */
export const CHIP_SELECTOR = [
  '[data-tool] button[class*="_fileLink"]',
  '[data-tool] button[class*="_fileTargetLink"]',
  'button.dsh-claude-file-link',
  '[data-produced-files-row] button[title]',
  'code > button[title]',
  'button[data-ref-chip="file"][title]',
  'button[data-flm-inline]',
].join(', ')

/**
 * Whether one element's class attribute holds a class whose local name
 * contains this token.
 *
 * Chip classes carry a build hash on the local name, and the bundling package
 * decides which side it lands on: the old build prefixed it
 * (`JXwHVq_fileLink`), the current one suffixes it
 * (`_fileLink_1ypvv_59`). An anchored match read only one side and stopped
 * recognizing tool-card path buttons after the app update — the same
 * containment reading `surfaces.ts` applies to the composer rail and the
 * markdown chip.
 * @param node - element to test.
 * @param token - local-name token, leading underscore included.
 * @returns true when the class list holds a matching local name.
 */
function classNamed(node: Element, token: string): boolean {
  const value = node.getAttribute('class')
  if (value === null) return false
  return value.split(/\s+/u).some(name => name.includes(token))
}

/** Whether a value uses either path separator. */
function hasSeparator(value: string): boolean {
  return value.includes('/') || value.includes('\\')
}

/** Whether a file path ends in the canonical skill entry name. */
export function isSkillFile(path: string): boolean {
  return /(?:^|[/\\])SKILL\.md$/u.test(path)
}

/**
 * The name a chip displays for a path. For a skill entry, use the enclosing
 * directory when the path supplies a name for it.
 *
 * A path with no separator is already a name. Trailing separators (a directory
 * reference) are dropped so a path that had content never renders empty.
 * @param path - the full path the chip stands for.
 * @param directory - whether the chip names a directory.
 * @returns the display name, or the input when it names no segment.
 */
export function displayNameOf(path: string, directory = false): string {
  if (!directory && isSkillFile(path)) {
    const parent = path.split(/[/\\]+/u).at(-2)
    if (parent && parent !== '.' && parent !== '..' && !/^[a-z]:$/iu.test(parent)) return parent
  }
  const trimmed = path.replace(/[/\\]+$/u, '')
  if (trimmed === '') return path
  if (!hasSeparator(trimmed)) return trimmed
  const name = trimmed.slice(Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\')) + 1)
  return name === '' ? trimmed : name
}

/**
 * The full path one chip stands for, when the chip is one this plugin owns.
 *
 * A tool button prints a relativized path — enough to act on, but the stamp a
 * previous pass left is preferred so an already-shortened chip keeps reporting
 * the real path. The other shapes publish the author's path on `title`, except
 * a reference chip, whose `title` is the whole `@` token and is undecorated
 * through `referencePathOf`.
 * @param element - candidate chip control.
 * @param shape - the surface it belongs to.
 * @returns the path, or undefined when this chip carries none.
 */
function pathOf(element: HTMLElement, shape: ChipShape): string | undefined {
  if (shape === 'reference') {
    // A rendered `@` reference keeps the whole token on its `title`, and that
    // title is not rewritten by the display layer, so it stays the source.
    const token = referencePathOf((element.getAttribute('title') ?? '').trim())
    // A paste names an attachment, and a token that is not path-shaped names no
    // file: neither gets a file-type glyph.
    if (token === undefined || isPasteName(token)) return undefined
    const candidate = pathCandidateOf(token)
    return candidate !== undefined && (hasSeparator(token) || looksLikePath(token)) ? candidate.path : undefined
  }
  const title = (element.getAttribute('title') ?? '').trim()
  // Read as text NODES, never `textContent`: a glyph drawn inside the chip
  // contributes letters of its own (`chipTextOf` explains the runaway this
  // caused), and those letters must never be mistaken for the path.
  const text = chipTextOf(element)
  const stamped = element.getAttribute(FULL_PATH_ATTR)
  const shown = element.getAttribute(SHOWN_NAME_ATTR)
  // The shell rewrote this chip's text after this layer shortened it — React
  // does that whenever a prop changes, and a streaming call's arguments grow
  // character by character. The stamp is stale, so the visible text is the
  // path again; it is preferred over the stamp rather than hidden by it.
  if (stamped !== null && stamped !== '' && shown !== null && shown !== '' && text !== shown
    && looksLikePath(text)) {
    return pathCandidateOf(text)?.path
  }
  if (stamped !== null && stamped !== '') return pathCandidateOf(stamped)?.path
  if (title !== '' && looksLikePath(title)) return pathCandidateOf(title)?.path
  if (shape !== 'tool') return undefined
  return looksLikePath(text) ? pathCandidateOf(text)?.path : undefined
}

/**
 * Whether one node has the element members this module reads.
 *
 * A shape test rather than `instanceof`: a node from another realm carries the
 * same members without sharing this realm's constructors.
 * @param node - node to test.
 * @returns true when the node can be queried and read as an element.
 */
function isElement(node: Element | null): node is HTMLElement {
  if (node === null) return false
  const candidate = node as Partial<HTMLElement>
  return typeof candidate.closest === 'function'
    && typeof candidate.getAttribute === 'function'
    && typeof candidate.querySelector === 'function'
}

/** The style plugin's substitute for a tool card's path button. */
const CLAUDE_FILE_LINK = 'dsh-claude-file-link'

/**
 * Which surface one element is a chip of, if any.
 *
 * A chip the inline layer wrapped (`inline.ts`) is asked about first: it is
 * dressed with the official chip classes, and a copy that lands inside a
 * `[data-tool]` card would otherwise be taken for the card's own button. Its
 * stamp and `title` carry the full path the Host resolved, which is how a
 * mention is read.
 * @param element - element a scan pass found under {@link CHIP_SELECTOR}.
 * @returns the shape, or undefined when this is not one of our chips.
 */
function shapeOf(element: HTMLElement): ChipShape | undefined {
  if (element.dataset.flmInline !== undefined) return 'mention'
  if (element.closest('[data-tool]') !== null
    && (classNamed(element, '_fileLink') || classNamed(element, '_fileTargetLink') || element.classList.contains(CLAUDE_FILE_LINK))) {
    return 'tool'
  }
  if (element.closest('[data-produced-files-row]') !== null) return 'produced'
  if (element.dataset.refChip === 'file') return 'reference'
  // Inline mentions are the remaining `button[title]` the markdown renderer
  // builds with a path and an accessible label; every other button keeps its
  // rendering.
  if (element.parentElement?.tagName === 'CODE' && element.getAttribute('aria-label') !== null) return 'mention'
  return undefined
}

/**
 * Recognize the chip one element is, if any.
 * @param element - element a scan pass found under {@link CHIP_SELECTOR}.
 * @returns the chip target, or undefined when this is not one of our shapes.
 */
export function recognizeChip(element: Element | null): ChipTarget | undefined {
  if (!isElement(element)) return undefined
  const shape = shapeOf(element)
  if (shape === undefined) return undefined
  const path = pathOf(element, shape)
  return path === undefined
    ? undefined
    : { element, shape, path, directory: element.dataset.flmKind === 'dir' }
}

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
import type { IconStyle } from '../shared.ts';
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
export declare function scopeIconIds(markup: string, instance: string | number): string;
/**
 * Which surface a recognized chip belongs to.
 *
 * `tool` covers every path button a tool card's description line draws, whoever
 * drew it: the shell's own single-file and per-file links, and the one a style
 * plugin substitutes. All three print the path as text and carry no `title`.
 */
export type ChipShape = 'tool' | 'mention' | 'reference' | 'produced';
/**
 * Builds the glyph one chip shows.
 * @param path - the full path the chip stands for.
 * @param style - the artwork the `iconStyle` setting asks for.
 * @param directory - whether the chip names a directory.
 * @returns the glyph element, or null when that artwork is unavailable.
 */
export type GlyphBuilder = (path: string, style: IconStyle, directory: boolean) => Element | null;
/** One recognized chip with the facts the enhancer needs. */
export interface ChipTarget {
    /** The control to re-dress. */
    readonly element: HTMLElement;
    /** Which surface this chip is, deciding how its path is read. */
    readonly shape: ChipShape;
    /**
     * The full path the chip stands for. Where the shell publishes one it comes
     * from `title`; on a tool button, from the stamp a previous pass left;
     * otherwise from the button's own text.
     */
    readonly path: string;
    /** Whether the chip names a directory, which only a wrapped inline chip declares. */
    readonly directory: boolean;
}
/** Attribute marking a chip this plugin already re-dressed. */
export declare const ENHANCED_ATTR = "data-flm-enhanced";
/**
 * Attribute marking the glyph this plugin stamped.
 *
 * Declared here rather than beside the glyph builder (`icons.ts`) so the
 * recognition and re-dress layers stay free of the shared primitives module:
 * that module is a browser ESM build importing CSS, which the plugin's own
 * suite cannot load, and the layers under test must not drag it in.
 */
export declare const ICON_ATTR = "data-flm-icon";
/**
 * Attribute recording the display name this plugin wrote on a chip.
 *
 * It is what tells the layer's own shortened text from a path the shell wrote
 * afterwards: React rewrites a chip's text whenever its props change, and
 * without that distinction a re-rendered chip would keep showing the name
 * recorded before the change.
 */
export declare const SHOWN_NAME_ATTR = "data-flm-shown";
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
export declare const ICON_PATH_ATTR = "data-flm-icon-for";
/**
 * Attribute recording the artwork a chip's glyph was drawn in (an `IconStyle`).
 *
 * A glyph is rebuilt when the setting moves off the style that drew it, and a
 * glyph with no recorded style — one a page kept from an earlier version — is
 * rebuilt once so the record exists.
 */
export declare const ICON_STYLE_ATTR = "data-flm-icon-style";
/** Every chip shape, as one selector for a scan pass. */
export declare const CHIP_SELECTOR: string;
/** Whether a file path ends in the canonical skill entry name. */
export declare function isSkillFile(path: string): boolean;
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
export declare function displayNameOf(path: string, directory?: boolean): string;
/**
 * Recognize the chip one element is, if any.
 * @param element - element a scan pass found under {@link CHIP_SELECTOR}.
 * @returns the chip target, or undefined when this is not one of our shapes.
 */
export declare function recognizeChip(element: Element | null): ChipTarget | undefined;
//# sourceMappingURL=chips.d.ts.map
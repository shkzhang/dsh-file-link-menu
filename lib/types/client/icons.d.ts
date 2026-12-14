/**
 * The file-type glyph stamped onto a path chip, in the artwork the `iconStyle`
 * setting names.
 *
 * Both artworks are DSH's own, drawn by the shared
 * `@deepseek-ai/dsh-client-ui-primitives` module the shell seeds into its
 * module table (the same module the menu draws its chrome from); no third-party
 * icon set is involved:
 *
 * - `dsh`: `FileTypeIcon`, the colored file-type artwork the shell's own file
 *   cards draw. Reusing it keeps one artwork owner — a `.tsx` chip shows the
 *   React mark, a `.md` chip the Markdown mark, and a category a later shell
 *   release adds appears without a change here.
 * - `mono`: one outline icon per coarse category (folder, code, data,
 *   document), stroked in the chip's own text color, for a reader who wants
 *   the chips quiet.
 * - `none`: no glyph; the chip is its text alone.
 *
 * Skill entries use the shell's skill outline in either visible style.
 *
 * The DOM layers stamp a glyph element into a tree React does not own, so the
 * artwork for those is rendered once into a detached React root and cached as
 * markup. Three details keep that safe:
 *
 * - `useId` answers the SAME value on every render into a reused root, so a
 *   code type whose artwork carries gradients would emit one id for every chip
 *   on the page. `url(#…)` resolves to the first match in the document, so
 *   removing that first chip would strip the fill from all the others. Each
 *   instance therefore mints its own ids.
 * - The root stays detached, so this render never touches the page's own React
 *   tree.
 * - `flushSync` does not flush while React is rendering, so a call made from
 *   inside a React render would read the artwork of the call before it. The
 *   render refuses to cache in that case, and a surface React renders takes
 *   the artwork as a node instead, which React draws with ids of its own.
 *
 * A composition without a primitive gets no glyph; the chip keeps its text,
 * which is what the chip is for.
 */
import { type ComponentType, type ReactNode } from 'react';
import type { IconStyle } from '../shared.ts';
import { ICON_ATTR, type GlyphBuilder } from './chips.ts';
export { ICON_ATTR };
/** Props every glyph primitive takes. */
interface GlyphProps {
    readonly size?: number;
    readonly className?: string;
}
/** One glyph primitive, whatever artwork it draws. */
type GlyphComponent = ComponentType<GlyphProps>;
/** The coarse categories the monochrome artwork is drawn for. */
export type MonoCategory = 'folder' | 'code' | 'data' | 'document';
/**
 * The category a monochrome glyph is drawn for.
 *
 * A directory is a folder whatever its name. A file is classified by its final
 * suffix only: source and markup are code, structured data and configuration
 * are data, and everything else — prose, office documents, images, a file with
 * no suffix — is a document. That is as fine as a four-glyph set can honestly
 * go; the colored artwork is the one that tells a React file from a Markdown
 * one.
 * @param path - the full path the chip stands for.
 * @param directory - whether the chip names a directory.
 * @returns the category.
 */
export declare function monoCategoryOf(path: string, directory: boolean): MonoCategory;
/**
 * The shell's outline link icon, the mark this plugin's own seats wear.
 * @returns the icon component, or undefined when the shell exports none.
 */
export declare const linkIconOf: () => GlyphComponent | undefined;
/** One icon source: the chip layers' builder and the node a React surface renders. */
export interface IconSource {
    /** Builds one glyph element per chip, or null when it cannot. */
    readonly elementFor: GlyphBuilder;
    /** The React node that draws one glyph, for a surface React renders. */
    readonly nodeFor: (path: string, style: IconStyle, directory: boolean) => ReactNode;
}
/**
 * Build an icon source backed by one cache.
 * @returns the glyph builder and the node a React surface renders.
 */
export declare function createIconFactory(): IconSource;
//# sourceMappingURL=icons.d.ts.map
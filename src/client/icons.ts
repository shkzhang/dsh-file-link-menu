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
import { createElement, type ComponentType, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { flushSync } from 'react-dom'
import * as primitives from '@deepseek-ai/dsh-client-ui-primitives'
import type { IconStyle } from '../shared.ts'
import { ICON_ATTR, isSkillFile, scopeIconIds, type GlyphBuilder } from './chips.ts'

export { ICON_ATTR }

/** Size handed to the primitive; the chip's stylesheet scales the glyph. */
const RENDER_SIZE = 16

/** Props every glyph primitive takes. */
interface GlyphProps {
  readonly size?: number
  readonly className?: string
}

/** One glyph primitive, whatever artwork it draws. */
type GlyphComponent = ComponentType<GlyphProps>

/**
 * One piece of artwork: the key its markup is cached under, and the node that
 * draws it.
 */
interface GlyphArtwork {
  /** The artwork style and what it was drawn for, as one cache key. */
  readonly key: string
  /** The node the shell's primitive renders. */
  readonly draw: () => ReactNode
}

/** The coarse categories the monochrome artwork is drawn for. */
export type MonoCategory = 'folder' | 'code' | 'data' | 'document'

/**
 * Export names of each category's outline icon, newest naming first.
 *
 * A shell release renames its icon components when it redraws them
 * (`IconCodeOutline16` before 0.2.2, `IconCodeOutlineRegular` since), so no
 * one release's published typings can name the other's. The name is resolved
 * at runtime against whichever module the shell seeded, and a shell that has
 * none of a category's names draws no monochrome glyph.
 */
const MONO_ICONS: Readonly<Record<MonoCategory, readonly string[]>> = {
  folder: ['IconFolderCloseRegular', 'IconFolderClose16'],
  code: ['IconCodeOutlineRegular', 'IconCodeOutline16'],
  data: ['IconDatabaseOutlineRegular', 'IconDatabaseOutline16'],
  document: ['IconListPenOutlineRegular', 'IconListPenOutline16'],
}

/** Export names of the outline link icon, newest naming first, for the same reason. */
const LINK_ICONS: readonly string[] = ['IconLinkOutlineRegular', 'IconLinkOutline16']
const SKILL_ICONS: readonly string[] = ['IconSkillOutlineRegular', 'IconSkillOutline16']

/** Suffixes of source and markup files, which the monochrome code glyph covers. */
const CODE_SUFFIXES: ReadonlySet<string> = new Set([
  'ts', 'tsx', 'mts', 'cts', 'js', 'jsx', 'mjs', 'cjs', 'py', 'rb', 'go', 'rs', 'java', 'kt', 'kts', 'swift',
  'c', 'h', 'cc', 'cpp', 'cxx', 'hpp', 'hh', 'cs', 'fs', 'php', 'pl', 'lua', 'r', 'scala', 'dart', 'clj',
  'ex', 'exs', 'erl', 'hs', 'ml', 'mli', 'nim', 'zig', 'v', 'd', 'proto', 'gradle', 'cmake', 'mk',
  'sh', 'bash', 'zsh', 'fish', 'ps1', 'psm1', 'cmd', 'bat',
  'sql', 'graphql', 'gql', 'prisma', 'vue', 'svelte', 'astro',
  'html', 'htm', 'xml', 'xsl', 'xslt', 'css', 'scss', 'sass', 'less',
])

/** Suffixes of structured data and configuration files. */
const DATA_SUFFIXES: ReadonlySet<string> = new Set([
  'json', 'jsonc', 'json5', 'yaml', 'yml', 'toml', 'ini', 'cfg', 'conf', 'env', 'csv', 'tsv', 'plist',
  'properties', 'lock', 'nix', 'tf', 'hcl', 'service',
])

/** The final suffix of a path's last segment, lowercased; empty when it has none. */
function suffixOf(path: string): string {
  const base = path.replace(/[/\\]+$/u, '').split(/[\\/]/u).pop() ?? ''
  const dot = base.lastIndexOf('.')
  return dot < 0 ? '' : base.slice(dot + 1).toLowerCase()
}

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
export function monoCategoryOf(path: string, directory: boolean): MonoCategory {
  if (directory) return 'folder'
  const suffix = suffixOf(path)
  if (CODE_SUFFIXES.has(suffix)) return 'code'
  if (DATA_SUFFIXES.has(suffix)) return 'data'
  return 'document'
}

/** The outline icon a shell's module table draws a category with. */
const monoIconOf = (category: MonoCategory): GlyphComponent | undefined => iconNamed(MONO_ICONS[category])

/**
 * The shell's outline link icon, the mark this plugin's own seats wear.
 * @returns the icon component, or undefined when the shell exports none.
 */
export const linkIconOf = (): GlyphComponent | undefined => iconNamed(LINK_ICONS)

/**
 * The first outline icon a shell's module table draws under one of the names.
 * @param names - export names, newest naming first.
 * @returns the icon component, or undefined when the shell has none of them.
 */
function iconNamed(names: readonly string[]): GlyphComponent | undefined {
  for (const name of names) {
    // `Reflect.get` rather than a cast to an index-signature type: the module's
    // own typings do not declare these names on every release.
    const candidate: unknown = Reflect.get(primitives, name)
    if (typeof candidate === 'function') return candidate as GlyphComponent
  }
  return undefined
}

/**
 * Instance counter behind every glyph id this layer mints.
 *
 * It is monotonic for the page rather than per factory: a hot reload builds a
 * new factory while the glyphs the previous one stamped are still in the
 * document, and a counter restarting at 1 would mint ids that collide with
 * those. The counter only ever grows, so a new instance can never reuse an id
 * an older one may still own.
 */
let instanceCounter = 0

/** One glyph factory's cache and its single detached render root. */
class IconFactory {
  private readonly cache = new Map<string, string>()
  private holder: HTMLDivElement | null = null
  private root: Root | null = null

  /**
   * Markup for one piece of artwork, built once and shared by every later chip.
   *
   * The root is reused, so its holder still shows the artwork rendered before.
   * That is harmless while every render takes effect at once, but `flushSync`
   * does nothing while React itself is rendering — a caller on the render path
   * would read that earlier artwork and cache it under this key, and every
   * later chip of this category would show the wrong picture. Clearing the
   * holder first tells the two apart: a clear that did not take effect means
   * the render that follows would not either, so nothing is cached and the
   * caller asks again from outside a render.
   * @param key - the cache key: the artwork style and what it was drawn for.
   * @param draw - renders the artwork into the detached root.
   * @returns the markup, or undefined when no glyph can be built right now.
   */
  private render(key: string, draw: () => ReactNode): string | undefined {
    const cached = this.cache.get(key)
    if (cached !== undefined) return cached
    this.holder ??= document.createElement('div')
    this.root ??= createRoot(this.holder)
    try {
      flushSync(() => { this.root?.render(null) })
      if (this.holder.innerHTML !== '') return undefined
      flushSync(() => { this.root?.render(draw()) })
    } catch {
      // A primitive that refuses the props leaves the chip text-only, the same
      // posture every other failure in this plugin takes.
      return undefined
    }
    const markup = this.holder.innerHTML
    if (markup === '') return undefined
    this.cache.set(key, markup)
    return markup
  }

  /**
   * The artwork that draws one chip's glyph.
   * @param path - file path the glyph is chosen for.
   * @param style - the artwork to draw.
   * @param directory - whether the chip names a directory.
   * @returns the artwork, or undefined when the style has no glyph or the
   * shell ships no primitive for it.
   */
  private artworkFor(path: string, style: IconStyle, directory: boolean): GlyphArtwork | undefined {
    if (style === 'none') return undefined
    if (!directory && isSkillFile(path)) {
      const Icon = iconNamed(SKILL_ICONS)
      if (Icon !== undefined) return { key: 'skill', draw: () => createElement(Icon, { size: RENDER_SIZE }) }
    }
    if (style === 'mono') {
      const category = monoCategoryOf(path, directory)
      const Icon = monoIconOf(category)
      if (Icon === undefined) return undefined
      return { key: `mono:${category}`, draw: () => createElement(Icon, { size: RENDER_SIZE }) }
    }
    const FileTypeIcon = primitives.FileTypeIcon
    if (typeof FileTypeIcon !== 'function') return undefined
    // A directory is named by its kind: classification reads a file's suffix,
    // and a directory path has none to go by.
    if (directory) {
      return { key: 'dsh:folder', draw: () => createElement(FileTypeIcon, { kind: 'folder', size: RENDER_SIZE }) }
    }
    let type: string
    try {
      type = primitives.classifyFileType(path)
    } catch {
      // The glyph is decoration; the chip's own text stands without it.
      return undefined
    }
    return { key: `dsh:${type}`, draw: () => createElement(FileTypeIcon, { path, size: RENDER_SIZE }) }
  }

  /**
   * Build one glyph element whose ids are unique to this instance.
   * @param path - file path the glyph is chosen for.
   * @param style - the artwork to draw.
   * @param directory - whether the chip names a directory.
   * @returns the element, or null when no glyph can be built.
   */
  elementFor(path: string, style: IconStyle, directory: boolean): Element | null {
    const artwork = this.artworkFor(path, style, directory)
    if (artwork === undefined) return null
    const markup = this.render(artwork.key, artwork.draw)
    if (markup === undefined) return null
    const holder = document.createElement('div')
    instanceCounter += 1
    holder.innerHTML = scopeIconIds(markup, instanceCounter)
    const element = holder.firstElementChild
    if (element === null) return null
    element.setAttribute(ICON_ATTR, '')
    return element
  }

  /**
   * The React node that draws one glyph, for a surface React itself renders.
   *
   * It is the same node the DOM layers render into their detached root, so the
   * two cannot drift apart; React gives its ids their own scope here, so there
   * is no markup to unscope.
   * @param path - file path the glyph is chosen for.
   * @param style - the artwork to draw.
   * @param directory - whether the chip names a directory.
   * @returns the node, or undefined when that artwork is unavailable.
   */
  nodeFor(path: string, style: IconStyle, directory: boolean): ReactNode {
    return this.artworkFor(path, style, directory)?.draw()
  }
}

/** One icon source: the chip layers' builder and the node a React surface renders. */
export interface IconSource {
  /** Builds one glyph element per chip, or null when it cannot. */
  readonly elementFor: GlyphBuilder
  /** The React node that draws one glyph, for a surface React renders. */
  readonly nodeFor: (path: string, style: IconStyle, directory: boolean) => ReactNode
}

/**
 * Build an icon source backed by one cache.
 * @returns the glyph builder and the node a React surface renders.
 */
export function createIconFactory(): IconSource {
  const factory = new IconFactory()
  return {
    elementFor: (path, style, directory) => factory.elementFor(path, style, directory),
    nodeFor: (path, style, directory) => factory.nodeFor(path, style, directory),
  }
}

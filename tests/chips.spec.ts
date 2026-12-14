// @vitest-environment jsdom
/**
 * The display layer: recognition, the name it shows, and the re-dress pass.
 *
 * Each case builds the DOM the shell actually renders for one surface (the
 * anchors are documented in `chips.ts`) and asserts both what changed and what
 * must NOT change — the layer's whole safety argument is that an unrecognized
 * chip keeps the shell's rendering exactly.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CHIP_SELECTOR, ENHANCED_ATTR, ICON_ATTR, ICON_PATH_ATTR, ICON_STYLE_ATTR, SHOWN_NAME_ATTR, displayNameOf, recognizeChip,
  scopeIconIds, type GlyphBuilder,
} from '../src/client/chips.ts'
import { attachChipEnhancement, type ChipEnhancement } from '../src/client/enhance.ts'
import { en, zh } from '../src/client/locales.ts'
import { DEFAULT_PREFERENCES, type ChipPreferences } from '../src/client/preferences.ts'
import { FULL_PATH_ATTR, chipTextOf, detectTarget } from '../src/client/surfaces.ts'

/** Build one element tree from HTML and return the deepest element. */
function deepest(html: string): HTMLElement {
  const host = document.createElement('div')
  host.innerHTML = html
  document.body.append(host)
  let node: Element = host
  while (node.lastElementChild !== null) node = node.lastElementChild
  return node as HTMLElement
}

/** A glyph builder standing in for the shared primitive. */
function stubGlyph(): GlyphBuilder {
  return (path: string) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute(ICON_ATTR, '')
    svg.setAttribute('data-type', path.slice(path.lastIndexOf('.') + 1))
    return svg
  }
}

/**
 * A glyph builder whose artwork paints a label as an SVG `<text>` element.
 *
 * Four of the harness's own file-type artworks do exactly this — `.css` draws
 * the literal letters `CSS`, and `.env`, `.ini`, and `objective-c` do the same
 * — so a stub with no text node cannot stand in for them. `textContent` reads
 * that label as if it were part of the chip's own text, which is what made a
 * `.css` chip grow without bound.
 * @param label - the letters the artwork paints.
 * @returns a glyph builder emitting that label.
 */
function stubTextGlyph(label: string): GlyphBuilder {
  return () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute(ICON_ATTR, '')
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text')
    text.textContent = label
    svg.append(text)
    return svg
  }
}

/**
 * Let the layer see DOM writes made by a test.
 *
 * A MutationObserver callback is a microtask, and the layer coalesces onto an
 * animation frame (jsdom schedules one off a real ~16ms timer), so this waits
 * through both.
 */
async function settle(): Promise<void> {
  await Promise.resolve()
  await new Promise<void>(resolve => { setTimeout(resolve, 32) })
  // One more turn: the flush may itself schedule work (a reused chip whose
  // children React rebuilt in the same batch).
  await Promise.resolve()
  await new Promise<void>(resolve => { setTimeout(resolve, 32) })
}

/** Enhancements this case attached, disposed after it whatever it asserted. */
const attached: ChipEnhancement[] = []

/**
 * Attach the layer under test, registered for cleanup.
 *
 * `afterEach` disposes unconditionally: a case that fails mid-way would
 * otherwise leave an observer watching the document, and the next case's chips
 * would be re-dressed by the previous case's layer.
 * @param glyph - glyph builder for this case.
 * @param preferences - the rendering to start from; the defaults when omitted.
 * @param skillLabel - formats the name with the locale's skill label.
 * @returns the attachment.
 */
function attach(
  glyph: GlyphBuilder,
  preferences: ChipPreferences = DEFAULT_PREFERENCES,
  skillLabel = (name: string) => en['chip.skill'].replace('{name}', () => name),
): ChipEnhancement {
  const enhancement = attachChipEnhancement(glyph, preferences, skillLabel)
  attached.push(enhancement)
  return enhancement
}

/** The rendering the settings ask for, with some of it changed. */
function preferences(override: Partial<ChipPreferences>): ChipPreferences {
  return { ...DEFAULT_PREFERENCES, ...override }
}

beforeEach(() => { document.body.innerHTML = '' })
afterEach(() => {
  for (const enhancement of attached.splice(0)) enhancement.dispose()
  vi.useRealTimers()
})

describe('displayNameOf', () => {
  it('keeps the last segment of a POSIX path', () => {
    expect(displayNameOf('plugins/dsh-desktop/src/profile.ts')).toBe('profile.ts')
  })

  it('keeps the last segment of a Windows path', () => {
    expect(displayNameOf('C:\\work\\ws\\src\\main.tsx')).toBe('main.tsx')
  })

  it('returns a bare name unchanged', () => {
    expect(displayNameOf('profile.ts')).toBe('profile.ts')
  })

  it('uses the skill directory on POSIX and Windows paths', () => {
    expect(displayNameOf('~/.codex/skills/pdf/SKILL.md')).toBe('pdf')
    expect(displayNameOf('C:\\work\\skills\\paper writer\\SKILL.md')).toBe('paper writer')
    expect(displayNameOf('skills/pdf/README.md')).toBe('README.md')
  })

  it('keeps the basename when no skill directory is named or the target is a directory', () => {
    expect(displayNameOf('SKILL.md')).toBe('SKILL.md')
    expect(displayNameOf('./SKILL.md')).toBe('SKILL.md')
    expect(displayNameOf('C:\\SKILL.md')).toBe('SKILL.md')
    expect(displayNameOf('skills/pdf/SKILL.md', true)).toBe('SKILL.md')
  })

  it('drops trailing separators on a directory reference', () => {
    expect(displayNameOf('src/components/')).toBe('components')
  })

  it('keeps an absolute root unchanged rather than rendering empty', () => {
    expect(displayNameOf('/')).toBe('/')
  })
})

describe('recognizeChip', () => {
  it('recognizes a tool card path button by its hashed class', () => {
    const node = deepest('<div data-tool="read"><div class="JXwHVq_row"><button type="button" class="JXwHVq_fileLink">plugins/a/b/profile.ts</button></div></div>')
    expect(recognizeChip(node)).toMatchObject({
      shape: 'tool',
      path: 'plugins/a/b/profile.ts',
    })
  })

  it('recognizes a tool card path button whichever side the hash lands on', () => {
    // The current official build suffixes the hash (`_fileLink_1ypvv_59`);
    // the anchored read stopped at the prefixed spelling and tool cards kept
    // printing raw paths after the app update.
    const node = deepest('<div data-tool="read"><button type="button" class="_fileLink_1ypvv_59">plugins/a/b/profile.ts</button></div>')
    expect(recognizeChip(node)).toMatchObject({
      shape: 'tool',
      path: 'plugins/a/b/profile.ts',
    })
  })

  it('reads the stamp before the text on an already-shortened tool chip', () => {
    const node = deepest('<div data-tool="read"><button class="X_fileLink" data-flm-full-path="plugins/a/b/profile.ts">profile.ts</button></div>')
    // The visible text is a bare name; acting on it would open the wrong file.
    expect(recognizeChip(node)?.path).toBe('plugins/a/b/profile.ts')
  })

  it('recognizes an inline mention and keeps the full path from its title', () => {
    const node = deepest('<p><code><button class="fileMention" title="/w/src/a.ts" aria-label="open a.ts">src/a.ts</button></code></p>')
    expect(recognizeChip(node)).toMatchObject({ shape: 'mention', path: '/w/src/a.ts' })
  })

  it('recognizes a produced chip', () => {
    const node = deepest('<div data-produced-files-row><button title="/w/src/b.ts"><svg></svg><span>src/b.ts</span></button></div>').closest('button')
    expect(recognizeChip(node)).toMatchObject({ shape: 'produced', path: '/w/src/b.ts' })
  })

  it('recognizes a rendered @ reference and undecorates its token', () => {
    const node = deepest('<p><button data-ref-chip="file" title="@src/a.ts">@src/a.ts</button></p>')
    expect(recognizeChip(node)).toMatchObject({ shape: 'reference', path: 'src/a.ts' })
  })

  it('unwraps a quoted @ reference token', () => {
    const node = deepest('<p><button data-ref-chip="file" title="@&quot;src/my file.ts&quot;">src/my file.ts</button></p>')
    expect(recognizeChip(node)?.path).toBe('src/my file.ts')
  })

  it('leaves a paste reference alone: it names an attachment, not a path', () => {
    const node = deepest('<p><button data-ref-chip="file" title="@paster-1730000000.txt">paster-1730000000.txt</button></p>')
    expect(recognizeChip(node)).toBeUndefined()
  })

  it('leaves a slash reference alone', () => {
    const node = deepest('<p><button data-ref-chip="skill" title="@explain">/explain</button></p>')
    expect(recognizeChip(node)).toBeUndefined()
  })

  it('leaves a delivered file card alone: it already draws a glyph and a name', () => {
    const node = deepest('<div data-presented-files-row><button title="/w/README.md"><svg></svg><span>README.md</span></button></div>')
    expect(recognizeChip(node)).toBeUndefined()
  })

  it('leaves an ordinary prose button alone', () => {
    const node = deepest('<p><button title="a sentence about files">click</button></p>')
    expect(recognizeChip(node)).toBeUndefined()
  })

  it('leaves a path-shaped word that is not a chip alone', () => {
    const node = deepest('<div><button class="some_other">src/a.ts</button></div>')
    expect(recognizeChip(node)).toBeUndefined()
  })
})

/** Mount the conversation flow with the given markup inside it. */
function flow(markup: string): HTMLElement {
  const host = document.createElement('div')
  host.setAttribute('data-chat-flow', '')
  host.innerHTML = markup
  document.body.append(host)
  return host
}

describe('attachChipEnhancement', () => {
  it('localizes the skill name on a read row and resolves its menu to the original file', () => {
    const path = '/w/.agents/skills/paper.write/SKILL.md'
    const host = flow(`<div data-tool="read"><button class="_fileLink_1ypvv_59">${path}</button></div>`)
    let template: string = zh['chip.skill']
    const enhancement = attach(stubGlyph(), DEFAULT_PREFERENCES, name => template.replace('{name}', () => name))
    const button = host.querySelector('button')

    enhancement.scan()
    expect(button?.textContent).toBe('paper.write 技能')
    expect(button?.getAttribute(FULL_PATH_ATTR)).toBe(path)
    expect(detectTarget(button ?? null)).toEqual({ kind: 'file', path, source: 'tool' })

    template = en['chip.skill']
    enhancement.scan()
    expect(button?.textContent).toBe('paper.write Skill')
    expect(detectTarget(button ?? null)).toEqual({ kind: 'file', path, source: 'tool' })

    enhancement.configure(preferences({ shortNames: false }))
    expect(button?.textContent).toBe(path)
    enhancement.configure(preferences({ iconStyle: 'none' }))
    expect(button?.textContent).toBe('paper.write Skill')
  })

  it('re-dresses every chip shape and leaves the rest of the document alone', () => {
    flow(`
      <div data-tool="read"><button class="A_fileLink">plugins/a/b/profile.ts</button></div>
      <p><code><button title="/w/src/a.ts" aria-label="open">src/a.ts</button></code></p>
      <div data-produced-files-row><button title="/w/src/b.ts"><svg class="theirs"></svg><span>src/b.ts</span></button></div>
      <p><button title="plain prose">click</button></p>
    `)
    const enhancement = attach(stubGlyph())
    const [tool, mention, produced, plain] = [...document.querySelectorAll<HTMLElement>('button')]

    expect(tool?.textContent).toBe('profile.ts')
    expect(tool?.getAttribute(FULL_PATH_ATTR)).toBe('plugins/a/b/profile.ts')
    expect(tool?.querySelector(`[${ICON_ATTR}]`)).not.toBeNull()

    expect(mention?.textContent).toBe('a.ts')
    expect(mention?.getAttribute(FULL_PATH_ATTR)).toBe('/w/src/a.ts')

    expect(produced?.textContent).toBe('b.ts')
    expect(produced?.getAttribute(FULL_PATH_ATTR)).toBe('/w/src/b.ts')

    // Untouched: no glyph, no stamp, original text.
    expect(plain?.textContent).toBe('click')
    expect(plain?.getAttribute(FULL_PATH_ATTR)).toBeNull()
    expect(plain?.querySelector(`[${ICON_ATTR}]`)).toBeNull()

    enhancement.dispose()
  })

  it('is idempotent: a second pass adds no second glyph', () => {
    flow('<div data-tool="read"><button class="A_fileLink">a/b/c.ts</button></div>')
    const enhancement = attach(stubGlyph())
    enhancement.scan()
    enhancement.scan()
    const button = document.querySelector('button')
    expect(button?.querySelectorAll(`[${ICON_ATTR}]`)).toHaveLength(1)
    expect(button?.textContent).toBe('c.ts')
    enhancement.dispose()
  })

  it('keeps the shell\'s own glyph element in the tree, so React still owns it', () => {
    flow('<div data-produced-files-row><button title="/w/src/b.ts"><svg class="theirs"></svg><span>src/b.ts</span></button></div>')
    const enhancement = attach(stubGlyph())
    const button = document.querySelector('button')
    expect(button?.querySelector('svg.theirs')).not.toBeNull()
    expect(button?.querySelector(`[${ICON_ATTR}]`)).not.toBeNull()
    enhancement.dispose()
  })

  it('re-dresses a chip the shell rewrites afterwards', async () => {
    const host = flow('<div data-tool="read"><button class="A_fileLink">a/b/c.ts</button></div>')
    const enhancement = attach(stubGlyph())
    const button = document.querySelector('button') as HTMLButtonElement
    expect(button.textContent).toBe('c.ts')

    // React rewrites the path and rebuilds the button's children, which is what
    // a changed prop does; the layer must restore the rendering.
    button.textContent = 'plugins/x/y/other-file.ts'
    await settle()

    expect(button.textContent).toBe('other-file.ts')
    expect(button.getAttribute(FULL_PATH_ATTR)).toBe('plugins/x/y/other-file.ts')
    expect(button.querySelectorAll(`[${ICON_ATTR}]`)).toHaveLength(1)
    enhancement.dispose()
    expect(host.isConnected).toBe(true)
  })

  it('stops re-dressing once disposed, leaving what it already re-dressed', async () => {
    flow('<div data-tool="read"><button class="A_fileLink">a/b/c.ts</button></div>')
    const enhancement = attach(stubGlyph())
    const button = document.querySelector('button') as HTMLButtonElement
    // The initial pass already shortened this chip; disposing does not undo it.
    expect(button.textContent).toBe('c.ts')
    enhancement.dispose()

    // A later shell write is left exactly as written: nothing is watching, so
    // no glyph is stamped and no path is shortened. The stale stamp is the only
    // trace, and it is what the next mount's pass reads as stale and replaces.
    button.textContent = 'a/b/untouched.ts'
    await settle()
    expect(button.textContent).toBe('a/b/untouched.ts')
    expect(button.getAttribute(FULL_PATH_ATTR)).toBe('a/b/c.ts')
  })

  it('leaves every chip intact when no glyph can be built', () => {
    flow('<div data-tool="read"><button class="A_fileLink">a/b/c.ts</button></div>')
    const enhancement = attach(() => null)
    const button = document.querySelector('button')
    // The stamp still lands: the menu must keep resolving the real file even
    // when the glyph is unavailable.
    expect(button?.getAttribute(FULL_PATH_ATTR)).toBe('a/b/c.ts')
    expect(button?.querySelector(`[${ICON_ATTR}]`)).toBeNull()
    enhancement.dispose()
  })

  it('finds every chip shape through its own selector', () => {
    flow(`
      <div data-tool="read"><button class="A_fileLink">a/b/c.ts</button></div>
      <p><code><button title="/w/src/a.ts" aria-label="open">src/a.ts</button></code></p>
      <div data-produced-files-row><button title="/w/src/b.ts"><span>src/b.ts</span></button></div>
      <p><button data-ref-chip="file" title="@src/d.ts">@src/d.ts</button></p>
    `)
    expect(document.querySelectorAll(CHIP_SELECTOR)).toHaveLength(4)
  })
})

describe('scopeIconIds', () => {
  /**
   * Many code types' artwork carries gradients and clip paths whose ids are
   * baked into the markup and referenced by `url(#…)`. `useId` answers the same
   * value on every render into the reused cache root, so without scoping two
   * chips of one type would share ids and removing the first would strip the
   * fill from the rest.
   */
  const artwork = '<svg><linearGradient id="dsh-code-icon-r0a"/><linearGradient id="dsh-code-icon-r0b"/>'
    + '<path fill="url(#dsh-code-icon-r0a)"/><path fill="url(#dsh-code-icon-r0b)"/></svg>'
  const idsOf = (markup: string): string[] =>
    [...markup.matchAll(/id="([^"]+)"/gu)].map(match => match[1] ?? '')

  it('keeps the several ids within one glyph distinct from each other', () => {
    const scoped = scopeIconIds(artwork, 1)
    // A whole-token replacement would collapse both gradients onto one id and
    // leave one of the two `url(#…)` references dangling.
    expect(idsOf(scoped)).toHaveLength(2)
    expect(new Set(idsOf(scoped)).size).toBe(2)
  })

  it('gives two instances of one type ids that do not collide', () => {
    const both = [...idsOf(scopeIconIds(artwork, 1)), ...idsOf(scopeIconIds(artwork, 2))]
    expect(new Set(both).size).toBe(both.length)
  })

  it('rewrites the references in step with the ids they point at', () => {
    const scoped = scopeIconIds(artwork, 7)
    for (const id of idsOf(scoped)) expect(scoped).toContain(`url(#${id})`)
  })

  it('leaves markup without embedded ids untouched', () => {
    const plain = '<svg><path d="M0 0"/></svg>'
    expect(scopeIconIds(plain, 3)).toBe(plain)
  })
})

describe('the shell glyph hide rule', () => {
  /**
   * The stylesheet selects the flag the layer stamps, and it is the only thing
   * that hides the glyph the shell draws beside our own. It is asserted here
   * rather than in a browser because the attribute is a contract between two
   * files, and a rename on either side would silently show two glyphs.
   */
  it('stamps the flag the sheet selects', async () => {
    const host = document.createElement('div')
    host.setAttribute('data-chat-flow', '')
    host.innerHTML = '<div data-produced-files-row><button title="/w/src/b.ts"><svg class="theirs"></svg><span>src/b.ts</span></button></div>'
    document.body.append(host)
    const enhancement = attach(stubGlyph())
    await settle()
    const button = host.querySelector('button')
    expect(button?.getAttribute(ENHANCED_ATTR)).toBe('')
    // The sheet's own selectors, as the build compiles them.
    expect(button?.matches(`[${ENHANCED_ATTR}]`)).toBe(true)
    expect(button?.querySelector(`svg.theirs:not([${ICON_ATTR}])`)).not.toBeNull()
    enhancement.dispose()
  })
})

describe('glyph follows the file type', () => {
  /**
   * A produced chip draws its name in a span, so React updates that span alone
   * when the path changes and the button's own children — including the glyph
   * this layer inserted — are never touched. Without tracking which path the
   * glyph was built for, the chip would keep showing the previous file's type.
   */
  it('rebuilds the glyph when the path changes type', async () => {
    const host = document.createElement('div')
    host.setAttribute('data-chat-flow', '')
    document.body.append(host)
    const paint = (path: string): void => {
      host.innerHTML = `<div data-produced-files-row><button title="${path}">`
        + `<svg class="theirs"></svg><span>${path}</span></button></div>`
    }
    paint('/w/src/component.tsx')
    const enhancement = attach(stubGlyph())
    await settle()

    let button = host.querySelector('button') as HTMLButtonElement
    expect(button.querySelector(`[${ICON_ATTR}]`)?.getAttribute('data-type')).toBe('tsx')
    expect(button.getAttribute(ICON_PATH_ATTR)).toBe('/w/src/component.tsx')

    // The shell repaints the row for a different file: React rewrites the span
    // and leaves the button's children alone, which is what this case models by
    // replacing only the span's text and the title.
    button.title = '/w/docs/notes.md'
    const span = button.querySelector('span') as HTMLSpanElement
    span.textContent = 'notes.md'
    await settle()

    button = host.querySelector('button') as HTMLButtonElement
    expect(button.querySelectorAll(`[${ICON_ATTR}]`)).toHaveLength(1)
    expect(button.querySelector(`[${ICON_ATTR}]`)?.getAttribute('data-type')).toBe('md')
    expect(button.textContent).toBe('notes.md')
    enhancement.dispose()
  })
})

describe('glyphs that paint their label as text', () => {
  /**
   * `.css`, `.env`, `.ini`, and `objective-c` artwork draws its letters with an
   * SVG `<text>` element. `textContent` reads those letters as part of the
   * chip's own text, and the letters still look like a path, so the layer wrote
   * them back — adding one more copy every pass. These cases pin the chip to a
   * fixed value across many passes.
   */
  const CSS_PATH = 'plugins/dsh-desktop-assist/src/client/sidebar/Rows.module.css'

  it('does not grow a chip whose glyph paints letters', async () => {
    const host = document.createElement('div')
    host.setAttribute('data-chat-flow', '')
    host.innerHTML = `<div data-tool="read"><button class="X_fileLink">${CSS_PATH}</button></div>`
    document.body.append(host)
    const enhancement = attach(stubTextGlyph('CSS'))
    await settle()

    const button = host.querySelector('button') as HTMLButtonElement
    const first = chipTextOf(button)
    expect(first).toBe('Rows.module.css')

    // Several more passes: any write-back would show up as growth here.
    for (let pass = 0; pass < 5; pass += 1) {
      enhancement.scan()
      await settle()
    }
    expect(chipTextOf(button)).toBe(first)
    expect(button.getAttribute(FULL_PATH_ATTR)).toBe(CSS_PATH)
    enhancement.dispose()
  })

  it('reads the path from text nodes, never from a glyph subtree', () => {
    // A tool card, because recognition keys off the card the chip sits in.
    const card = document.createElement('div')
    card.setAttribute('data-tool', 'read')
    const button = document.createElement('button')
    button.className = 'X_fileLink'
    button.append(document.createTextNode(CSS_PATH))
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text')
    text.textContent = 'CSS'
    svg.append(text)
    button.prepend(svg)
    card.append(button)

    // The DOM trap this fix closes: `textContent` disagrees with the text the
    // chip actually carries, and only the latter is its own text.
    expect(button.textContent).toContain('CSS')
    expect(chipTextOf(button)).toBe(CSS_PATH)
    expect(recognizeChip(button)?.path).toBe(CSS_PATH)
  })

  it('names the file, not the glyph label', async () => {
    const host = document.createElement('div')
    host.setAttribute('data-chat-flow', '')
    document.body.append(host)
    for (const [ext, label] of [['css', 'CSS'], ['env', '.ENV'], ['ini', 'INI']]) {
      host.innerHTML = `<div data-tool="read"><button class="X_fileLink">src/a/b/config.${ext}</button></div>`
      const enhancement = attach(stubTextGlyph(label))
      await settle()
      const button = host.querySelector('button') as HTMLButtonElement
      expect(chipTextOf(button)).toBe(`config.${ext}`)
      enhancement.dispose()
    }
  })

  it('keeps the menu acting on the real path after the glyph is stamped', async () => {
    const host = document.createElement('div')
    host.setAttribute('data-chat-flow', '')
    host.innerHTML = `<div data-tool="read"><button class="X_fileLink">${CSS_PATH}</button></div>`
    document.body.append(host)
    const enhancement = attach(stubTextGlyph('CSS'))
    await settle()

    const button = host.querySelector('button') as HTMLButtonElement
    expect(detectTarget(button)).toEqual({ kind: 'file', path: CSS_PATH, source: 'tool' })
    enhancement.dispose()
  })

  it('resolves an untouched chip past the label its glyph paints', () => {
    // No enhancement pass runs here: the chip is the shell's own markup, with
    // our stamp absent and a text-painting glyph already inside it, which is
    // what the menu sees on a page where the display layer never applied.
    const card = document.createElement('div')
    card.setAttribute('data-tool', 'read')
    const button = document.createElement('button')
    button.className = 'X_fileLink'
    button.append(document.createTextNode(CSS_PATH))
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text')
    text.textContent = 'CSS'
    svg.append(text)
    button.prepend(svg)
    card.append(button)

    expect(detectTarget(button)).toEqual({ kind: 'file', path: CSS_PATH, source: 'tool' })
  })
})

/** A style plugin's file row: its own path button, the path in a span of its own. */
const styledFileRow = (path: string): string => (
  `<div data-tool="edit"><div role="button" aria-expanded="false"><span>编辑</span>`
  + `<button type="button" class="dsh-claude-file-link"><span>${path}</span></button></div></div>`
)

/** An official multi-file patch summary: one line of plain separators and per-file links. */
const patchSummary = (first: string, second: string): string => (
  `<div data-tool="edit"><div role="button" aria-expanded="false"><span class="X_fileLinks">`
  + `<button type="button" class="X_fileTargetLink">${first}</button> · `
  + `<button type="button" class="X_fileTargetLink">${second}</button></span></div></div>`
)

describe('recognizeChip on the file rows a shell draws', () => {
  it('recognizes the path button a style plugin substitutes on a file row', () => {
    const button = deepest(styledFileRow('plugins/a/src/b.tsx')).closest('button')
    expect(recognizeChip(button)).toMatchObject({ shape: 'tool', path: 'plugins/a/src/b.tsx', directory: false })
  })

  it('recognizes each file of a multi-file patch summary', () => {
    const card = deepest(patchSummary('src/a.ts', 'src/b.ts')).closest('[data-tool]')
    const paths = [...card.querySelectorAll('button')].map(button => recognizeChip(button)?.path)
    expect(paths).toEqual(['src/a.ts', 'src/b.ts'])
  })

  it('keeps the menu acting on the style plugin’s file row', () => {
    const button = deepest(styledFileRow('plugins/a/src/b.tsx')).closest('button')
    expect(detectTarget(button)).toEqual({
      kind: 'file', path: 'plugins/a/src/b.tsx', source: 'tool',
    })
  })

  it('leaves a style plugin’s button alone when its text names no path', () => {
    const button = deepest('<div data-tool="edit"><button type="button" class="dsh-claude-file-link"><span>12 处修改</span></button></div>').closest('button')
    expect(recognizeChip(button)).toBeUndefined()
  })

  it('reads a wrapped chip that landed inside a tool card as a mention, from its stamp', () => {
    // The inline layer dresses a wrapped path with the official chip classes,
    // and a copy inside a `[data-tool]` card carries the card button's class.
    const chip = deepest(
      '<div data-tool="edit"><p><button class="X_fileLink X_fileMention" data-flm-inline data-flm-kind="dir" data-flm-full-path="/w/src" title="/w/src">src</button></p></div>',
    )
    expect(recognizeChip(chip)).toMatchObject({ shape: 'mention', path: '/w/src', directory: true })
  })
})

describe('attachChipEnhancement with preferences', () => {
  it('dresses a style plugin’s file row: the glyph first, then the file name', () => {
    flow(styledFileRow('plugins/a/src/b.tsx'))
    const enhancement = attach(stubGlyph())
    const button = document.querySelector('button') as HTMLButtonElement
    expect(button.firstElementChild?.hasAttribute(ICON_ATTR)).toBe(true)
    expect(button.querySelector(`[${ICON_ATTR}]`)?.getAttribute(ICON_STYLE_ATTR)).toBe('dsh')
    expect(button.textContent).toBe('b.tsx')
    expect(button.getAttribute(FULL_PATH_ATTR)).toBe('plugins/a/src/b.tsx')
    // The span the shell owns is still the one holding the text.
    expect(button.lastElementChild?.tagName).toBe('SPAN')
    enhancement.dispose()
  })

  it('dresses every file of a multi-file patch summary', () => {
    flow(patchSummary('src/a.ts', 'src/b.ts'))
    const enhancement = attach(stubGlyph())
    const buttons = [...document.querySelectorAll('button')]
    expect(buttons.map(button => button.textContent)).toEqual(['a.ts', 'b.ts'])
    expect(buttons.every(button => button.querySelector(`[${ICON_ATTR}]`) !== null)).toBe(true)
    enhancement.dispose()
  })

  it('starts from the preferences it is attached with', () => {
    flow('<div data-tool="read"><button class="A_fileLink">a/b/c.ts</button></div>')
    const enhancement = attach(stubGlyph(), preferences({ iconStyle: 'none', shortNames: false }))
    const button = document.querySelector('button') as HTMLButtonElement
    // No glyph and the full path — yet stamped, so the menu still acts on it.
    expect(button.querySelector(`[${ICON_ATTR}]`)).toBeNull()
    expect(button.textContent).toBe('a/b/c.ts')
    expect(button.getAttribute(FULL_PATH_ATTR)).toBe('a/b/c.ts')
    enhancement.dispose()
  })

  it('draws the glyph in the style the settings name, and none when they name none', () => {
    flow('<div data-tool="read"><button class="A_fileLink">a/b/c.ts</button></div>')
    const asked: [string, boolean][] = []
    const stub = stubGlyph()
    const enhancement = attach((path, style, directory) => { asked.push([style, directory]); return stub(path) })
    const button = document.querySelector('button') as HTMLButtonElement

    expect(asked).toEqual([['dsh', false]])
    expect(button.querySelectorAll(`[${ICON_ATTR}]`)).toHaveLength(1)

    enhancement.configure(preferences({ iconStyle: 'mono' }))
    expect(asked.at(-1)).toEqual(['mono', false])
    // One glyph, rebuilt for the new artwork rather than added to.
    expect(button.querySelectorAll(`[${ICON_ATTR}]`)).toHaveLength(1)
    expect(button.querySelector(`[${ICON_ATTR}]`)?.getAttribute(ICON_STYLE_ATTR)).toBe('mono')
    expect(button.textContent).toBe('c.ts')

    enhancement.configure(preferences({ iconStyle: 'none' }))
    expect(asked).toHaveLength(2)
    expect(button.querySelector(`[${ICON_ATTR}]`)).toBeNull()
    // The name stays: the artwork and the name are two settings.
    expect(button.textContent).toBe('c.ts')

    enhancement.configure(preferences({ iconStyle: 'dsh' }))
    expect(button.querySelectorAll(`[${ICON_ATTR}]`)).toHaveLength(1)
    expect(button.querySelector(`[${ICON_ATTR}]`)?.getAttribute(ICON_STYLE_ATTR)).toBe('dsh')
    enhancement.dispose()
  })

  it('shows the full path while the settings turn short names off', () => {
    flow('<div data-tool="read"><button class="A_fileLink">a/b/c.ts</button></div>')
    const enhancement = attach(stubGlyph())
    const button = document.querySelector('button') as HTMLButtonElement
    expect(button.textContent).toBe('c.ts')

    enhancement.configure(preferences({ shortNames: false }))
    expect(button.textContent).toBe('a/b/c.ts')
    expect(button.querySelector(`[${ICON_ATTR}]`)).not.toBeNull()
    expect(button.getAttribute(SHOWN_NAME_ATTR)).toBe('a/b/c.ts')

    enhancement.configure(preferences({ shortNames: true }))
    expect(button.textContent).toBe('c.ts')
    enhancement.dispose()
  })

  it('tells the glyph builder which chips name a directory', () => {
    flow('<p><button class="X_fileLink" data-flm-inline data-flm-kind="dir" data-flm-full-path="/w/src" title="/w/src">src</button></p>')
    const asked: [string, boolean][] = []
    const stub = stubGlyph()
    const enhancement = attach((path, style, directory) => { asked.push([path, directory]); return stub(path) })
    expect(asked).toEqual([['/w/src', true]])
    enhancement.dispose()
  })
})

describe('a tool call’s body', () => {
  /** A disclosure card whose path chip sits in the body, outside the row. */
  const withBodyChip = (): string => (
    '<div data-tool="others"><div role="button" aria-expanded="true"></div>'
    + '<div class="X_bodyWrap"><button class="A_fileLink">a/b/c.ts</button></div></div>'
  )

  it('keeps a chip inside the body exactly as the shell rendered it', () => {
    flow(withBodyChip())
    const enhancement = attach(stubGlyph())
    const button = document.querySelector('button') as HTMLButtonElement
    expect(button.textContent).toBe('a/b/c.ts')
    expect(button.querySelector(`[${ICON_ATTR}]`)).toBeNull()
    expect(button.hasAttribute(ENHANCED_ATTR)).toBe(false)
    expect(button.hasAttribute(FULL_PATH_ATTR)).toBe(false)
    enhancement.dispose()
  })

  it('dresses the body’s chips once the settings include them', () => {
    flow(withBodyChip())
    const enhancement = attach(stubGlyph())
    enhancement.configure(preferences({ toolBodies: true }))
    const button = document.querySelector('button') as HTMLButtonElement
    expect(button.textContent).toBe('c.ts')
    expect(button.querySelector(`[${ICON_ATTR}]`)).not.toBeNull()
    enhancement.dispose()
  })

  it('gives a body chip back the shell’s rendering when the settings exclude it again', () => {
    flow(withBodyChip())
    const enhancement = attach(stubGlyph())
    enhancement.configure(preferences({ toolBodies: true }))
    enhancement.configure(preferences({ toolBodies: false }))
    const button = document.querySelector('button') as HTMLButtonElement
    expect(button.textContent).toBe('a/b/c.ts')
    expect(button.querySelector(`[${ICON_ATTR}]`)).toBeNull()
    expect(button.hasAttribute(ENHANCED_ATTR)).toBe(false)
    expect(button.hasAttribute(SHOWN_NAME_ATTR)).toBe(false)
    // The stamp of the full path is true of the chip either way, and the menu reads it.
    expect(detectTarget(button)).toEqual({ kind: 'file', path: 'a/b/c.ts', source: 'tool' })
    enhancement.dispose()
  })

  it('keeps dressing the description line while the body stays plain', () => {
    flow(
      '<div data-tool="edit"><div role="button" aria-expanded="false"><button class="A_fileLink">src/a.ts</button></div>'
      + '<div class="X_bodyWrap"><button class="A_fileLink">src/b.ts</button></div></div>',
    )
    const enhancement = attach(stubGlyph())
    const [description, body] = [...document.querySelectorAll('button')]
    expect(description?.textContent).toBe('a.ts')
    expect(body?.textContent).toBe('src/b.ts')
    enhancement.dispose()
  })
})

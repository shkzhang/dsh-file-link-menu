// @vitest-environment jsdom
/**
 * Load-path proof for the built browser bundle.
 *
 * The shell registers client bundles through `window.__ModuleLoader__.load`,
 * so this spec loads the real `lib/client.js` with a module-table stand-in,
 * runs the exported `apply` against a recording context, and renders the
 * registered components once. A throw here is exactly the throw the browser
 * would hit while composing its client rows.
 *
 * `@deepseek-ai/dsh-client-ui-primitives` is stubbed: the published package is
 * an ESM build that imports CSS, which Node cannot execute, and the shell
 * supplies it from its own module table anyway. The real prop contract is
 * checked by `tsc` against that package's published typings.
 */
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement, type ReactNode } from 'react'

// The vitest config sets `root` to the plugin directory, so the suite always
// runs with the plugin as its working directory.
const pluginRoot = process.cwd()
const require = createRequire(join(pluginRoot, 'package.json'))

/** Set by a spec to prove the render boundary swallows a primitive failure. */
let menuShouldThrow = false

/** Minimal stand-in for the menu primitive: records props, renders the anchor. */
const menuCalls: Record<string, unknown>[] = []
const primitivesStub = {
  Menu: (props: Record<string, unknown>) => {
    if (menuShouldThrow) throw new Error('menu primitive refused the props')
    menuCalls.push(props)
    return createElement('span', { 'data-primitives-menu': 'stub' }, props.anchor as ReactNode)
  },
  Toast: (props: Record<string, unknown>) => createElement('span', { 'data-primitives-toast': 'stub' }, String(props.text ?? '')),
  // The Settings page's switch, as the plain checkbox it is underneath.
  Switch: (props: Record<string, unknown>) => createElement('input', {
    type: 'checkbox',
    'aria-label': String(props.label ?? ''),
    checked: props.checked === true,
    disabled: props.disabled === true,
    onChange: (event: { target: { checked: boolean } }) => { (props.onChange as (next: boolean) => void)(event.target.checked) },
  }),
  // The file artwork as bare shapes that report what they drew. The real
  // artwork is paths and gradients a case could not tell apart, and telling a
  // chip's own glyph from one left over from the call before it is the point
  // of the glyph cases below.
  FileTypeIcon: (props: Record<string, unknown>) => createElement('svg', {
    'data-primitives-art': `dsh:${String(props.kind ?? primitivesStub.classifyFileType(String(props.path ?? '')))}`,
  }),
  classifyFileType: (path: string) => (path.endsWith('.md') ? 'markdown' : 'code'),
  IconFolderCloseRegular: () => createElement('svg', { 'data-primitives-art': 'mono:folder' }),
  IconCodeOutlineRegular: () => createElement('svg', { 'data-primitives-art': 'mono:code' }),
  IconDatabaseOutlineRegular: () => createElement('svg', { 'data-primitives-art': 'mono:data' }),
  IconListPenOutlineRegular: () => createElement('svg', { 'data-primitives-art': 'mono:document' }),
  IconSkillOutlineRegular: () => createElement('svg', { 'data-primitives-art': 'skill' }),
  IconLinkOutlineRegular: (props: Record<string, unknown>) => createElement('svg', { 'data-primitives-art': 'link', width: String(props.size ?? '') }),
}

/** What the artwork stubs drew inside a root, outermost first. */
function artIn(root: ParentNode): (string | null)[] {
  return [...root.querySelectorAll('[data-primitives-art]')].map(node => node.getAttribute('data-primitives-art'))
}

/** Platform modules the shell seeds into the client module table. */
const PLATFORM: readonly string[] = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  '@deepseek-ai/dsh-client-store',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-primitives',
  '@deepseek-ai/dsh-client-ui-dockkit',
]

interface Loaded {
  readonly exports: Record<string, unknown>
}

/** Load the built bundle the way the shell's module loader does. */
function loadBundle(): Loaded {
  let loaded: Loaded | undefined
  const loaderWindow = globalThis as unknown as {
    __ModuleLoader__?: { load(record: { id: string; factory: (require: (name: string) => unknown) => unknown }): void }
  }
  loaderWindow.__ModuleLoader__ = {
    load(record) {
      loaded = {
        exports: record.factory((name: string) => {
          if (!PLATFORM.includes(name)) throw new Error(`undeclared platform module: ${name}`)
          if (name === '@deepseek-ai/dsh-client-ui-primitives') return primitivesStub
          return require(name) as unknown
        }) as Record<string, unknown>,
      }
    },
  }
  const code = readFileSync(join(pluginRoot, 'lib/client.js'), 'utf8')
  // eslint-disable-next-line no-new-func -- the bundle is a script, not a module
  new Function('window', code)(loaderWindow)
  if (loaded === undefined) throw new Error('bundle did not register through the module loader')
  return loaded
}

/** One registered slot entry, as the slots stand-in recorded it. */
interface Registration extends Record<string, unknown> {
  readonly name: string
  readonly component: unknown
}

/** Recording fixture for the client services `apply` touches. */
function contextFixture(): {
  ctx: Record<string, unknown>
  /** Optional services, added by a case before `apply` runs. */
  services: Record<string, unknown>
  registrations: Registration[]
  injected: string[]
  dictionaries: { namespace: string }[]
  /** Run every disposer the effects of this fixture produced. */
  unload(): void
} {
  const registrations: Registration[] = []
  const injected: string[] = []
  const dictionaries: { namespace: string }[] = []
  const disposers: (() => unknown)[] = []
  const services: Record<string, unknown> = {}
  const target = {
    get: (name: string) => services[name],
    effect: (run: () => unknown) => {
      const dispose = run()
      // Kept so a case can unload the plugin the way the shell does.
      if (typeof dispose === 'function') disposers.push(dispose as () => unknown)
    },
    locale: {
      register: (namespace: string, dicts: unknown) => { dictionaries.push({ namespace, dicts } as { namespace: string }) },
      subscribe: () => () => {},
      // What the menu rows and the Settings page label are translated through.
      bind: (_namespace: string) => (key: string) => key,
    },
    slots: {
      // Each injection returns its disposer, as the shell's does: what a
      // registration's callback registered goes when the disposer runs.
      inject: (name: string, run: () => unknown) => {
        run()
        injected.push(name)
        return () => {}
      },
      register: (options: Record<string, unknown>, component: unknown) => {
        registrations.push({ ...options, component } as Registration)
        return () => {}
      },
    },
  }
  // Cordis throws for a service a plugin did not declare; the plugin must read
  // optional services through `get` and never depend on the property proxy.
  const ctx = new Proxy(target, {
    get(source, key, receiver) {
      if (key in source) return Reflect.get(source, key, receiver)
      throw new Error(`cannot get property "${String(key)}" without inject`)
    },
  })
  return {
    ctx: ctx as unknown as Record<string, unknown>,
    services,
    registrations,
    injected,
    dictionaries,
    unload: () => { for (const dispose of disposers.splice(0)) dispose() },
  }
}

/** The caps answer a case wants the Host to give; `null` for a failed read. */
function stubCaps(caps: Record<string, unknown> | null): void {
  vi.stubGlobal('fetch', vi.fn(async () => caps === null
    ? new Response('nope', { status: 500 })
    : new Response(JSON.stringify(caps), { status: 200, headers: { 'content-type': 'application/json' } })))
}

/** Wait out the caps read and the React commit that follows it. */
const settle = async (): Promise<void> => { await new Promise(resolve => { setTimeout(resolve, 50) }) }

/** One stand-in form, answering what the case staged and recording writes. */
function formStub(snapshot: Record<string, unknown> = { status: 'ready', value: {}, writable: true }): {
  form: Record<string, unknown>
  writes: unknown[][]
} {
  const writes: unknown[][] = []
  const listeners = new Set<() => void>()
  const state = { ...snapshot }
  return {
    writes,
    form: {
      getSnapshot: () => state,
      subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
      mutate: vi.fn(async (operations: unknown[]) => { writes.push(operations); return true }),
    },
  }
}

/** The Settings page's face, as far as the cases that mount it read it. */
interface SettingsFace {
  readonly form: { getSnapshot: () => unknown }
  /** The DOM layers' glyph builder, its style widened to what a case passes. */
  readonly icons: { elementFor: (path: string, style: string, directory: boolean) => Element | null }
}

/**
 * Apply with the settings service present, then mount the page the way the
 * shell does.
 * @param beforeMount - runs after `apply` and before the page renders, for a
 * case that needs the glyph root to have drawn something first.
 * @returns the mounted page, its face, the writes it made, and its cleanup.
 */
async function mountedPage(beforeMount?: (face: SettingsFace) => void): Promise<{
  host: HTMLDivElement
  face: SettingsFace
  writes: unknown[][]
  /** Every entry the bundle registered. */
  registrations: Registration[]
  close(): void
}> {
  stubCaps({ platform: 'darwin', apps: [] })
  const loaded = loadBundle()
  const { ctx, services, registrations, unload } = contextFixture()
  const { form, writes } = formStub()
  services.configForms = {
    get: () => form,
    whileServed: (_namespaces: readonly string[], register: (served: ReadonlySet<string>) => () => void) => { register(new Set()); return () => {} },
  }
  ;(loaded.exports.apply as (ctx: unknown) => void)(ctx)
  await settle()
  const page = registrations.find(entry => entry.name === 'settings.section')
  const face = (page?.inject as () => SettingsFace)()
  beforeMount?.(face)
  const { createRoot } = await import('react-dom/client')
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  root.render(createElement(page?.component as never, { ...face, t: (key: string) => key }))
  await settle()
  return { host, face, writes, registrations, close: () => { root.unmount(); host.remove(); unload() } }
}

afterEach(() => { vi.unstubAllGlobals() })

describe('built client bundle', () => {
  it('registers through the module loader and exports the plugin face', () => {
    const loaded = loadBundle()
    // A client row identifies itself by package, so the face is apply/inject.
    expect(loaded.exports.apply).toBeTypeOf('function')
    expect(loaded.exports.inject).toEqual(['slots', 'locale'])
  })

  it('names every external from the shell module table', () => {
    const code = readFileSync(join(pluginRoot, 'lib/client.js'), 'utf8')
    const required = [...code.matchAll(/require\("([^"]+)"\)/g)].map(match => match[1] ?? '')
      .filter(name => !name.startsWith('.'))
    expect([...new Set(required)].filter(name => !PLATFORM.includes(name))).toEqual([])
  })

  it('applies without throwing and registers one dictionary set and one entry', async () => {
    stubCaps(null)
    const loaded = loadBundle()
    const { ctx, registrations, dictionaries, unload } = contextFixture()
    ;(loaded.exports.apply as (ctx: unknown) => void)(ctx)
    await settle()
    expect(dictionaries).toHaveLength(1)
    expect(dictionaries[0]?.namespace).toBe('dsh.fileLinkMenu')
    // Without the settings service there is no page to register.
    expect(registrations).toHaveLength(1)
    const entry = registrations[0] ?? {}
    expect(entry.name).toBe('conversation.input.overlay')
    expect(entry.id).toBe('file-link-menu')
    expect(entry.locale).toBe('dsh.fileLinkMenu')
    expect(entry.component).toBeTypeOf('function')
    unload()
  })

  it('registers its Settings page under the namespace the Host named', async () => {
    stubCaps({ platform: 'darwin', apps: [], settingsNamespace: 'renamed-entry' })
    const loaded = loadBundle()
    const { ctx, services, registrations, injected, unload } = contextFixture()
    const { form, writes } = formStub()
    const whileServed = vi.fn((namespaces: readonly string[], register: (served: ReadonlySet<string>) => () => void) => {
      register(new Set(namespaces))
      return () => {}
    })
    services.configForms = { get: vi.fn(() => form), whileServed }
    ;(loaded.exports.apply as (ctx: unknown) => void)(ctx)
    await settle()

    expect(services.configForms).toMatchObject({ get: expect.any(Function) })
    expect((services.configForms as { get: unknown }).get).toHaveBeenCalledWith('renamed-entry')
    expect(whileServed).toHaveBeenCalledWith(['renamed-entry'], expect.any(Function))
    expect(injected).toContain('settings.section')
    const page = registrations.find(entry => entry.name === 'settings.section')
    expect(page).toMatchObject({ id: 'file-link-menu', locale: 'dsh.fileLinkMenu', order: 40 })
    expect((page?.label as () => string)()).toBe('settings.nav')
    const face = (page?.inject as () => Record<string, unknown>)()
    expect(Object.keys(face).sort()).toEqual(['form', 'icons'])
    // The row's glyph is registered under the page's own id, and draws the
    // shell's link icon at the size the shell names.
    const glyph = registrations.find(entry => entry.name === 'settings.section.icon')
    expect(glyph).toMatchObject({ id: 'file-link-menu', locale: 'dsh.fileLinkMenu' })
    expect(renderToStaticMarkup(createElement(glyph?.component as never, { size: 16, active: false })))
      .toContain('data-primitives-art="link" width="16"')
    const markup = renderToStaticMarkup(createElement(page?.component as never, { ...face, t: (key: string) => key }))
    for (const key of ['settings.iconStyle.title', 'settings.shortNames.title', 'settings.toolBodies.title', 'settings.preview.title']) {
      expect(markup).toContain(key)
    }
    // An empty form value shows the defaults: the colored artwork's choice,
    // selected in the stand-in control (the stub ships no segmented control).
    expect(markup).toContain('aria-pressed="true"')
    // Each sample chip wears its own artwork: a React file, a Markdown file,
    // and a directory, in the order the preview line lists them.
    expect([...markup.matchAll(/data-primitives-art="([^"]+)"/g)].map(match => match[1]))
      .toEqual(['dsh:code', 'dsh:markdown', 'dsh:folder'])
    expect(writes).toEqual([])
    unload()
  })

  it('falls back to its own entry id when the Host named no namespace', async () => {
    stubCaps({ platform: 'darwin', apps: [] })
    const loaded = loadBundle()
    const { ctx, services, unload } = contextFixture()
    services.configForms = { get: vi.fn(() => formStub().form), whileServed: () => () => {} }
    ;(loaded.exports.apply as (ctx: unknown) => void)(ctx)
    await settle()
    expect((services.configForms as { get: unknown }).get).toHaveBeenCalledWith('file-link-menu')
    unload()
  })

  it('writes a Settings change back as one form write and follows the answer', async () => {
    const { host, writes, close } = await mountedPage()
    try {
      const switches = host.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')
      // Both switches start editable, at the defaults: names on, bodies off.
      expect(switches).toHaveLength(2)
      expect([...switches].map(input => input.checked)).toEqual([true, false])
      expect([...switches].map(input => input.disabled)).toEqual([false, false])
      switches[1]?.click()
      await settle()
      expect(writes).toEqual([[{ op: 'set', path: ['toolBodies'], value: true }]])
    } finally {
      close()
    }
  })

  /** Draw a Markdown chip first, so the glyph root holds that artwork. */
  const drawMarkdownFirst = (face: SettingsFace): void => {
    const chip = face.icons.elementFor('docs/readme.md', 'dsh', false)
    expect(chip?.getAttribute('data-primitives-art')).toBe('dsh:markdown')
  }

  it('uses the skill glyph in either visible style and falls back on an older shell', async () => {
    const SkillIcon = primitivesStub.IconSkillOutlineRegular
    const { face, close } = await mountedPage(drawMarkdownFirst)
    try {
      const path = '/w/.agents/skills/pdf/SKILL.md'
      const art = (style: string, directory = false) => face.icons.elementFor(path, style, directory)?.getAttribute('data-primitives-art')
      expect(art('dsh')).toBe('skill')
      expect(art('mono')).toBe('skill')
      expect(art('none')).toBeUndefined()
      expect(art('dsh', true)).toBe('dsh:folder')
      Reflect.deleteProperty(primitivesStub, 'IconSkillOutlineRegular')
      expect(art('dsh')).toBe('dsh:markdown')
      expect(art('mono')).toBe('mono:document')
    } finally {
      primitivesStub.IconSkillOutlineRegular = SkillIcon
      close()
    }
  })

  it('draws each sample chip its own artwork while React is rendering the page', async () => {
    // The Markdown artwork is the last thing the glyph root rendered, and is
    // what a glyph read during a React render would get instead of its own.
    const { host, close } = await mountedPage(drawMarkdownFirst)
    try {
      expect([...host.querySelectorAll('[data-flm-settings-chip]')].map(artIn))
        .toEqual([['dsh:code'], ['dsh:markdown'], ['dsh:folder']])
    } finally {
      close()
    }
  })

  it('registers no navigation glyph on a shell without the link icon', async () => {
    // A registered glyph replaces the shell's default one outright, so one
    // registered with nothing to draw would leave the row with no glyph.
    const link = primitivesStub.IconLinkOutlineRegular
    Reflect.deleteProperty(primitivesStub, 'IconLinkOutlineRegular')
    try {
      const { registrations, close } = await mountedPage()
      try {
        expect(registrations.some(entry => entry.name === 'settings.section')).toBe(true)
        expect(registrations.some(entry => entry.name === 'settings.section.icon')).toBe(false)
      } finally {
        close()
      }
    } finally {
      primitivesStub.IconLinkOutlineRegular = link
    }
  })

  it('puts no glyph on a chip drawn during a React render, and caches none', async () => {
    const { face, close } = await mountedPage(drawMarkdownFirst)
    try {
      const { createRoot } = await import('react-dom/client')
      const host = document.createElement('div')
      document.body.append(host)
      const root = createRoot(host)
      try {
        let drawn: Element | null = null
        const Ask = (): null => {
          drawn = face.icons.elementFor('src/b.tsx', 'dsh', false)
          return null
        }
        // The development build says what it did with the flush; the assertion
        // is on the wording no further than its subject.
        const warnings: string[] = []
        const errorSpy = vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
          warnings.push(args.map(String).join(' '))
        })
        try {
          root.render(createElement(Ask))
          await settle()
        } finally {
          errorSpy.mockRestore()
        }
        expect(warnings.join('\n')).toContain('flushSync')
        // A root does not flush while React is rendering, so the glyph cannot
        // be drawn: the chip goes without one rather than in the last artwork.
        expect(drawn).toBeNull()
        // Nothing stayed cached under that key. Asked for from outside a
        // render, the glyph is its own artwork.
        const chip = face.icons.elementFor('src/b.tsx', 'dsh', false)
        expect(chip?.getAttribute('data-primitives-art')).toBe('dsh:code')
      } finally {
        root.unmount()
        host.remove()
      }
    } finally {
      close()
    }
  })

  it('renders the registered component with the props the framework supplies', () => {
    const loaded = loadBundle()
    const { ctx, registrations, unload } = contextFixture()
    ;(loaded.exports.apply as (ctx: unknown) => void)(ctx)
    const entry = registrations[0] ?? {}
    const component = entry.component as (props: unknown) => unknown
    const inject = entry.inject as (sessionId: string) => Record<string, unknown>
    const markup = renderToStaticMarkup(createElement(
      component as never,
      { ...inject('session-under-test'), t: (key: string) => key },
    ))
    expect(markup).toContain('data-dsh-file-link-menu-anchor')
    expect(menuCalls.at(-1)).toMatchObject({ open: false, portal: true })
    unload()
  })

  it('never lets a registration failure escape apply', () => {
    const loaded = loadBundle()
    const { ctx, registrations, unload } = contextFixture()
    ;(ctx.locale as { register: unknown }).register = () => { throw new Error('locale service refused the dictionary') }
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => { (loaded.exports.apply as (ctx: unknown) => void)(ctx) }).not.toThrow()
    expect(registrations).toHaveLength(0)
    expect(errorSpy).toHaveBeenCalled()
    errorSpy.mockRestore()
    unload()
  })

  it('keeps a failing menu from breaking the surrounding render', async () => {
    // Error boundaries only run on the client renderer, which is also the
    // renderer the shell uses in the browser.
    const loaded = loadBundle()
    const { ctx, registrations, unload } = contextFixture()
    ;(loaded.exports.apply as (ctx: unknown) => void)(ctx)
    const entry = registrations[0] ?? {}
    const inject = entry.inject as (sessionId: string) => Record<string, unknown>
    const { createRoot } = await import('react-dom/client')
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    menuShouldThrow = true
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      root.render(createElement(entry.component as never, { ...inject('s1'), t: (key: string) => key }))
      await new Promise(resolve => { setTimeout(resolve, 50) })
      expect(host.innerHTML).not.toContain('data-dsh-file-link-menu-anchor')
    } finally {
      menuShouldThrow = false
      root.unmount()
      host.remove()
      errorSpy.mockRestore()
      unload()
    }
  })

  it('opens a link menu from a right-click and runs the copy action', async () => {
    const loaded = loadBundle()
    const { ctx, registrations, unload } = contextFixture()
    ;(loaded.exports.apply as (ctx: unknown) => void)(ctx)
    const entry = registrations[0] ?? {}
    const component = entry.component as (props: unknown) => unknown
    const inject = entry.inject as (sessionId: string) => Record<string, unknown>
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify({
      platform: 'darwin', fileManager: 'finder', desktop: true, apps: ['vscode'],
      openUrl: true, saveAs: true, saveLink: true,
    }), { status: 200, headers: { 'content-type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchSpy)
    const clipboard = { writeText: vi.fn(async () => {}) }
    Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true })
    const { createRoot } = await import('react-dom/client')
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    root.render(createElement(component as never, { ...inject('s1'), t: (key: string) => key }))
    await new Promise(resolve => { setTimeout(resolve, 50) })

    const anchor = document.createElement('a')
    anchor.setAttribute('href', 'https://example.com/doc')
    document.body.append(anchor)
    anchor.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 245, clientY: 118 }))
    await new Promise(resolve => { setTimeout(resolve, 50) })

    const menu = menuCalls.at(-1)
    expect(menu?.open).toBe(true)
    expect(menu?.contextual).toBe(true)
    expect(menu?.anchorPoint).toEqual({ x: 245, y: 118 })
    const rect = (menu?.getAnchorRect as () => DOMRect | null)()
    expect(rect?.x).toBe(245)
    expect(rect?.y).toBe(118)
    // Open fallback menu portals directly into document.body so no ancestor
    // transform/contain can offset DSH 0.2.2+'s fixed-position anchor span.
    expect(host.querySelector('[data-primitives-menu="stub"]')).toBeNull()
    expect(document.body.querySelector('[data-primitives-menu="stub"]')).not.toBeNull()
    const items = menu?.items as { id: string }[]
    // The link menu is two groups: browser hand-off, then link copies.
    expect(items.map(item => item.id))
      .toEqual(['link.openTab', 'link.openExternal', 'link.separator', 'link.copy', 'link.saveAs'])

    ;(menu?.onSelect as (id: string) => void)('link.copy')
    await new Promise(resolve => { setTimeout(resolve, 50) })
    expect(clipboard.writeText).toHaveBeenCalledWith('https://example.com/doc')
    anchor.remove()
    root.unmount()
    host.remove()
    unload()
  })
})

describe('the shared menu, driven through the built surface', () => {
  /** Apply with the shared menu service present, and mount one surface. */
  async function withSharedMenu(sessionId: string): Promise<{
    open: ReturnType<typeof vi.fn>
    anchor: HTMLAnchorElement
    unmount: () => void
  }> {
    stubCaps({ platform: 'darwin', apps: [] })
    const loaded = loadBundle()
    const { ctx, services, registrations, unload } = contextFixture()
    const open = vi.fn()
    services.contextMenus = { register: vi.fn(() => () => {}), open, notify: vi.fn() }
    ;(loaded.exports.apply as (ctx: unknown) => void)(ctx)
    const entry = registrations.find(item => item.name === 'conversation.input.overlay')
    const inject = entry?.inject as (id: string) => Record<string, unknown>
    const { createRoot } = await import('react-dom/client')
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    root.render(createElement(entry?.component as never, { ...inject(sessionId), t: (key: string) => key }))
    await settle()
    const anchor = document.createElement('a')
    anchor.setAttribute('href', 'https://example.com/one')
    document.body.append(anchor)
    return { open, anchor, unmount: () => { root.unmount(); host.remove(); anchor.remove(); unload() } }
  }

  it('hands the shared menu the pointer position and the Session the gesture landed in', async () => {
    const { open, anchor, unmount } = await withSharedMenu('session-injected')
    const conversation = document.createElement('div')
    conversation.setAttribute('data-conversation-session', 'session-on-screen')
    // Attached to the document: a gesture has to reach the document listener.
    document.body.append(conversation)
    conversation.append(anchor)
    anchor.dispatchEvent(new MouseEvent('contextmenu', {
      bubbles: true, cancelable: true, button: 2, clientX: 311, clientY: 190,
    }))
    expect(open).toHaveBeenCalledTimes(1)
    const [request, point] = open.mock.calls[0] as [{ kind: string; value: { sessionId: string } }, { x: number; y: number }]
    expect(request).toEqual({ kind: 'url', value: { sessionId: 'session-on-screen', url: 'https://example.com/one' } })
    expect(point).toEqual({ x: 311, y: 190 })
    unmount()
  })

  it('anchors a gesture with no pointer position at the control it named', async () => {
    const { open, anchor, unmount } = await withSharedMenu('session-injected')
    // jsdom lays nothing out; the control reports where it sits on screen.
    anchor.getBoundingClientRect = () => ({ left: 40, right: 220, top: 44, bottom: 64, width: 180, height: 20, x: 40, y: 44 }) as DOMRect
    anchor.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 }))
    const [, point] = open.mock.calls[0] as [unknown, { x: number; y: number }]
    // The viewport's top-left corner is where the raw (0, 0) would land.
    expect(point).toEqual({ x: 40, y: 64 })
    unmount()
  })

  it('answers one gesture once, however many conversations are on screen', async () => {
    const { open, anchor, unmount } = await withSharedMenu('session-first')
    // A second mounted conversation means a second surface listening on the
    // document: the shell treats a repeat on one target as a request to close,
    // so answering twice put the menu back that the first answer opened. Both
    // surfaces come from the one bundle the shell loads.
    const loaded = loadBundle()
    const { ctx, services, registrations, unload: unloadSecond } = contextFixture()
    services.contextMenus = { register: () => () => {}, open, notify: vi.fn() }
    ;(loaded.exports.apply as (ctx: unknown) => void)(ctx)
    const second = registrations.find(item => item.name === 'conversation.input.overlay')
    const injectSecond = second?.inject as (id: string) => Record<string, unknown>
    const { createRoot } = await import('react-dom/client')
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    root.render(createElement(second?.component as never, { ...injectSecond('session-second'), t: (key: string) => key }))
    try {
      await settle()
      anchor.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 10, clientY: 10 }))
      expect(open).toHaveBeenCalledTimes(1)
    } finally {
      root.unmount()
      host.remove()
      unloadSecond()
      unmount()
    }
  })

  it('wires contextMenus when the service starts after apply via ctx.inject', async () => {
    stubCaps({ platform: 'darwin', apps: ['vscode'], saveLink: true })
    const loaded = loadBundle()
    const { ctx, services, registrations, unload } = contextFixture()
    const pending: Array<{ deps: readonly string[]; run: (child: unknown) => void }> = []
    ;(ctx as { inject?: unknown }).inject = (deps: readonly string[], run: (child: unknown) => void) => {
      pending.push({ deps, run })
    }
    ;(loaded.exports.apply as (ctx: unknown) => void)(ctx)

    // Mount the surface while contextMenus is still absent (simulating startup
    // before dsh-client-ui-context-menu finishes waiting for shortcuts).
    const entry = registrations.find(item => item.name === 'conversation.input.overlay')
    const injectFace = entry?.inject as (id: string) => Record<string, unknown>
    const { createRoot } = await import('react-dom/client')
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    root.render(createElement(entry?.component as never, { ...injectFace('session-late'), t: (key: string) => key }))
    await settle()

    // Now contextMenus becomes available and Cordis invokes the inject callback.
    const register = vi.fn(() => () => {})
    const open = vi.fn()
    services.contextMenus = { register, open, notify: vi.fn() }
    for (const waiter of pending) {
      if (waiter.deps.includes('contextMenus')) waiter.run(ctx)
    }
    expect(register).toHaveBeenCalledTimes(3)

    const anchor = document.createElement('a')
    anchor.setAttribute('href', 'https://example.com/late')
    document.body.append(anchor)
    anchor.dispatchEvent(new MouseEvent('contextmenu', {
      bubbles: true, cancelable: true, button: 2, clientX: 412, clientY: 96,
    }))
    expect(open).toHaveBeenCalledTimes(1)
    expect(open).toHaveBeenCalledWith(
      { kind: 'url', value: { sessionId: 'session-late', url: 'https://example.com/late' } },
      { x: 412, y: 96 },
    )
    anchor.remove()
    root.unmount()
    host.remove()
    unload()
  })

  it('defers to a native link trigger when contextMenus is active, while still claiming paste attachments', async () => {
    const { open, anchor, unmount } = await withSharedMenu('session-native')
    const nativeHandled = vi.fn((event: MouseEvent) => { event.preventDefault() })
    anchor.addEventListener('contextmenu', nativeHandled)
    anchor.dispatchEvent(new MouseEvent('contextmenu', {
      bubbles: true, cancelable: true, button: 2, clientX: 120, clientY: 80,
    }))
    expect(nativeHandled).toHaveBeenCalledTimes(1)
    expect(open).not.toHaveBeenCalled()

    const pasteChip = document.createElement('button')
    pasteChip.setAttribute('data-ref-chip', 'file')
    pasteChip.setAttribute('title', '@paster-20261214.txt')
    const pasteNative = vi.fn((event: MouseEvent) => { event.preventDefault() })
    pasteChip.addEventListener('contextmenu', pasteNative)
    document.body.append(pasteChip)
    pasteChip.dispatchEvent(new MouseEvent('contextmenu', {
      bubbles: true, cancelable: true, button: 2, clientX: 150, clientY: 160,
    }))
    expect(pasteNative).not.toHaveBeenCalled()
    expect(open).toHaveBeenCalledTimes(1)
    expect(open).toHaveBeenCalledWith(
      { kind: 'dsh-file-link-menu/attachment', value: { sessionId: 'session-native', name: 'paster-20261214.txt' } },
      { x: 150, y: 160 },
    )
    pasteChip.remove()
    unmount()
  })
})

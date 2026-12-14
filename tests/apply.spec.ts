// @vitest-environment node
/**
 * Host plugin body.
 *
 * The context property proxy throws for a service a plugin did not declare in
 * `inject`, which is exactly how an optional lookup used to turn every route
 * into an unhandled handler failure. These cases pin the lookup that must
 * report absence instead: the plugin registers its routes either way, and the
 * two optional seats (the Loader that names its settings namespace, the
 * settings service that takes its page policy) change nothing when absent.
 */
import { mkdtemp, realpath, writeFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { describe, expect, it, vi } from 'vitest'
import { Config } from '../src/index.ts'
import { apply, inject, name } from '../src/index.ts'
import { CAPS_ROUTE, STAT_ROUTE } from '../src/shared.ts'

/** One route as the web server stand-in recorded it. */
interface RecordedRoute {
  readonly path: string
  readonly handler: (request: IncomingMessage, response: ServerResponse) => Promise<void> | void
}

/**
 * A context shaped like cordis: declared services read as properties, and any
 * other property read throws, while `get` answers for registered services.
 * `inject` is the core method: it hands the callback a scope where only the
 * requested services resolve.
 */
function hostContext(provided: Record<string, unknown>): {
  ctx: Record<string, unknown>
  routes: RecordedRoute[]
  warnings: string[]
  policies: unknown[]
  requested: string[][]
} {
  const routes: RecordedRoute[] = []
  const warnings: string[] = []
  const policies: unknown[] = []
  const requested: string[][] = []
  const strict = {
    get(source: Record<string, unknown>, key: string | symbol, receiver: unknown): unknown {
      if (key in source) return Reflect.get(source, key, receiver)
      throw new Error(`cannot get property "${String(key)}" without inject`)
    },
  }
  const target: Record<string, unknown> = {
    get: (service: string) => provided[service],
    effect: (run: () => unknown) => { run() },
    inject: (deps: string[], callback: (scope: Record<string, unknown>) => void) => {
      requested.push(deps)
      const scope: Record<string, unknown> = { effect: (run: () => unknown) => { run() } }
      for (const dep of deps) scope[dep] = provided[dep]
      callback(new Proxy(scope, strict))
    },
    fiber: provided.fiber,
    logger: { warn: (message: string) => { warnings.push(message) } },
    webServer: provided.webServer,
    connection: provided.connection,
  }
  const ctx = new Proxy(target, strict)
  return { ctx, routes, warnings, policies, requested }
}

/** The web server stand-in recording every registered route. */
function webServer(routes: RecordedRoute[]): { register: (route: RecordedRoute) => () => void } {
  return { register: (route) => { routes.push(route); return () => {} } }
}

/** Answer one recorded route as a GET and return its JSON body. */
async function getJson(route: RecordedRoute): Promise<Record<string, unknown>> {
  let body = ''
  const response = {
    statusCode: 200,
    setHeader: () => {},
    end: (text: string) => { body = text },
  } as unknown as ServerResponse
  await route.handler({ method: 'GET', headers: {}, url: route.path } as unknown as IncomingMessage, response)
  return JSON.parse(body) as Record<string, unknown>
}

/** Answer one recorded route as a POST with a JSON body and return its JSON body. */
async function postJson(route: RecordedRoute, payload: unknown): Promise<Record<string, unknown>> {
  let body = ''
  const response = {
    statusCode: 200,
    setHeader: () => {},
    end: (text: string) => { body = text },
  } as unknown as ServerResponse
  const request = Readable.from([Buffer.from(JSON.stringify(payload))]) as unknown as IncomingMessage
  Object.assign(request, { method: 'POST', url: route.path, headers: { 'content-type': 'application/json' } })
  await route.handler(request, response)
  return JSON.parse(body) as Record<string, unknown>
}

const ROUTES = [
  '/api/dsh-file-link-menu/caps',
  '/api/dsh-file-link-menu/attachment',
  '/api/dsh-file-link-menu/open',
  '/api/dsh-file-link-menu/reveal',
  '/api/dsh-file-link-menu/stat',
  '/api/dsh-file-link-menu/open-with',
  '/api/dsh-file-link-menu/download',
  '/api/dsh-file-link-menu/open-url',
  '/api/dsh-file-link-menu/download-link',
  '/api/dsh-file-link-menu/save-as',
  '/api/dsh-file-link-menu/save-link-as',
]

/** The plugin's fiber, carrying the entry the Loader started it from. */
const FIBER = { tag: 'fiber', entry: { options: { id: 'renamed-entry' } } }

/** A fiber the Loader started outside any entry. */
const LOOSE_FIBER = { tag: 'fiber' }

/** Default value one Config field declares. */
function fieldDefault(key: string): unknown {
  return Config.dict?.[key]?.meta.default
}

describe('host plugin face', () => {
  it('declares the two services its routes cannot work without', () => {
    expect(name).toBe('dsh-file-link-menu')
    expect(inject).toEqual(['webServer', 'connection'])
  })

  it('declares its editable values as volatile Config fields', () => {
    const fields = Config.dict
    expect(Object.keys(fields ?? {}).sort()).toEqual(['iconStyle', 'shortNames', 'toolBodies'])
    for (const field of Object.values(fields ?? {})) {
      expect(field.meta.volatile).toBe(true)
    }
    expect(fieldDefault('iconStyle')).toBe('dsh')
    expect(fieldDefault('shortNames')).toBe(true)
    expect(fieldDefault('toolBodies')).toBe(false)
  })

  it('registers every route when optional services are only reachable through ctx.get', () => {
    const recorder: RecordedRoute[] = []
    const { ctx } = hostContext({
      webServer: webServer(recorder),
      connection: { requestRejection: () => undefined },
      sessionQuery: { readSession: async () => ({ session: { cwd: '/tmp' } }) },
      sandboxPolicy: { workspaceRoot: '/tmp' },
    })
    expect(() => { apply(ctx as never) }).not.toThrow()
    expect(recorder.map(route => route.path)).toEqual(ROUTES)
  })

  it('still registers when the composition provides no optional services at all', () => {
    const recorder: RecordedRoute[] = []
    const { ctx, policies, requested } = hostContext({
      webServer: webServer(recorder),
      connection: { requestRejection: () => undefined },
      fiber: FIBER,
    })
    expect(() => { apply(ctx as never) }).not.toThrow()
    expect(recorder).toHaveLength(11)
    // The policy seat is asked for by name; with no service behind it nothing
    // is registered.
    expect(requested).toContainEqual(['settings'])
    expect(policies).toEqual([])
  })

  it('warns instead of throwing when the route carrier is missing', () => {
    const { ctx, warnings } = hostContext({})
    expect(() => { apply(ctx as never) }).not.toThrow()
    expect(warnings.join('\n')).toContain('no routes registered')
  })

  it('registers its routes even when the session store refuses reads', () => {
    const recorder: RecordedRoute[] = []
    const { ctx, warnings } = hostContext({
      webServer: webServer(recorder),
      connection: { requestRejection: () => undefined },
      sessionQuery: { readSession: async () => { throw new Error('session store offline') } },
    })
    apply(ctx as never)
    expect(recorder).toHaveLength(11)
    expect(warnings).toEqual([])
  })

  it('resolves a path against the workspace the Session header names', async () => {
    const workspace = await realpath(await mkdtemp(join(tmpdir(), 'flm-apply-')))
    await writeFile(join(workspace, 'README.md'), '# readme\n')
    const recorder: RecordedRoute[] = []
    const observations: unknown[][] = []
    const readSession = vi.fn()
    const { ctx, warnings } = hostContext({
      webServer: webServer(recorder),
      connection: { requestRejection: () => undefined },
      sessionQuery: {
        observeSession: async (id: string, options: unknown) => {
          observations.push([id, options])
          return { header: { cwd: workspace }, [Symbol.dispose]: () => {} }
        },
        readSession,
      },
    })
    apply(ctx as never)
    const stat = recorder.find(route => route.path === STAT_ROUTE)!
    expect(await postJson(stat, { sessionId: 's1', path: 'README.md' }))
      .toMatchObject({ ok: true, path: join(workspace, 'README.md'), isDirectory: false })
    // The header is what the route needs, and the observation is the seat that
    // answers it; `readSession` would replay the whole Session log instead.
    expect(observations).toEqual([['s1', { projectionMode: 'none' }]])
    expect(readSession).not.toHaveBeenCalled()
    expect(warnings).toEqual([])
  })

  it('falls back to the sandbox root when the session lookup fails', async () => {
    const workspace = await realpath(await mkdtemp(join(tmpdir(), 'flm-apply-')))
    await writeFile(join(workspace, 'README.md'), '# readme\n')
    const recorder: RecordedRoute[] = []
    const { ctx, warnings } = hostContext({
      webServer: webServer(recorder),
      connection: { requestRejection: () => undefined },
      sessionQuery: { observeSession: async () => { throw new Error('session store offline') } },
      sandboxPolicy: { workspaceRoot: workspace },
    })
    apply(ctx as never)
    const stat = recorder.find(route => route.path === STAT_ROUTE)!
    expect(await postJson(stat, { sessionId: 's1', path: 'README.md' }))
      .toMatchObject({ ok: true, path: join(workspace, 'README.md') })
    expect(warnings).toHaveLength(1)
  })

  it('publishes the id its entry was inserted under as its settings namespace', async () => {
    const recorder: RecordedRoute[] = []
    const { ctx } = hostContext({
      webServer: webServer(recorder),
      connection: { requestRejection: () => undefined },
      loader: {},
      fiber: FIBER,
    })
    apply(ctx as never)
    const caps = await getJson(recorder.find(route => route.path === CAPS_ROUTE)!)
    expect(caps.settingsNamespace).toBe('renamed-entry')
  })

  it('names the entry by its own id, not by the group-qualified id the Loader answers', async () => {
    // The settings service keys a form by the id the profile patch inserts the
    // entry under. For an entry inside a group the Loader's `locate` answers a
    // longer id, and no settings value is stored under that one.
    const recorder: RecordedRoute[] = []
    const { ctx } = hostContext({
      webServer: webServer(recorder),
      connection: { requestRejection: () => undefined },
      loader: { locate: () => 'include:renamed-entry' },
      fiber: FIBER,
    })
    apply(ctx as never)
    const caps = await getJson(recorder.find(route => route.path === CAPS_ROUTE)!)
    expect(caps.settingsNamespace).toBe('renamed-entry')
  })

  it('omits the settings namespace when the plugin was mounted outside any entry', async () => {
    const recorder: RecordedRoute[] = []
    const { ctx } = hostContext({
      webServer: webServer(recorder),
      connection: { requestRejection: () => undefined },
      loader: {},
      fiber: LOOSE_FIBER,
    })
    apply(ctx as never)
    const caps = await getJson(recorder.find(route => route.path === CAPS_ROUTE)!)
    expect('settingsNamespace' in caps).toBe(false)
  })

  it('omits the settings namespace when no Loader is composed', async () => {
    const recorder: RecordedRoute[] = []
    const { ctx } = hostContext({
      webServer: webServer(recorder),
      connection: { requestRejection: () => undefined },
    })
    apply(ctx as never)
    const caps = await getJson(recorder.find(route => route.path === CAPS_ROUTE)!)
    expect('settingsNamespace' in caps).toBe(false)
  })

  it('tells the settings service the plugin ships its own page, naming its own fiber', () => {
    const recorder: RecordedRoute[] = []
    const { ctx, policies } = hostContext({
      webServer: webServer(recorder),
      connection: { requestRejection: () => undefined },
      settings: { configure: (policy: unknown, owner: unknown) => { policies.push([policy, owner]); return () => {} } },
      fiber: FIBER,
    })
    expect(() => { apply(ctx as never) }).not.toThrow()
    // The policy is read through an injected child scope; without the plugin's
    // fiber the service would key it by the child's and keep offering a page
    // generated from the schema beside the one this plugin contributes.
    expect(policies).toEqual([[{ auto: false }, FIBER]])
  })

  it('registers no page policy when the plugin has no fiber to name', () => {
    const recorder: RecordedRoute[] = []
    const { ctx, policies } = hostContext({
      webServer: webServer(recorder),
      connection: { requestRejection: () => undefined },
      settings: { configure: (policy: unknown) => { policies.push(policy); return () => {} } },
    })
    expect(() => { apply(ctx as never) }).not.toThrow()
    expect(policies).toEqual([])
  })
})

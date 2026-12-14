// @vitest-environment node
/**
 * Remote-mirror behavior: the marker/path mapping of the remote module, and
 * the route branches a dsh-remote-ssh mirror session turns on — vscode opens
 * the remote folder through the bridge, save-as and download stream the file
 * over ssh, and a plain local session never takes those branches.
 */
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { realpath } from 'node:fs/promises'
import { Readable, Writable } from 'node:stream'
import { beforeEach, describe, expect, it } from 'vitest'
import { buildRoutes, type RouteDefinition } from '../src/routes.ts'
import { looksLikeFile, readMirror, toRemotePath } from '../src/remote.ts'
import type { RemoteIdeBridge } from '../src/remote.ts'
import { CAPS_ROUTE, DOWNLOAD_ROUTE, OPEN_WITH_ROUTE, SAVE_AS_ROUTE } from '../src/shared.ts'

class FakeResponse extends Writable {
  statusCode = 200
  headersSent = false
  readonly headers = new Map<string, string>()
  readonly chunks: Buffer[] = []
  setHeader(name: string, value: string): this {
    this.headers.set(name.toLowerCase(), value)
    return this
  }
  body(): string {
    return Buffer.concat(this.chunks).toString('utf8')
  }
  override _write(chunk: Buffer, _encoding: BufferEncoding, callback: (error?: Error | null) => void): void {
    this.chunks.push(Buffer.from(chunk))
    callback()
  }
}

function fakeRequest(method: string, url: string, body?: unknown): IncomingMessage {
  const payload = body === undefined ? [] : [Buffer.from(JSON.stringify(body))]
  const stream = Readable.from(payload) as unknown as IncomingMessage
  Object.assign(stream, { method, url, headers: body === undefined ? {} : { 'content-type': 'application/json' } })
  return stream
}

/** Bridge calls under test. */
const openedFolders: string[] = []
const catRequests: string[] = []
const bridge: RemoteIdeBridge = {
  openRemoteFolder: (_marker, folder, _app) => {
    openedFolders.push(folder)
    return { ok: true, value: { alias: 'dsh-remote-p1', folderUri: 'vscode-remote://ssh-remote+dsh-remote-p1' + folder } }
  },
  sshCatArgv: (_marker, path) => {
    catRequests.push(path)
    return ['ssh', 'user@host', `cat '${path}'`]
  },
  remoteRootOf: async () => '/srv/proj',
}

let mirrorDir = ''
let localDir = ''
let savedBytes: Buffer | undefined

function routes(sessionCwd?: (sessionId: string) => Promise<string | undefined>): readonly RouteDefinition[] {
  return buildRoutes({
    connection: { requestRejection: () => undefined },
    resolveRoot: async () => ({ workspace: localDir }),
    warn: () => {},
    launch: () => {},
    ...(sessionCwd === undefined ? {} : { sessionCwd }),
    remoteIdeOpen: () => bridge,
    sshCapture: async (argv, limit) => {
      if (savedBytes !== undefined && savedBytes.length > limit) throw new Error('too-large')
      return savedBytes ?? Buffer.from('remote-bytes')
    },
  })
}

async function call(route: RouteDefinition, method: string, url: string, body?: unknown): Promise<FakeResponse> {
  const response = new FakeResponse()
  await route.handler(fakeRequest(method, url, body), response as unknown as ServerResponse)
  return response
}

beforeEach(async () => {
  const base = await realpath(await mkdtemp(join(tmpdir(), 'flm-remote-')))
  mirrorDir = join(base, 'mirror')
  localDir = join(base, 'workspace')
  await mkdir(mirrorDir, { recursive: true })
  await mkdir(localDir, { recursive: true })
  await writeFile(join(mirrorDir, '.remote-ssh.json'), JSON.stringify({
    profileId: 'p1', host: 'server', port: 22, user: 'u', remotePath: '/srv/proj',
  }))
  await writeFile(join(localDir, 'README.md'), '# local\n')
  openedFolders.length = 0
  catRequests.length = 0
  savedBytes = undefined
})

describe('remote mapping', () => {
  it('reads the marker and maps both address spaces onto the remote root', async () => {
    const mirror = await readMirror(mirrorDir)
    expect(mirror).toMatchObject({ host: 'server', remotePath: '/srv/proj', user: 'u' })
    await expect(readMirror(localDir)).resolves.toBeUndefined()
    expect(toRemotePath(mirror!, mirrorDir, '/srv/proj/src/main.py')).toBe('/srv/proj/src/main.py')
    expect(toRemotePath(mirror!, mirrorDir, join(mirrorDir, 'src/util.ts'))).toBe('/srv/proj/src/util.ts')
    expect(toRemotePath(mirror!, mirrorDir, '/elsewhere/x')).toBeUndefined()
  })

  it('classifies file-shaped remote paths', () => {
    expect(looksLikeFile('/srv/proj/src/main.py')).toBe(true)
    expect(looksLikeFile('/srv/proj/src')).toBe(false)
  })
})

describe('mirror-session routes', () => {
  it('opens the remote folder through the bridge instead of a local app', async () => {
    const route = routes(async () => mirrorDir).find(r => r.path === OPEN_WITH_ROUTE)!
    const response = await call(route, 'POST', OPEN_WITH_ROUTE, { sessionId: 's1', path: '/srv/proj/src/main.py', app: 'vscode' })
    expect(response.statusCode).toBe(200)
    expect(openedFolders).toEqual(['/srv/proj/src'])
  })

  it('answers remote-unavailable when the bridge plugin is not loaded', async () => {
    const route = buildRoutes({
      connection: { requestRejection: () => undefined },
      resolveRoot: async () => ({ workspace: localDir }),
      warn: () => {},
      sessionCwd: async () => mirrorDir,
    }).find(r => r.path === OPEN_WITH_ROUTE)!
    const response = await call(route, 'POST', OPEN_WITH_ROUTE, { sessionId: 's1', path: '/srv/proj/x.py', app: 'vscode' })
    expect(response.statusCode).toBe(409)
    expect(JSON.parse(response.body()).error).toBe('remote-unavailable')
  })

  it('save-as streams the remote file over ssh into the chosen directory', async () => {
    savedBytes = Buffer.from('# remote readme\n')
    const route = routes(async () => mirrorDir).find(r => r.path === SAVE_AS_ROUTE)!
    const response = await call(route, 'POST', SAVE_AS_ROUTE, { sessionId: 's1', path: '/srv/proj/notes.md', directory: localDir })
    expect(response.statusCode).toBe(200)
    expect(catRequests).toEqual(['/srv/proj/notes.md'])
    const saved = JSON.parse(response.body()) as { savedPath: string }
    expect(saved.savedPath.endsWith('notes.md')).toBe(true)
  })

  it('download streams the ssh bytes as an attachment', async () => {
    savedBytes = Buffer.from('payload')
    const route = routes(async () => mirrorDir).find(r => r.path === DOWNLOAD_ROUTE)!
    const response = await call(route, 'GET', `${DOWNLOAD_ROUTE}?sessionId=s1&path=${encodeURIComponent('/srv/proj/a.txt')}`)
    expect(response.statusCode).toBe(200)
    expect(response.headers.get('content-disposition')).toContain('a.txt')
    expect(response.body()).toBe('payload')
  })

  it('keeps the local branch for a plain session', async () => {
    const list = routes(async () => localDir)
    const capsRoute = list.find(r => r.path === CAPS_ROUTE)!
    const caps = JSON.parse((await call(capsRoute, 'GET', CAPS_ROUTE)).body()) as { apps?: string[] }
    const open = list.find(r => r.path === OPEN_WITH_ROUTE)!
    const response = await call(open, 'POST', OPEN_WITH_ROUTE, { sessionId: 's1', path: join(localDir, 'README.md'), app: 'vscode' })
    expect(openedFolders).toEqual([])
    if (caps.apps?.includes('vscode')) {
      expect(response.statusCode).toBe(200)
    } else {
      // Hosts without VS Code (e.g. headless Linux CI) reject via the local
      // opener check rather than routing to the remote IDE bridge.
      expect(response.statusCode).toBe(400)
      expect((JSON.parse(response.body()) as { error?: string }).error).toBe('unknown-app')
    }
  })
})

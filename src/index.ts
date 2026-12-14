/**
 * Host half of dsh-file-link-menu.
 *
 * It owns the file and link actions the browser menu triggers: launch the
 * default application, select a file in the Host file manager, launch one
 * probed application, stream a Session file as an attachment, hand a URL to
 * the default browser, and stream a remote URL as an attachment. It also turns
 * an attached file's display name back into the stored path its card cannot
 * carry, and answers which workspace root a Session's paths resolve against
 * ({@link workspaceReader}). The browser never sees a Host path it can act on
 * without this half verifying it first.
 *
 * The module also exports the plugin's `Config` ({@link Config}): the schema
 * the settings service builds this plugin's settings form from.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { AdmittedRoots } from './authorize.ts'
import {
  attachmentStoreRoot, createAttachmentLookup, type AttachmentStoreService,
} from './attachments.ts'
import { buildRoutes, type RouteDefinition } from './routes.ts'
import { serviceOf } from './services.ts'
import { entryIdOf, installSettingsPagePolicy } from './settings.ts'
import { workspaceReader, type SessionQueryView, type WorkspaceReader } from './workspace.ts'

export { Config } from './settings.ts'

/** Cordis function-plugin name. */
export const name = 'dsh-file-link-menu'

/** The route carrier and the trust fence guarding every route. */
export const inject = ['webServer', 'connection']

/** Trust surface consumed here; the browser-side connection package owns the full type. */
interface ConnectionService {
  requestRejection(request: { readonly headers: import('node:http').IncomingMessage['headers'] }): 401 | 403 | undefined
}

/** The composition's HTTP carrier. */
interface WebServerService {
  register(route: RouteDefinition): () => void
}

/** Sandbox fallback for a Session whose own workspace root is unknown. */
interface SandboxPolicyService {
  readonly workspaceRoot?: string
}

/**
 * Name the workspace root each Session acts on.
 * @param ctx - host root context.
 * @param read - the reader of Session workspace roots.
 * @returns the resolver, taking the Session id the browser reported and
 *   answering its absolute workspace root, or undefined when none resolves.
 */
function workspaceResolver(ctx: Context, read: WorkspaceReader): (sessionId: string) => Promise<string | undefined> {
  return async (sessionId) => {
    // No Session is named, so no workspace can be resolved for one; the
    // deployment fallback below answers for a named Session whose cwd is unknown.
    if (sessionId.length === 0) return undefined
    // The Session's own `cwd` wins; a composition without the session query
    // service, or one whose lookup failed, falls back to the sandbox workspace
    // root, which is the same boundary the file tools enforce. An unresolved
    // workspace stays unresolved, which refuses every relative path rather
    // than resolving it somewhere else.
    const cwd = await read(sessionId)
    if (cwd !== undefined) return cwd
    const root = serviceOf<SandboxPolicyService>(ctx, 'sandboxPolicy')?.workspaceRoot
    return typeof root === 'string' && root.length > 0 ? root : undefined
  }
}

/**
 * Assemble the roots one Session may act on.
 * @param workspace - the Session's workspace root, when one resolved.
 * @param storeRoot - the attachment store root, when this backend has one.
 * @returns the workspace and attachment roots this Session may act on.
 */
function resolveRoots(workspace: string | undefined, storeRoot: string | undefined): AdmittedRoots {
  return {
    ...(workspace === undefined ? {} : { workspace }),
    ...(storeRoot === undefined ? {} : { attachments: storeRoot }),
  }
}

/**
 * Plugin body: register every route on the composition's web server.
 * @param ctx - host root context carrying `webServer` and `connection`.
 */
export function apply(ctx: Context): void {
  const connection = serviceOf<ConnectionService>(ctx, 'connection')
  const webServer = serviceOf<WebServerService>(ctx, 'webServer')
  if (connection === undefined || webServer === undefined) {
    ctx.logger?.warn?.('dsh-file-link-menu: webServer or connection unavailable; no routes registered')
    return
  }
  const store = serviceOf<AttachmentStoreService>(ctx, 'attachments')
  const storeRoot = attachmentStoreRoot(store)
  const lookup = createAttachmentLookup({
    store,
    warn: (message, error) => { ctx.logger?.warn?.(`dsh-file-link-menu: ${message}`, error) },
  })
  const namespace = entryIdOf(ctx)
  const workspaceOf = workspaceResolver(
    ctx,
    workspaceReader(
      serviceOf<SessionQueryView>(ctx, 'sessionQuery'),
      (message, error) => { ctx.logger?.warn?.(message, error) },
    ),
  )
  const routes = buildRoutes({
    connection,
    resolveRoot: async sessionId => resolveRoots(await workspaceOf(sessionId), storeRoot),
    resolveAttachment: lookup,
    warn: (message, error) => { ctx.logger?.warn?.(`dsh-file-link-menu: ${message}`, error) },
    sessionCwd: workspaceOf,
    remoteIdeOpen: () => serviceOf<import('./remote.ts').RemoteIdeBridge>(ctx, 'remoteIdeOpen'),
    ...(namespace === undefined ? {} : { settingsNamespace: namespace }),
  })
  for (const route of routes) {
    ctx.effect(() => webServer.register(route), `dsh-file-link-menu: ${route.path}`)
  }
  installSettingsPagePolicy(ctx)
  ctx.logger?.info?.(
    storeRoot === undefined
      ? 'dsh-file-link-menu: host routes ready — workspace files only (no attachment store on this composition)'
      : `dsh-file-link-menu: host routes ready — workspace files and attachments (${storeRoot})`,
  )
}

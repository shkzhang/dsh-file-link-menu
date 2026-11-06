/**
 * The shell's shared context-menu service, as far as this plugin uses it.
 *
 * dsh 0.2.2 added `@deepseek-ai/dsh-client-ui-context-menu`: one registry that
 * every reference menu feeds, so a right-click and a toolbar button can show
 * the same rows. The types are declared here instead of imported because the
 * package is supplied by the running shell at load time, never installed into
 * this repository's `node_modules` (see `dsh.client.inject`), and a type-only
 * import of an absent package fails the build.
 */

/** One row of the shell's menu. */
export interface ContextMenuAction {
  /** Stable id, unique within one provider and one target. */
  readonly id: string
  /** Localized row text. */
  readonly label: string
  /** Optional icon, rendered by the shell's `contextMenu.icon` slot. */
  readonly icon?: { readonly key: string; readonly src?: string }
  /** Renders the row dimmed and unselectable. */
  readonly disabled?: boolean
  /** Groups the row under a separator-above header. */
  readonly separatorBefore?: boolean
  /** A submenu; selecting the parent does nothing. */
  readonly children?: readonly ContextMenuAction[]
  /** The command this row runs. A row without `run` and without children is inert. */
  readonly run?: () => unknown
  /** Localized copy shown when `run` rejects. */
  readonly failureLabel?: string
}

/** The service the shell publishes when `ui-context-menu` is mounted. */
export interface ContextMenuService {
  /**
   * Contribute rows for one target kind.
   * @param input - target kind, ordering, and the resolver that returns the rows.
   * @returns the disposer that unregisters the contribution.
   */
  register<V>(input: {
    readonly id: string
    readonly target: string
    readonly order: number
    resolve(value: V, signal: AbortSignal): readonly ContextMenuAction[] | Promise<readonly ContextMenuAction[]>
  }): () => void
  /**
   * Open the shared menu at a viewport point.
   * @param target - the kind and the JSON-serializable value the rows resolve against.
   * @param point - viewport coordinates of the gesture.
   */
  open(target: { readonly kind: string; readonly value: unknown }, point: { readonly x: number; readonly y: number }): void
  /**
   * Report one finished or failed action through the shell's toast.
   * @param text - localized message.
   * @param success - whether the message reports success.
   */
  notify(text: string, success?: boolean): void
}

/** Target kinds this plugin contributes to. */
export const FILE_TARGET = 'file'
/** Remote links reuse the shell's own `url` kind, so its rows and ours merge. */
export const URL_TARGET = 'url'
/** Attachments have a display name, not a path, so they keep their own kind. */
export const ATTACHMENT_TARGET = 'dsh-file-link-menu/attachment'

/** Read one optional client service without failing the row when it is absent. */
export function optionalService<T>(ctx: object, key: string): T | undefined {
  const reader = (ctx as { get?: (name: string) => unknown }).get
  if (typeof reader === 'function') {
    const value = reader.call(ctx, key)
    return typeof value === 'object' && value !== null ? value as T : undefined
  }
  try {
    const value: unknown = Reflect.get(ctx, key)
    return typeof value === 'object' && value !== null ? value as T : undefined
  } catch {
    return undefined
  }
}

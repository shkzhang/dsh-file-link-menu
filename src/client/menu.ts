/**
 * Rows this plugin contributes to the shell's shared context menu.
 *
 * Since dsh 0.2.2 the shell owns one menu registry: `ui-file-actions` and
 * `ui-open-in-app` already contribute preview, open, reveal, copy, download and
 * save-as for `file`, and open-in-sidebar / open-in-browser / copy for `url`.
 * This module contributes only what the shell does not: the multi-application
 * `打开方式` submenu, the VS Code jump that carries a line number, and the
 * link/attachment save-as flows. Everything else was removed here on purpose —
 * duplicating a shipped row would show every user two identical entries.
 *
 * Rows are composed from the capabilities the Host reports (`CapsPayload`), so
 * a row that can only fail is never drawn.
 */
import type { CapsPayload } from '../shared.ts'
import { MenuActionError, type FileLinkMenuController } from './controller.ts'
import { ATTACHMENT_TARGET, FILE_TARGET, URL_TARGET, type ContextMenuAction } from './context-menu.ts'
import type { FileLinkMenuKey } from './locales.ts'
import type { MenuTarget } from './surfaces.ts'

/** Localized copy lookup, as the locale seat binds it. */
export type Translate = (key: FileLinkMenuKey, vars?: Readonly<Record<string, string | number>>) => string

/** Services and seats one resolve needs. */
export interface MenuDeps {
  readonly controller: FileLinkMenuController
  readonly t: Translate
  /** Shell directory chooser; absent compositions fall back to a download. */
  readonly pickDirectory?: () => Promise<string | null>
  /** Right-Sidebar preview; absent compositions fall back to the Host opener. */
  readonly previewFile?: (path: string) => void
  /** Shell toast; failures and completions reuse it. */
  readonly notify: (text: string, success?: boolean) => void
}

/** Submenu-parent row id; a child row is `file.openWith.<appId>`. */
const OPEN_WITH = 'file.openWith'
const OPEN_WITH_PREFIX = `${OPEN_WITH}.`

/** Application ids this plugin can name; an unnamed id is not offered. */
const APP_LABEL_KEYS: Readonly<Record<string, FileLinkMenuKey | undefined>> = {
  vscode: 'app.vscode',
  vscodeinsiders: 'app.vscodeinsiders',
  cursor: 'app.cursor',
  zed: 'app.zed',
  windsurf: 'app.windsurf',
  sublimetext: 'app.sublimetext',
  xcode: 'app.xcode',
  ghostty: 'app.ghostty',
  iterm: 'app.iterm',
  warp: 'app.warp',
  kitty: 'app.kitty',
  terminal: 'app.terminal',
}

/** Host failure codes mapped to the copy that explains them. */
const ERROR_KEYS: Readonly<Record<string, FileLinkMenuKey | undefined>> = {
  'copy-failed': 'error.copy',
  network: 'error.fetch',
  'invalid-path': 'error.badRequest',
  'bad-request': 'error.badRequest',
  'outside-workspace': 'error.outsideWorkspace',
  missing: 'error.missing',
  'no-workspace': 'error.noWorkspace',
  'unknown-attachment': 'error.unknownAttachment',
  'no-attachment-store': 'error.noAttachmentStore',
  'not-a-file': 'error.notAFile',
  'too-large': 'error.tooLarge',
  'unsupported-platform': 'error.unsupported',
  'unknown-app': 'error.unknownApp',
  'invalid-url': 'error.invalidUrl',
  'private-address': 'error.privateAddress',
  'unresolved-host': 'error.unresolvedHost',
  'fetch-failed': 'error.fetch',
  'bad-response': 'error.fetch',
  'too-many-redirects': 'error.fetch',
}

/** Reveal row label, following the Host file manager. */
function revealKey(caps: CapsPayload | null): FileLinkMenuKey {
  if (caps?.fileManager === 'explorer') return 'file.revealExplorer'
  if (caps?.fileManager === 'directory') return 'file.revealDirectory'
  return 'file.revealFinder'
}

/** Localized copy for one Host failure code. */
export function errorKey(code: string): FileLinkMenuKey {
  const mapped = ERROR_KEYS[code]
  if (mapped !== undefined) return mapped
  return code.startsWith('remote-') ? 'error.remote' : 'error.generic'
}

/** The kind one contribution resolves against. */
export interface FileMenuValue {
  readonly sessionId: string
  /** Absolute path; absent for attachments, whose display name the Host resolves. */
  readonly path?: string
  /** Display name of a pasted attachment, when this value is one. */
  readonly name?: string
  /** 1-based line to reveal in the target application. */
  readonly line?: number
}

/**
 * Report one failed action through the shell toast.
 * @param deps - seats the failure is reported through.
 * @param code - one Host failure code, or a generic marker.
 */
function reportFailure(deps: MenuDeps, code: string): void {
  console.warn(`[dsh-file-link-menu] action failed: ${code}`)
  deps.notify(deps.t(errorKey(code)), false)
}

/**
 * Run one Host call and report it.
 * @param deps - seats the result is reported through.
 * @param run - the call; a rejection carries a Host failure code.
 * @param done - copy reported on success, when the action has a visible outcome.
 * @returns the promise the menu awaits before it closes.
 */
async function attempt(deps: MenuDeps, run: () => Promise<void>, done?: FileLinkMenuKey): Promise<void> {
  try {
    await run()
    if (done !== undefined) deps.notify(deps.t(done), true)
  } catch (error: unknown) {
    reportFailure(deps, error instanceof MenuActionError ? error.code : 'generic')
  }
}

/**
 * Ask the Host where to write, then run the save.
 *
 * A composition without the Host chooser keeps the row meaningful by handing
 * the file to the browser's own attachment download.
 * @param deps - seats the chooser and the result are reported through.
 * @param action - writes into the chosen directory and answers the saved path.
 * @param fallback - runs when no directory chooser is mounted.
 * @returns the promise the menu awaits before it closes.
 */
async function saveInto(
  deps: MenuDeps,
  action: (directory: string) => Promise<string>,
  fallback: () => void,
): Promise<void> {
  if (deps.pickDirectory === undefined) {
    fallback()
    deps.notify(deps.t('action.saveStarted'), true)
    return
  }
  let directory: string | null
  try {
    directory = await deps.pickDirectory()
  } catch (error: unknown) {
    reportFailure(deps, error instanceof MenuActionError ? error.code : 'generic')
    return
  }
  if (directory === null || directory === '') {
    deps.notify(deps.t('action.saveCancelled'), false)
    return
  }
  try {
    const saved = await action(directory)
    deps.notify(deps.t('action.saved', { path: saved }), true)
  } catch (error: unknown) {
    reportFailure(deps, error instanceof MenuActionError ? error.code : 'generic')
  }
}

/**
 * Resolve one absolute path out of a value.
 *
 * A file value already carries it; an attachment value carries the display name
 * only — the store is content-addressed, so the Host resolves the name against
 * the store it wrote.
 * @param deps - controller the resolution goes through.
 * @param value - the menu target's value.
 * @returns the absolute path the rows run against.
 */
async function pathOf(deps: MenuDeps, value: FileMenuValue): Promise<string> {
  if (value.path !== undefined) return value.path
  if (value.name === undefined) throw new MenuActionError('invalid-path')
  return (await deps.controller.attachmentPath(value.name)).path
}

/**
 * Rows for one attachment target.
 *
 * Attachments are the one target kind the shell does not address: it has no
 * route from a pasted name to the stored file, so every row here is ours.
 * @param deps - seats the rows run through.
 * @param value - the attachment's Session and display name.
 * @returns the rows, in menu order.
 */
export function attachmentActions(deps: MenuDeps, value: FileMenuValue): readonly ContextMenuAction[] {
  const rows: ContextMenuAction[] = [
    {
      id: 'attachment.preview',
      label: deps.t('file.preview'),
      run: async () => {
        let path: string
        try {
          path = await pathOf(deps, value)
        } catch (error: unknown) {
          reportFailure(deps, error instanceof MenuActionError ? error.code : 'generic')
          return
        }
        try {
          deps.previewFile?.(path)
        } catch {
          // A Sidebar that refuses the address is a wiring fault, not a reason
          // to drop the gesture: the Host can still open the file.
          await attempt(deps, () => deps.controller.open(value.sessionId, path))
        }
      },
    },
    {
      id: 'attachment.open',
      label: deps.t('file.open'),
      run: () => attempt(deps, async () => { deps.controller.open(value.sessionId, await pathOf(deps, value)) }),
    },
  ]
  return rows
}

/**
 * Rows for one file target, beside whatever the shell already contributes.
 * @param deps - seats the rows run through.
 * @param value - the Session and absolute path.
 * @param caps - Host capabilities the rows are composed from.
 * @returns the rows, in menu order.
 */
export function fileActions(deps: MenuDeps, value: FileMenuValue, caps: CapsPayload | null): readonly ContextMenuAction[] {
  const apps = (caps?.apps ?? []).filter(id => APP_LABEL_KEYS[id] !== undefined)
  const rows: ContextMenuAction[] = []
  const withPath = (id: string, use: (path: string) => Promise<void> | void): ContextMenuAction => ({
    id,
    label: '',
    run: () => attempt(deps, async () => { await use(await pathOf(deps, value)) }),
  })
  if (apps.includes('vscode')) {
    const row = withPath('file.openInVscode', path => deps.controller.openWith(value.sessionId, path, 'vscode', value.line))
    rows.push({ ...row, label: deps.t('file.openInVscode') })
  }
  if (apps.length > 0) {
    rows.push({
      id: OPEN_WITH,
      label: deps.t('file.openWith'),
      children: apps.map(id => {
        const child = withPath(`${OPEN_WITH_PREFIX}${id}`, path => deps.controller.openWith(value.sessionId, path, id, value.line))
        return { ...child, label: deps.t(APP_LABEL_KEYS[id] as FileLinkMenuKey) }
      }),
    })
  }
  return rows
}

/**
 * Rows for one remote link.
 *
 * The shell's `url` kind already offers open-in-browser and copy, so only the
 * Host-side save remains — it is the one row that needs a chooser and a fetch.
 * @param deps - seats the rows run through.
 * @param value - the Session and the validated URL.
 * @param caps - Host capabilities the rows are composed from.
 * @returns the rows, in menu order.
 */
export function linkActions(deps: MenuDeps, value: { readonly sessionId: string; readonly url: string }, caps: CapsPayload | null): readonly ContextMenuAction[] {
  if (caps?.saveLink !== true) return []
  return [{
    id: 'link.saveAs',
    label: deps.t('link.saveAs'),
    separatorBefore: true,
    run: () => saveInto(
      deps,
      directory => deps.controller.saveLinkAs(value.url, directory),
      () => { deps.controller.downloadLink(value.url) },
    ),
  }]
}

/**
 * Rows for one attachment target, keyed by the kind the shell dispatches on.
 * @param deps - seats the rows run through.
 * @param value - the attachment's Session and display name.
 * @returns the rows, in menu order.
 */
export function resolveAttachment(deps: MenuDeps, value: FileMenuValue): readonly ContextMenuAction[] {
  return attachmentActions(deps, value)
}

/** Target kinds this plugin contributes to. */
export const TARGETS = { file: FILE_TARGET, url: URL_TARGET, attachment: ATTACHMENT_TARGET } as const

/** Attachment rows also carry save/reveal, which the shell cannot address. */
export function attachmentFullActions(deps: MenuDeps, value: FileMenuValue, caps: CapsPayload | null): readonly ContextMenuAction[] {
  const rows: ContextMenuAction[] = [...attachmentActions(deps, value)]
  if (caps?.saveAs === true) {
    rows.push({
      id: 'attachment.saveAs',
      label: deps.t('file.saveAs'),
      separatorBefore: true,
      run: () => saveInto(
        deps,
        async (directory) => deps.controller.saveAs(value.sessionId, await pathOf(deps, value), directory),
        () => { void pathOf(deps, value).then(path => { deps.controller.download(value.sessionId, path) }, () => { reportFailure(deps, 'generic') }) },
      ),
    })
  }
  rows.push({
    id: 'attachment.copyPath',
    label: deps.t('file.copyPath'),
    run: () => attempt(deps, async () => { await deps.controller.copyText(await pathOf(deps, value)) }, 'action.copied'),
  })
  if (caps?.desktop === true) {
    rows.push({
      id: 'attachment.reveal',
      label: deps.t(revealKey(caps)),
      separatorBefore: true,
      run: () => attempt(deps, async () => { await deps.controller.reveal(value.sessionId, await pathOf(deps, value)) }),
    })
  }
  return rows
}

/**
 * Translate one detected DOM target into the shell's target envelope.
 *
 * The shell dispatches its own contributions on `kind`, so reusing `file` and
 * `url` is what merges our rows with the shipped ones; an attachment keeps a
 * private kind because the shell has no name-to-path route.
 * @param target - what the gesture landed on.
 * @param sessionId - the Session whose workspace the rows act in.
 * @returns the kind and JSON-serializable value the menu resolves against.
 */
export function menuRequestOf(target: MenuTarget, sessionId: string): { readonly kind: string; readonly value: unknown } {
  if (target.kind === 'link') return { kind: URL_TARGET, value: { sessionId, url: target.url } }
  if (target.kind === 'attachment') return { kind: ATTACHMENT_TARGET, value: { sessionId, name: target.name } }
  const value: FileMenuValue = target.line === undefined
    ? { sessionId, path: target.path }
    : { sessionId, path: target.path, line: target.line }
  return { kind: FILE_TARGET, value }
}

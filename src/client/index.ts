/**
 * Browser half of dsh-file-link-menu: register the bilingual dictionaries, the
 * overlay contribution that owns the right-click menu, the two chip layers
 * that re-dress every path in the conversation, and the Settings page with its
 * glyph in the Settings navigation.
 *
 * The overlay contribution renders no visible chrome; it is the lifecycle host
 * for the capture-phase `contextmenu` and `click` listeners, the portaled menu,
 * and the attachment preview, so the plugin gains both without claiming any
 * slot a feature already occupies. The chip layers and the Settings page are
 * installed on the same axis: each is one effect, disposed with the plugin,
 * and they meet only through the one preference holder.
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import { FileLinkMenuController } from './controller.ts'
import { attachChipEnhancement } from './enhance.ts'
import { attachInlinePathChips } from './inline.ts'
import { createIconFactory, linkIconOf } from './icons.ts'
import { FileLinkMenuSurface, type FileLinkMenuInjected } from './FileLinkMenu.tsx'
import { SETTINGS_SECTION, SETTINGS_SECTION_ICON, type ConfigFormsService } from './config-forms.ts'
import { FileLinkMenuNavIcon, FileLinkMenuSettingsPage, type FileLinkMenuSettingsInjected } from './SettingsPage.tsx'
import type { MenuTarget } from './surfaces.ts'
import {
  ATTACHMENT_TARGET,
  FILE_TARGET,
  URL_TARGET,
  optionalService,
  whenService,
  type ContextMenuService,
} from './context-menu.ts'
import { attachmentFullActions, fileActions, linkActions, menuRequestOf, type FileMenuValue, type MenuDeps, type Translate } from './menu.ts'
import { en, NS, zh } from './locales.ts'
import { previewFileInSidebar, type SidebarRightService } from './preview.ts'
import { ChipPreferenceForm, SETTINGS_NAMESPACE } from './settings-form.ts'
import type { CapsPayload } from '../shared.ts'
import './chips.module.css'
import './inline.module.css'
import './settings.module.css'

/** Required services for locale registration and the overlay contribution. */
export const inject = ['slots', 'locale']

/** Host directory chooser exposed by the workspace plugin, when it is mounted. */
interface DirectoryPickerService {
  pickDirectory(): Promise<string | null>
}

/**
 * Id of this plugin's row in the Settings navigation. Its page and its glyph
 * are both addressed by it.
 */
const SETTINGS_ROW = 'file-link-menu'

export type { FileLinkMenuInjected, FileLinkMenuProps } from './FileLinkMenu.tsx'
export { FileLinkMenuController } from './controller.ts'

/**
 * Client plugin body: one dictionary effect and one list entry.
 *
 * A client row that throws while registering takes the rest of the client
 * composition with it, and every other plugin's UI disappears with no
 * explanation the user can act on. This plugin only adds a menu, so it fails
 * soft and loud on the console instead: the shell's own menus stay exactly as
 * they were.
 * @param ctx - client root context.
 */
export function apply(ctx: ClientContext): void {
  try {
    const controller = new FileLinkMenuController()
    ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-file-link-menu: dictionaries')
    const t = (ctx.locale as unknown as { bind(ns: string): Translate }).bind(NS)

    // dsh 0.2.2 owns one context menu. Contributing rows through `whenService`
    // handles both immediate availability and late-loading `ui-context-menu`
    // (which waits on `shortcuts` while this plugin only requires `slots` and
    // `locale`). When the service is absent (an older shell) the surface keeps
    // its own portaled menu below.
    let activeMenus: ContextMenuService | undefined
    whenService<ClientContext, ContextMenuService>(ctx, 'contextMenus', (child, menus) => {
      activeMenus = menus
      child.effect(() => () => {
        if (activeMenus === menus) activeMenus = undefined
      }, 'dsh-file-link-menu: active contextMenus')
      /** Seats a resolve runs through; services are read at resolve time. */
      const depsFor = (value: FileMenuValue): MenuDeps => {
        const picker = optionalService<DirectoryPickerService>(ctx, 'uiWorkspace')
        const sidebar = optionalService<SidebarRightService>(ctx, 'sidebarRight')
        return {
          controller,
          t,
          notify: (text: string, success?: boolean) => { menus.notify(text, success) },
          ...(picker === undefined ? {} : { pickDirectory: () => picker.pickDirectory() }),
          ...(sidebar === undefined || value.sessionId === '' ? {} : {
            previewFile: (path: string) => { previewFileInSidebar(sidebar, value.sessionId, path) },
          }),
        }
      }
      const capsNow = async (): Promise<CapsPayload | null> => {
        try {
          return controller.known ?? await controller.loadCaps()
        } catch {
          return null
        }
      }
      child.effect(() => menus.register<FileMenuValue>({
        id: 'dsh-file-link-menu/file',
        target: FILE_TARGET,
        order: 300,
        resolve: async value => fileActions(depsFor(value), value, await capsNow()),
      }), 'dsh-file-link-menu: shared file rows')
      child.effect(() => menus.register<{ readonly sessionId: string; readonly url: string }>({
        id: 'dsh-file-link-menu/url',
        target: URL_TARGET,
        order: 300,
        resolve: async value => linkActions(depsFor({ sessionId: value.sessionId }), value, await capsNow()),
      }), 'dsh-file-link-menu: shared url rows')
      child.effect(() => menus.register<FileMenuValue>({
        id: 'dsh-file-link-menu/attachment',
        target: ATTACHMENT_TARGET,
        order: 300,
        resolve: async value => attachmentFullActions(depsFor(value), value, await capsNow()),
      }), 'dsh-file-link-menu: shared attachment rows')
    })

    // One holder for the choices the Settings page edits. Both chip layers
    // follow it, so a change applies to every chip on the page without
    // remounting either layer.
    const preferences = new ChipPreferenceForm()
    const icons = createIconFactory()
    // The Session a chip click acts through, for text that sits in no
    // conversation root. The overlay contribution's inject runs per
    // conversation, so this is whichever conversation mounted last; a text
    // node inside a conversation names its own, which the layer reads itself.
    const injected = { id: '', preview: undefined as ((path: string) => void) | undefined }
    const sessionFor = (): string | undefined => (injected.id === '' ? undefined : injected.id)
    // A chip click matches the official chips' primary action: a file opens
    // in the right Sidebar when it is composed, the default application
    // otherwise; a directory has no Sidebar type and reveals in the file
    // manager instead.
    const quietOpen = (path: string, isDirectory: boolean, sessionId: string | undefined): void => {
      // Without a Session the Host has no workspace to resolve the path
      // against, and no action to take in.
      if (sessionId === undefined) return
      if (isDirectory) {
        void controller.reveal(sessionId, path).catch(() => {})
        return
      }
      const preview = injected.preview
      if (preview !== undefined) {
        try {
          preview(path)
        } catch {
          // A composed editor may refuse the file; the default application
          // is the fallback that never depends on composition.
          void controller.open(sessionId, path).catch(() => {})
        }
        return
      }
      void controller.open(sessionId, path).catch(() => {})
    }
    ctx.effect(() => {
      const chips = attachChipEnhancement(icons.elementFor, preferences.current, name => t('chip.skill', { name }))
      const stopLocale = ctx.locale.subscribe(chips.scan)
      const inline = attachInlinePathChips({
        session: sessionFor,
        stat: async (token, sessionId) => sessionId === undefined ? null : controller.stat(sessionId, token),
        open: quietOpen,
      })
      const stop = preferences.subscribe(() => {
        chips.configure(preferences.current)
        inline.configure(preferences.current)
      })
      return () => {
        stop()
        stopLocale()
        chips.dispose()
        inline.dispose()
      }
    }, 'dsh-file-link-menu: path chips')

    // The Settings page, on the shell's own Settings panel. It exists only
    // while the Host serves this plugin's settings: the page edits that value,
    // and a composition whose Host has no settings service shows none.
    whenService<ClientContext, ConfigFormsService>(ctx, 'configForms', (child, forms) => {
      let live = true
      child.effect(() => () => { live = false }, 'dsh-file-link-menu: settings lifetime')
      // The namespace is the Host's to name — the profile entry id this plugin
      // is loaded under — and it arrives with the capabilities.
      void controller.loadCaps().then((caps) => {
        if (!live) return
        const namespace = caps?.settingsNamespace ?? SETTINGS_NAMESPACE
        preferences.follow(forms.get(namespace))
        child.effect(
          () => forms.whileServed([namespace], () => {
            const page = ctx.slots.inject(SETTINGS_SECTION, () => ctx.slots.register({
              name: SETTINGS_SECTION,
              id: SETTINGS_ROW,
              // Behind the shell's own sections, in the company of plugin pages.
              order: 40,
              label: () => t('settings.nav'),
              locale: NS,
              inject: (): FileLinkMenuSettingsInjected => ({ form: preferences, icons }),
            }, FileLinkMenuSettingsPage))
            // A registered glyph replaces the shell's default one outright, so
            // the row keeps that default on a shell without the link icon.
            const glyph = linkIconOf() === undefined ? () => {}
              : ctx.slots.inject(SETTINGS_SECTION_ICON, () => ctx.slots.register({
                name: SETTINGS_SECTION_ICON,
                id: SETTINGS_ROW,
                locale: NS,
              }, FileLinkMenuNavIcon))
            return () => {
              glyph()
              page()
            }
          }),
          'dsh-file-link-menu: settings page',
        )
      }).catch((error: unknown) => {
        console.warn('[dsh-file-link-menu] settings page not registered', error)
      })
    })

    // The composer's overlay anchor, not the Session header: the header is not
    // rendered while a Session has no messages yet, and that is exactly the
    // Session whose composer holds a freshly attached file. Both the menu and
    // the toast portal to the page, so nothing here is laid out or clipped.
    ctx.slots.inject('conversation.input.overlay', () => ctx.slots.register({
      name: 'conversation.input.overlay',
      id: 'file-link-menu',
      // Among the composer's overlays the entry renders nothing visible, so its
      // order only decides where the invisible host sits.
      order: 1000,
      locale: NS,
      // Optional services are read here rather than in `apply`: the injection
      // runs once the client composition is up, while a row applied earlier
      // than the workspace or Sidebar plugin would still find it missing.
      inject: (sessionId?: string): FileLinkMenuInjected => {
        // A composition without the workspace plugin keeps the browser download.
        const picker = optionalService<DirectoryPickerService>(ctx, 'uiWorkspace')
        // Without the right Sidebar an attachment click opens the file instead.
        const sidebar = optionalService<SidebarRightService>(ctx, 'sidebarRight')
        injected.id = sessionId ?? ''
        injected.preview = sidebar === undefined || sessionId === undefined || sessionId.length === 0
          ? undefined
          : (path: string) => previewFileInSidebar(sidebar, sessionId, path)
        const currentMenus = (): ContextMenuService | undefined =>
          activeMenus ?? optionalService<ContextMenuService>(ctx, 'contextMenus')
        return {
          sessionId: sessionId ?? '',
          controller,
          hasSharedMenu: () => currentMenus() !== undefined,
          openMenu: (target: MenuTarget, point: { readonly x: number; readonly y: number }, sessionIdOfGesture: string): boolean => {
            const current = currentMenus()
            if (current === undefined) return false
            current.open(menuRequestOf(target, sessionIdOfGesture), point)
            return true
          },
          ...(picker === undefined ? {} : { pickDirectory: () => picker.pickDirectory() }),
          ...(sidebar === undefined ? {} : {
            previewFile: (path: string) => {
              if (sessionId === undefined || sessionId.length === 0) {
                throw new Error('no Session is on screen to preview in')
              }
              previewFileInSidebar(sidebar, sessionId, path)
            },
          }),
        }
      },
    }, FileLinkMenuSurface))
  } catch (error: unknown) {
    console.error('[dsh-file-link-menu] client registration failed; the built-in menus are untouched', error)
  }
}

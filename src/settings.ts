/**
 * Plugin configuration and the policy that tells the settings service this
 * plugin ships its own page.
 *
 * Since dsh 0.1.7 a plugin declares its editable values on its own Cordis
 * `Config` with `.volatile()` fields. The settings service projects exactly
 * those fields into a form addressed by the plugin's profile entry id, and a
 * committed write lands in the active profile's Cordis patch without
 * remounting the plugin. The Host half reads none of them: every field is a
 * display preference the browser half applies, so this module is the schema the
 * settings document is built from and nothing more.
 *
 * `@deepseek-ai/schemastery` is a runtime dependency rather than a peer: the
 * schema must be a schemastery `Schema` object for the settings service to
 * project it, and the Host supplies no copy a plugin can import.
 */
import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { serviceOf } from './services.ts'

/**
 * Settings namespace, which is the profile entry id this plugin is loaded
 * under (`cordis.patch.yml` inserts it as `file-link-menu`). The browser half
 * prefers the namespace the Host reports in the caps payload, so renaming the
 * entry in a profile needs no change here; this constant is what remains when
 * a composition exposes no Loader to ask.
 */
export const SETTINGS_NAMESPACE = 'file-link-menu'

/** Where a chip's file glyph comes from. */
export type IconStyle = 'dsh' | 'mono' | 'none'

/**
 * Runtime schema. Every field is `volatile()`, the one kind of field the
 * settings form may edit.
 */
export const Config = z.object({
  iconStyle: z.union(['dsh', 'mono', 'none'])
    .default('dsh')
    .description('Chip glyph artwork: dsh (the shell\'s colored FileTypeIcon), mono (outline icons in the text color), none')
    .volatile(),
  shortNames: z.boolean()
    .default(true)
    .description('Show the file name on a path chip; off shows the full path')
    .volatile(),
  toolBodies: z.boolean()
    .default(false)
    .description('Also chip the paths inside a tool call\'s parameter and output body; off keeps the description line only')
    .volatile(),
})

/** A Loader entry as far as its own id is known: the Loader attaches it to the fiber it starts. */
interface LoaderEntry {
  /** The entry's options as the profile declares them; `id` is what it was inserted under. */
  readonly options: { readonly id?: unknown }
}

/** The settings service's page-policy seat (`ctx.settings`). */
interface SettingsService {
  /**
   * Register a plugin instance's automatic-page policy.
   * @param presentation - `auto` defaults to true; false means the plugin
   *   renders its own page and no form is generated from the schema.
   * @param owner - the fiber of the plugin the policy is about. It defaults to
   *   the fiber of the context the service is read through, which inside an
   *   injected child scope is the child's, not the plugin's.
   * @returns the disposer that withdraws the policy.
   */
  configure(presentation: { readonly auto?: boolean }, owner?: unknown): () => void
}

/**
 * The fiber of this plugin instance, or undefined when the context names none.
 * @param ctx - host root context of this plugin instance.
 * @returns the fiber, or undefined when the context refuses the read or has none.
 */
function fiberOf(ctx: Context): unknown {
  try {
    return (ctx as { fiber?: unknown }).fiber
  } catch {
    // A context proxy that refuses the read names no fiber to go by, so the
    // browser addresses the built-in namespace instead.
    return undefined
  }
}

/**
 * The id this plugin's profile entry is addressed by, which is the namespace
 * its settings form is stored under.
 *
 * It is the entry's OWN id — the one the profile patch inserts it under
 * (`file-link-menu`) — and not the path-qualified id an entry inside a group
 * also answers to (`include:file-link-menu`): the settings service keys a form
 * by the former, so a Host that reported the latter named a namespace nothing
 * is stored under, and the page that waited for it never appeared.
 * @param ctx - host root context of this plugin instance.
 * @returns the entry id, or undefined when no Loader is composed (tests, a
 * composition without one) or the plugin was mounted outside any entry.
 */
export function entryIdOf(ctx: Context): string | undefined {
  // The entry marker is the Loader's, so it is read only where one is composed.
  if (serviceOf<object>(ctx, 'loader') === undefined) return undefined
  const fiber = fiberOf(ctx)
  if (fiber === undefined) return undefined
  const id = (fiber as { entry?: LoaderEntry }).entry?.options.id
  return typeof id === 'string' && id.length > 0 ? id : undefined
}

/**
 * Tell the settings service that this plugin renders its own settings page.
 *
 * The service generates a form from the schema for any plugin without a policy;
 * registering one prevents a second, schema-generated page from appearing
 * beside the contributed one. The registration lives in an optional child
 * scope so the business plugin runs without the settings service, and a late
 * or replaced service still picks the policy up.
 * @param ctx - host root context of this plugin instance.
 */
export function installSettingsPagePolicy(ctx: Context): void {
  if (typeof ctx.inject !== 'function') return
  const owner = fiberOf(ctx)
  if (owner === undefined) return
  ctx.inject(['settings'], (scope: Context) => {
    const settings = (scope as { settings?: SettingsService }).settings
    if (settings === undefined || typeof settings.configure !== 'function') return
    // Named for this plugin's own fiber: read through the child scope alone,
    // the service would key the policy by the child's fiber and go on offering
    // to generate a page from the schema beside the one this plugin contributes.
    scope.effect(() => settings.configure({ auto: false }, owner), 'dsh-file-link-menu: settings page policy')
  })
}

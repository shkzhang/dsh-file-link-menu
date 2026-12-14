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
import type { Context } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
/**
 * Settings namespace, which is the profile entry id this plugin is loaded
 * under (`cordis.patch.yml` inserts it as `file-link-menu`). The browser half
 * prefers the namespace the Host reports in the caps payload, so renaming the
 * entry in a profile needs no change here; this constant is what remains when
 * a composition exposes no Loader to ask.
 */
export declare const SETTINGS_NAMESPACE = "file-link-menu";
/** Where a chip's file glyph comes from. */
export type IconStyle = 'dsh' | 'mono' | 'none';
/**
 * Runtime schema. Every field is `volatile()`, the one kind of field the
 * settings form may edit.
 */
export declare const Config: z<Schemastery.ObjectS<NoInfer<{
    iconStyle: z<"dsh" | "mono" | "none", "dsh" | "mono" | "none", "volatile-defined">;
    shortNames: z<boolean, boolean, "volatile-defined">;
    toolBodies: z<boolean, boolean, "volatile-defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    iconStyle: z<"dsh" | "mono" | "none", "dsh" | "mono" | "none", "volatile-defined">;
    shortNames: z<boolean, boolean, "volatile-defined">;
    toolBodies: z<boolean, boolean, "volatile-defined">;
}>>, "plain">;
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
export declare function entryIdOf(ctx: Context): string | undefined;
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
export declare function installSettingsPagePolicy(ctx: Context): void;
//# sourceMappingURL=settings.d.ts.map
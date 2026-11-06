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
import type { CapsPayload } from '../shared.ts';
import { type FileLinkMenuController } from './controller.ts';
import { type ContextMenuAction } from './context-menu.ts';
import type { FileLinkMenuKey } from './locales.ts';
import type { MenuTarget } from './surfaces.ts';
/** Localized copy lookup, as the locale seat binds it. */
export type Translate = (key: FileLinkMenuKey, vars?: Readonly<Record<string, string | number>>) => string;
/** Services and seats one resolve needs. */
export interface MenuDeps {
    readonly controller: FileLinkMenuController;
    readonly t: Translate;
    /** Shell directory chooser; absent compositions fall back to a download. */
    readonly pickDirectory?: () => Promise<string | null>;
    /** Right-Sidebar preview; absent compositions fall back to the Host opener. */
    readonly previewFile?: (path: string) => void;
    /** Shell toast; failures and completions reuse it. */
    readonly notify: (text: string, success?: boolean) => void;
}
/** Localized copy for one Host failure code. */
export declare function errorKey(code: string): FileLinkMenuKey;
/** The kind one contribution resolves against. */
export interface FileMenuValue {
    readonly sessionId: string;
    /** Absolute path; absent for attachments, whose display name the Host resolves. */
    readonly path?: string;
    /** Display name of a pasted attachment, when this value is one. */
    readonly name?: string;
    /** 1-based line to reveal in the target application. */
    readonly line?: number;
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
export declare function attachmentActions(deps: MenuDeps, value: FileMenuValue): readonly ContextMenuAction[];
/**
 * Rows for one file target, beside whatever the shell already contributes.
 * @param deps - seats the rows run through.
 * @param value - the Session and absolute path.
 * @param caps - Host capabilities the rows are composed from.
 * @returns the rows, in menu order.
 */
export declare function fileActions(deps: MenuDeps, value: FileMenuValue, caps: CapsPayload | null): readonly ContextMenuAction[];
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
export declare function linkActions(deps: MenuDeps, value: {
    readonly sessionId: string;
    readonly url: string;
}, caps: CapsPayload | null): readonly ContextMenuAction[];
/**
 * Rows for one attachment target, keyed by the kind the shell dispatches on.
 * @param deps - seats the rows run through.
 * @param value - the attachment's Session and display name.
 * @returns the rows, in menu order.
 */
export declare function resolveAttachment(deps: MenuDeps, value: FileMenuValue): readonly ContextMenuAction[];
/** Target kinds this plugin contributes to. */
export declare const TARGETS: {
    readonly file: "file";
    readonly url: "url";
    readonly attachment: "dsh-file-link-menu/attachment";
};
/** Attachment rows also carry save/reveal, which the shell cannot address. */
export declare function attachmentFullActions(deps: MenuDeps, value: FileMenuValue, caps: CapsPayload | null): readonly ContextMenuAction[];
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
export declare function menuRequestOf(target: MenuTarget, sessionId: string): {
    readonly kind: string;
    readonly value: unknown;
};
//# sourceMappingURL=menu.d.ts.map
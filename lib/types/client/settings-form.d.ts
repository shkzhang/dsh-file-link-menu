/**
 * The one holder of the chip preferences for a page.
 *
 * It joins the two sides that never meet directly: the Settings page, which
 * edits the values, and the chip layers (`enhance.ts`, `inline.ts`), which
 * render by them and outlive every visit to that page. The holder follows the
 * Host's form for this plugin's entry, publishes what the form reports to
 * whoever subscribed, and turns an edit into one form write.
 */
import type { ConfigFormController } from './config-forms.ts';
import { type ChipPreferences, type PreferencePatch } from './preferences.ts';
/**
 * Namespace to address when the Host named none: the id this plugin's own
 * `cordis.patch.yml` inserts its entry under.
 */
export declare const SETTINGS_NAMESPACE = "file-link-menu";
/** What the Settings page and the chip layers see at one moment. */
export interface PreferenceView {
    /** The preferences in force. */
    readonly preferences: ChipPreferences;
    /**
     * Where an edit stands: `ready` once the Host served the value and takes a
     * write, `read-only` when it refuses one, `unavailable` when it serves no
     * such namespace, `loading` until it answered, `no-form` while there is no
     * form to ask.
     */
    readonly state: 'loading' | 'ready' | 'read-only' | 'unavailable' | 'no-form';
}
/** Why one edit did not land. */
export type PreferenceWriteFailure = 'no-form' | 'refused';
/**
 * One refused edit.
 *
 * An `Error` subclass rather than a result value, to match the shape the
 * official settings rows await (`setEnabled(next).catch(…)`).
 */
export declare class PreferenceWriteError extends Error {
    readonly code: PreferenceWriteFailure;
    constructor(code: PreferenceWriteFailure);
}
/**
 * Follow the settings form of one Host entry and publish the preferences it
 * reports.
 *
 * The object is its own store: `getSnapshot` and `subscribe` are what
 * `useSyncExternalStore` and the chip layers both read.
 */
export declare class ChipPreferenceForm {
    private view;
    private readonly listeners;
    private form;
    private unsubscribe;
    /**
     * @param form - the entry's form. Omitted while the entry id is still
     *   unknown (the Host reports it with its capabilities); `follow` names it
     *   later, and the defaults stay in force until then.
     */
    constructor(form?: ConfigFormController);
    /** The preferences in force; what a chip layer starts from. */
    get current(): ChipPreferences;
    /** The current view, for `useSyncExternalStore`. */
    readonly getSnapshot: () => PreferenceView;
    /** Run a callback after every change of the view, for `useSyncExternalStore`. */
    readonly subscribe: (listener: () => void) => () => void;
    /**
     * Follow one form, replacing whatever form was followed before.
     * @param form - the form of this plugin's Host entry.
     */
    follow(form: ConfigFormController): void;
    /**
     * Store one or more preferences, as one write the Host takes whole.
     * @param patch - the fields to change.
     * @throws {PreferenceWriteError} `no-form` while no form is followed,
     *   `refused` when the Host rejected the write.
     */
    set(patch: PreferencePatch): Promise<void>;
    /** Stop following the form; the last view stays what it was. */
    dispose(): void;
    /** Fold one form report into the view. */
    private accept;
    /** Make a view the current one and report it. */
    private publish;
}
//# sourceMappingURL=settings-form.d.ts.map
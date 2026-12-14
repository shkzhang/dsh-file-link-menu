/**
 * The one holder of the chip preferences for a page.
 *
 * It joins the two sides that never meet directly: the Settings page, which
 * edits the values, and the chip layers (`enhance.ts`, `inline.ts`), which
 * render by them and outlive every visit to that page. The holder follows the
 * Host's form for this plugin's entry, publishes what the form reports to
 * whoever subscribed, and turns an edit into one form write.
 */
import type { ConfigFormController, ConfigFormSnapshot } from './config-forms.ts'
import { DEFAULT_PREFERENCES, preferencesOf, samePreferences, type ChipPreferences, type PreferencePatch } from './preferences.ts'

/**
 * Namespace to address when the Host named none: the id this plugin's own
 * `cordis.patch.yml` inserts its entry under.
 */
export const SETTINGS_NAMESPACE = 'file-link-menu'

/** What the Settings page and the chip layers see at one moment. */
export interface PreferenceView {
  /** The preferences in force. */
  readonly preferences: ChipPreferences
  /**
   * Where an edit stands: `ready` once the Host served the value and takes a
   * write, `read-only` when it refuses one, `unavailable` when it serves no
   * such namespace, `loading` until it answered, `no-form` while there is no
   * form to ask.
   */
  readonly state: 'loading' | 'ready' | 'read-only' | 'unavailable' | 'no-form'
}

/** Why one edit did not land. */
export type PreferenceWriteFailure = 'no-form' | 'refused'

/**
 * One refused edit.
 *
 * An `Error` subclass rather than a result value, to match the shape the
 * official settings rows await (`setEnabled(next).catch(…)`).
 */
export class PreferenceWriteError extends Error {
  constructor(readonly code: PreferenceWriteFailure) {
    super(code)
    this.name = 'PreferenceWriteError'
  }
}

/**
 * Follow the settings form of one Host entry and publish the preferences it
 * reports.
 *
 * The object is its own store: `getSnapshot` and `subscribe` are what
 * `useSyncExternalStore` and the chip layers both read.
 */
export class ChipPreferenceForm {
  private view: PreferenceView = { preferences: DEFAULT_PREFERENCES, state: 'no-form' }
  private readonly listeners = new Set<() => void>()
  private form: ConfigFormController | undefined
  private unsubscribe: (() => void) | undefined

  /**
   * @param form - the entry's form. Omitted while the entry id is still
   *   unknown (the Host reports it with its capabilities); `follow` names it
   *   later, and the defaults stay in force until then.
   */
  constructor(form?: ConfigFormController) {
    if (form !== undefined) this.follow(form)
  }

  /** The preferences in force; what a chip layer starts from. */
  get current(): ChipPreferences {
    return this.view.preferences
  }

  /** The current view, for `useSyncExternalStore`. */
  readonly getSnapshot = (): PreferenceView => this.view

  /** Run a callback after every change of the view, for `useSyncExternalStore`. */
  readonly subscribe = (listener: () => void): () => void => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  /**
   * Follow one form, replacing whatever form was followed before.
   * @param form - the form of this plugin's Host entry.
   */
  follow(form: ConfigFormController): void {
    this.unsubscribe?.()
    this.form = form
    this.publish({ preferences: this.view.preferences, state: 'loading' })
    this.accept(form.getSnapshot())
    this.unsubscribe = form.subscribe(() => { this.accept(form.getSnapshot()) })
  }

  /**
   * Store one or more preferences, as one write the Host takes whole.
   * @param patch - the fields to change.
   * @throws {PreferenceWriteError} `no-form` while no form is followed,
   *   `refused` when the Host rejected the write.
   */
  async set(patch: PreferencePatch): Promise<void> {
    const form = this.form
    if (form === undefined) throw new PreferenceWriteError('no-form')
    const operations = [...Object.entries(patch)].map(([field, value]) => ({ op: 'set' as const, path: [field], value }))
    if (!(await form.mutate(operations))) throw new PreferenceWriteError('refused')
  }

  /** Stop following the form; the last view stays what it was. */
  dispose(): void {
    this.unsubscribe?.()
    this.unsubscribe = undefined
  }

  /** Fold one form report into the view. */
  private accept(snapshot: ConfigFormSnapshot): void {
    // A form that is not ready reports no value: the defaults, or the last
    // accepted value, stay in force rather than being replaced by nothing.
    const preferences = snapshot.status === 'ready' ? preferencesOf(snapshot.value) : this.view.preferences
    const state = snapshot.status === 'ready' ? (snapshot.writable ? 'ready' : 'read-only') : snapshot.status
    if (samePreferences(preferences, this.view.preferences) && state === this.view.state) return
    this.publish({ preferences, state })
  }

  /** Make a view the current one and report it. */
  private publish(view: PreferenceView): void {
    this.view = view
    for (const listener of [...this.listeners]) listener()
  }
}

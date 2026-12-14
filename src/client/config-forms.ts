/**
 * The shell's shared configuration-form service and Settings slot, as far as
 * this plugin uses them.
 *
 * Since dsh 0.1.7 `@deepseek-ai/dsh-client-ui-settings` publishes
 * `configForms`: one controller per Host entry — addressed by the entry id,
 * which is the namespace its settings value is stored under — carrying the
 * values the settings document resolves to and a write queue every editor of
 * that entry shares. The same package declares `settings.section`, the slot
 * its shell renders as the Settings navigation. Both are declared here instead
 * of imported for the reason `context-menu.ts` records: the package is
 * supplied by the running shell, never installed into this repository.
 */
import type {} from '@deepseek-ai/dsh-client-ui-slots'

/** One field write: set a value at a path, or remove the override at one. */
export interface ConfigFormOperation {
  readonly op: 'set' | 'unset'
  readonly path: readonly (string | number)[]
  readonly value?: unknown
}

/** What one form reports about its namespace at one moment. */
export interface ConfigFormSnapshot {
  /**
   * `loading` until the Host answered, `unavailable` when the Host serves no
   * such namespace, `ready` once it answered with one.
   */
  readonly status: 'loading' | 'unavailable' | 'ready'
  /** The accepted values, once the form is ready. */
  readonly value?: Readonly<Record<string, unknown>>
  /** What the composition's own defaults resolve to. */
  readonly base?: unknown
  /** What the user overrode. */
  readonly user?: unknown
  /** Revision of the settings document the values were read at. */
  readonly revision?: number
  /** Whether the Host accepts a write. */
  readonly writable: boolean
}

/** One Host entry's settings value, as the browser edits it. */
export interface ConfigFormController {
  /**
   * The form's current report.
   * @returns the snapshot; the same reference until something changed.
   */
  getSnapshot(): ConfigFormSnapshot
  /**
   * Run a callback after every change of the report.
   * @param listener - takes no arguments; read `getSnapshot` for the new state.
   * @returns the unsubscribing function.
   */
  subscribe(listener: () => void): () => void
  /**
   * Set one field.
   * @param field - the Config field's name.
   * @param value - the value to store.
   * @returns whether the Host accepted the write.
   */
  set(field: string, value: unknown): Promise<boolean>
  /**
   * Remove one field's override, restoring what the composition declares.
   * @param field - the Config field's name.
   * @returns whether the Host accepted the write.
   */
  unset(field: string): Promise<boolean>
  /**
   * Submit several field writes as one operation: the Host applies all of
   * them or none.
   * @param operations - the writes, in order.
   * @param expectedRevision - the revision the editor read before editing;
   *   a document that moved since makes the Host refuse rather than overwrite.
   * @returns whether the Host accepted the writes.
   */
  mutate(operations: readonly ConfigFormOperation[], expectedRevision?: number): Promise<boolean>
}

/** The service the shell publishes when `ui-settings` is mounted (`ctx.configForms`). */
export interface ConfigFormsService {
  /**
   * The form of one Host entry, created on first request and shared by every
   * editor of it.
   * @param namespace - the entry id the value is stored under.
   * @returns that entry's form.
   */
  get(namespace: string): ConfigFormController
  /**
   * Register something only while the Host serves one of the namespaces.
   *
   * `register` runs once any listed namespace is in the browser's shared
   * mirror of the settings document, and again whenever none of them is
   * served any more after the disposer it returned has run. A composition
   * that never composed the owner therefore shows no trace of what was
   * registered.
   * @param namespaces - the entry ids watched.
   * @param register - receives the set of namespaces the Host serves, and
   *   returns the disposer of what it registered.
   * @returns the disposer that withdraws the registration for good.
   */
  whileServed(namespaces: readonly string[], register: (served: ReadonlySet<string>) => () => void): () => void
}

/** The slot the Settings shell renders as one page of its navigation. */
export const SETTINGS_SECTION = 'settings.section'

/** The slot the Settings shell renders at the head of one navigation row. */
export const SETTINGS_SECTION_ICON = 'settings.section.icon'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface SlotMap {
    /**
     * One page of the Settings navigation. The shell (`ui-settings-general`)
     * owns the navigation and the chrome and renders the active entry in its
     * options column; the entry renders the page itself.
     */
    'settings.section': {
      kind: 'list';
      scope: 'root';
      /** What the shell hands the page it is showing. */
      owner: {
        /** Close the Settings panel. */
        close(): void;
      };
    };
    /**
     * The glyph at the head of one navigation row. The shell addresses an
     * entry by the id of the section the row is for, and draws a glyph of its
     * own for a row none is registered for.
     */
    'settings.section.icon': {
      kind: 'list';
      scope: 'root';
      /** What the shell hands the glyph it is showing. */
      owner: {
        /** The side of the box the glyph is drawn to. */
        size: number;
        /** Whether the row is the section the panel is showing. */
        active: boolean;
      };
    };
  }
}

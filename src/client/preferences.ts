/**
 * What the chip layers are told to do differently.
 *
 * The values are this plugin's `Config` (`src/settings.ts`) as the settings
 * form reports them. Both chip layers keep their own DOM observers for the
 * life of the plugin, so a change made on the settings page reaches them
 * through the form holder (`settings-form.ts`) rather than a remount.
 */
import type { IconStyle } from '../shared.ts'

/** The display choices the settings page edits. */
export interface ChipPreferences {
  /** Artwork of a chip's file glyph. */
  readonly iconStyle: IconStyle
  /** Show the file's name on a chip; false keeps the full path visible. */
  readonly shortNames: boolean
  /** Chip the paths inside a tool call's parameter and output body too. */
  readonly toolBodies: boolean
}

/** What a page shows before the settings form has answered, and when it cannot. */
export const DEFAULT_PREFERENCES: ChipPreferences = {
  iconStyle: 'dsh',
  shortNames: true,
  toolBodies: false,
}

/** The fields one edit changes. */
export type PreferencePatch = Partial<ChipPreferences>

/** The icon styles a form value may name. */
const ICON_STYLES: readonly string[] = ['dsh', 'mono', 'none']

/**
 * Read one icon style out of a form value.
 * @param value - the `iconStyle` field as the form reported it.
 * @returns the named style, or the default when the value names none.
 */
export function iconStyleOf(value: unknown): IconStyle {
  return typeof value === 'string' && ICON_STYLES.includes(value) ? value as IconStyle : DEFAULT_PREFERENCES.iconStyle
}

/**
 * Read preferences out of one settings-form value.
 *
 * The value crossed the wire from the Host, so every field is checked and a
 * missing or malformed one falls back to its default rather than reaching a
 * chip layer as `undefined`.
 * @param value - the form's current value, or anything a broken form answered.
 * @returns the preferences it names.
 */
export function preferencesOf(value: unknown): ChipPreferences {
  const record = typeof value === 'object' && value !== null ? value as Record<string, unknown> : {}
  return {
    iconStyle: iconStyleOf(record.iconStyle),
    shortNames: typeof record.shortNames === 'boolean' ? record.shortNames : DEFAULT_PREFERENCES.shortNames,
    toolBodies: typeof record.toolBodies === 'boolean' ? record.toolBodies : DEFAULT_PREFERENCES.toolBodies,
  }
}

/**
 * Whether two preference sets ask for the same rendering.
 * @param left - one set.
 * @param right - the other.
 * @returns true when no chip would change between them.
 */
export function samePreferences(left: ChipPreferences, right: ChipPreferences): boolean {
  return left.iconStyle === right.iconStyle && left.shortNames === right.shortNames && left.toolBodies === right.toolBodies
}

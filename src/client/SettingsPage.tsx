/**
 * This plugin's page on the Settings panel.
 *
 * The shell's Settings shell owns the panel, the navigation, and the chrome;
 * a `settings.section` entry owns one page inside its options column. This is
 * that entry: three rows in the shell's own row idiom (a title, a description,
 * and the control on the right), and a line that shows the choices applied to
 * sample chips, since what they change is how a chip looks.
 *
 * Every control writes through the shared preference form (`settings-form.ts`),
 * which the chip layers already follow; a change is on the conversation the
 * moment the Host accepts it, with nothing to save and no remount.
 */
import { useState, useSyncExternalStore, type ComponentType } from 'react'
import { SegmentedControl, Switch, type SegmentedControlProps } from '@deepseek-ai/dsh-client-ui-primitives'
import type { InjectFace, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { displayNameOf } from './chips.ts'
import type {} from './config-forms.ts'
import { linkIconOf, type IconSource } from './icons.ts'
import { NS } from './locales.ts'
import { iconStyleOf, type ChipPreferences, type PreferencePatch } from './preferences.ts'
import type { ChipPreferenceForm } from './settings-form.ts'
import css from './settings.module.css'

/** Business face the page is injected with. */
export interface FileLinkMenuSettingsInjected {
  /** The preference form the controls write through. */
  readonly form: ChipPreferenceForm
  /** The glyph source for the sample chips, the same artwork the conversation draws. */
  readonly icons: IconSource
}

/** Composed props of the settings page. */
export type FileLinkMenuSettingsPageProps = PropsLocale<typeof NS> & InjectFace<FileLinkMenuSettingsInjected>

/** Id prefix of the icon-style control; the control derives its tab ids from it. */
const ICON_STYLE_CONTROL = 'dsh-file-link-menu-icon-style'

/**
 * The sample chips, one per kind of thing a path names. A directory is named
 * without its trailing separator: the chip appends one, to the name or to the
 * whole path alike.
 */
const SAMPLES: readonly { readonly path: string; readonly directory: boolean }[] = [
  { path: 'src/client/SideChatView.tsx', directory: false },
  { path: 'docs/指南.md', directory: false },
  { path: 'plugins/dsh-file-link-menu', directory: true },
]

/** A shell that predates `SegmentedControl` gets this row of buttons instead. */
function ChoiceRow<T extends string>({ id, value, options, onChange, label, disabled, className }: SegmentedControlProps<T>) {
  return (
    <div className={className ?? css.choice} role="group" aria-label={label}>
      {options.map(option => (
        <button
          key={option.value}
          type="button"
          id={`${id}-${option.value}`}
          className={css.choiceButton}
          aria-pressed={option.value === value}
          disabled={disabled === true || option.disabled === true}
          title={option.title}
          onClick={() => { onChange(option.value) }}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

/** The control to draw a fixed choice with: the shell's when it ships one. */
const FixedChoice: ComponentType<SegmentedControlProps<string>> =
  typeof SegmentedControl === 'function' ? SegmentedControl : ChoiceRow

/**
 * The glyph at the head of this plugin's row in the Settings navigation: the
 * shell's outline link, drawn in the row's own color.
 * @param props - the box the shell sizes the glyph to.
 * @returns the icon.
 */
export function FileLinkMenuNavIcon({ size }: { readonly size: number; readonly active: boolean }) {
  const Icon = linkIconOf()
  return Icon === undefined ? null : <Icon size={size} />
}

/**
 * One sample chip, drawn the way the conversation draws a path chip.
 * @param props - the sample path, the preferences to show, and the glyph source.
 * @returns the chip: its glyph when the style has one, then its name or path.
 */
function SampleChip({ path, directory, preferences, icons }: {
  readonly path: string
  readonly directory: boolean
  readonly preferences: ChipPreferences
  readonly icons: IconSource
}) {
  const glyph = icons.nodeFor(path, preferences.iconStyle, directory)
  return (
    <span className={css.chip} data-flm-settings-chip={preferences.iconStyle}>
      {/* Drawn as a node rather than stamped as markup: a glyph is rendered
          through a React root, and this page already is one. */}
      {glyph === undefined ? undefined : <span className={css.chipGlyph}>{glyph}</span>}
      {preferences.shortNames ? displayNameOf(path) : path}
      {directory ? '/' : undefined}
    </span>
  )
}

/**
 * Render the plugin's Settings page.
 * @param props - the preference form, the glyph source, and the locale seat.
 * @returns the rows and the sample line.
 */
export function FileLinkMenuSettingsPage({ form, icons, t }: FileLinkMenuSettingsPageProps) {
  const { preferences, state } = useSyncExternalStore(form.subscribe, form.getSnapshot, form.getSnapshot)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  /** Send one edit, and hold the controls until the Host has answered. */
  const write = (patch: PreferencePatch): void => {
    setFailed(false)
    setBusy(true)
    void form.set(patch).catch(() => { setFailed(true) }).finally(() => { setBusy(false) })
  }

  // The controls wait for the form and stay locked while a write is in flight
  // or the Host refuses writes; the official developer-tools row does the same.
  const locked = busy || state !== 'ready'

  return (
    <div className={css.page} data-flm-settings-page="">
      <div className={css.row}>
        <div className={css.rowText}>
          <span className={css.title}>{t('settings.iconStyle.title')}</span>
          <span className={css.desc}>{t('settings.iconStyle.desc')}</span>
        </div>
        <FixedChoice
          id={ICON_STYLE_CONTROL}
          value={preferences.iconStyle}
          label={t('settings.iconStyle.title')}
          disabled={locked}
          onChange={next => { write({ iconStyle: iconStyleOf(next) }) }}
          options={[
            { value: 'dsh', label: t('settings.iconStyle.dsh') },
            { value: 'mono', label: t('settings.iconStyle.mono') },
            { value: 'none', label: t('settings.iconStyle.none') },
          ]}
        />
      </div>
      <div className={css.row}>
        <div className={css.rowText}>
          <span className={css.title}>{t('settings.shortNames.title')}</span>
          <span className={css.desc}>{t('settings.shortNames.desc')}</span>
        </div>
        <Switch
          checked={preferences.shortNames}
          disabled={locked}
          label={t('settings.shortNames.title')}
          onChange={next => { write({ shortNames: next }) }}
        />
      </div>
      <div className={css.row}>
        <div className={css.rowText}>
          <span className={css.title}>{t('settings.toolBodies.title')}</span>
          <span className={css.desc}>{t('settings.toolBodies.desc')}</span>
        </div>
        <Switch
          checked={preferences.toolBodies}
          disabled={locked}
          label={t('settings.toolBodies.title')}
          onChange={next => { write({ toolBodies: next }) }}
        />
      </div>
      {/* A refusal is reported once under the rows, where it explains every
          locked control at once rather than one of them. */}
      {failed ? <div className={css.alert} role="alert">{t('settings.failed')}</div> : undefined}
      {state === 'read-only' || state === 'no-form' ? <div className={css.note}>{t('settings.readOnly')}</div> : undefined}
      <div className={css.preview}>
        <span className={css.title}>{t('settings.preview.title')}</span>
        <div className={css.previewLine}>
          {SAMPLES.map(sample => (
            <SampleChip
              key={sample.path}
              path={sample.path}
              directory={sample.directory}
              preferences={preferences}
              icons={icons}
            />
          ))}
        </div>
      </div>
    </div>
  )
}


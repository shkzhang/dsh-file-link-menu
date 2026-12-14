// @vitest-environment node
/**
 * The chip preferences: how a form value becomes them, and the holder that
 * joins the Settings page to the chip layers.
 *
 * The form is always a stand-in — the shell's `configForms` service is
 * covered by its own package; here it answers what a case stages so the cases
 * stay about this plugin's own contract with it.
 */
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_PREFERENCES, iconStyleOf, preferencesOf, samePreferences } from '../src/client/preferences.ts'
import { ChipPreferenceForm, PreferenceWriteError, type PreferenceView } from '../src/client/settings-form.ts'
import type { ConfigFormController, ConfigFormSnapshot } from '../src/client/config-forms.ts'

describe('preferencesOf', () => {
  it('reads the three fields a form value carries', () => {
    expect(preferencesOf({ iconStyle: 'mono', shortNames: false, toolBodies: true })).toEqual({
      iconStyle: 'mono', shortNames: false, toolBodies: true,
    })
  })

  it('falls back to each default for a field that is missing or malformed', () => {
    expect(preferencesOf({})).toEqual(DEFAULT_PREFERENCES)
    expect(preferencesOf({ iconStyle: 'neon', shortNames: 'yes', toolBodies: 1 })).toEqual(DEFAULT_PREFERENCES)
    expect(preferencesOf({ iconStyle: 'none' })).toEqual({ ...DEFAULT_PREFERENCES, iconStyle: 'none' })
  })

  it('answers the defaults for anything that is not a value object', () => {
    for (const value of [undefined, null, 'dsh', 7, [], true]) {
      expect(preferencesOf(value)).toEqual(DEFAULT_PREFERENCES)
    }
  })
})

describe('iconStyleOf', () => {
  it('accepts the three styles and nothing else', () => {
    expect(iconStyleOf('dsh')).toBe('dsh')
    expect(iconStyleOf('mono')).toBe('mono')
    expect(iconStyleOf('none')).toBe('none')
    expect(iconStyleOf('DSH')).toBe('dsh')
    expect(iconStyleOf(undefined)).toBe('dsh')
  })
})

describe('samePreferences', () => {
  it('is false when any one field differs', () => {
    expect(samePreferences(DEFAULT_PREFERENCES, { ...DEFAULT_PREFERENCES })).toBe(true)
    for (const patch of [{ iconStyle: 'none' }, { shortNames: false }, { toolBodies: true }] as const) {
      expect(samePreferences(DEFAULT_PREFERENCES, { ...DEFAULT_PREFERENCES, ...patch })).toBe(false)
    }
  })
})

/** One stand-in form: a snapshot a case can move, and the writes it received. */
function formStub(initial: Partial<ConfigFormSnapshot> = {}): {
  form: ConfigFormController
  writes: { operations: unknown; revision: number | undefined }[]
  /** Move the snapshot and report it to the holder. */
  report(snapshot: Partial<ConfigFormSnapshot>): void
  /** Make every later write answer as refused, the way the Host rejects one. */
  refuse(): void
} {
  const state: ConfigFormSnapshot = { status: 'ready', value: {}, writable: true, ...initial }
  const listeners = new Set<() => void>()
  const writes: { operations: unknown; revision: number | undefined }[] = []
  let accepted = true
  const stub = {
    writes,
    form: {
      getSnapshot: () => state,
      subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
      set: (field: string, value: unknown) => stub.form.mutate([{ op: 'set', path: [field], value }]),
      unset: (field: string) => stub.form.mutate([{ op: 'unset', path: [field] }]),
      // `mutate` answers through `stub`, which exists by the time a case calls it.
      mutate: vi.fn(async (operations: unknown, revision?: number) => { writes.push({ operations, revision }); return accepted }),
    } as unknown as ConfigFormController,
    report(snapshot: Partial<ConfigFormSnapshot>) {
      Object.assign(state, snapshot)
      for (const listener of [...listeners]) listener()
    },
    refuse() { accepted = false },
  }
  return stub
}

describe('ChipPreferenceForm', () => {
  it('holds the defaults and names no form until one is followed', () => {
    const holder = new ChipPreferenceForm()
    expect(holder.getSnapshot()).toEqual({ preferences: DEFAULT_PREFERENCES, state: 'no-form' })
    expect(holder.current).toEqual(DEFAULT_PREFERENCES)
  })

  it('refuses an edit while no form is followed, saying why', async () => {
    const holder = new ChipPreferenceForm()
    await expect(holder.set({ shortNames: false })).rejects.toMatchObject({ name: 'PreferenceWriteError', code: 'no-form' })
  })

  it('publishes what the form reports, as preferences', () => {
    const { form } = formStub({ value: { iconStyle: 'mono', shortNames: false, toolBodies: false } })
    const holder = new ChipPreferenceForm(form)
    expect(holder.getSnapshot()).toEqual({
      preferences: { iconStyle: 'mono', shortNames: false, toolBodies: false },
      state: 'ready',
    })
  })

  it('keeps the defaults while the form is still loading, and follows it once it answers', () => {
    const { form, report } = formStub({ status: 'loading', value: undefined, writable: false })
    const holder = new ChipPreferenceForm(form)
    const seen: PreferenceView[] = []
    const stop = holder.subscribe(() => { seen.push(holder.getSnapshot()) })
    expect(holder.getSnapshot()).toEqual({ preferences: DEFAULT_PREFERENCES, state: 'loading' })

    report({ status: 'ready', writable: true, value: { iconStyle: 'none', shortNames: true, toolBodies: true } })
    expect(holder.current).toEqual({ iconStyle: 'none', shortNames: true, toolBodies: true })
    expect(holder.getSnapshot().state).toBe('ready')

    // A report that changes nothing is not announced.
    seen.length = 0
    report({ revision: 2 })
    expect(seen).toEqual([])
    stop()
  })

  it('reports a form that serves no value, or refuses writes, as not editable', () => {
    const unavailable = formStub({ status: 'unavailable', value: undefined })
    expect(new ChipPreferenceForm(unavailable.form).getSnapshot().state).toBe('unavailable')
    const readOnly = formStub({ writable: false })
    expect(new ChipPreferenceForm(readOnly.form).getSnapshot().state).toBe('read-only')
  })

  it('writes one edit as one form operation the Host takes whole', async () => {
    const { form, writes } = formStub()
    await new ChipPreferenceForm(form).set({ iconStyle: 'mono', toolBodies: true })
    expect(writes).toEqual([{ operations: [{ op: 'set', path: ['iconStyle'], value: 'mono' }, { op: 'set', path: ['toolBodies'], value: true }], revision: undefined }])
  })

  it('says the write was refused when the Host rejected it, and keeps the last accepted value', async () => {
    const { form, writes, refuse } = formStub({ value: { iconStyle: 'dsh', shortNames: true, toolBodies: false } })
    refuse()
    const holder = new ChipPreferenceForm(form)
    await expect(holder.set({ shortNames: false })).rejects.toMatchObject({ code: 'refused' })
    // The value is what the form last reported, not what the edit asked for.
    expect(holder.current.shortNames).toBe(true)
    expect(writes).toHaveLength(1)
  })

  it('follows a form named after construction, replacing the one before', () => {
    const first = formStub({ value: { iconStyle: 'mono', shortNames: true, toolBodies: false } })
    const second = formStub({ value: { iconStyle: 'none', shortNames: false, toolBodies: true } })
    const holder = new ChipPreferenceForm(first.form)
    holder.follow(second.form)
    expect(holder.current).toEqual({ iconStyle: 'none', shortNames: false, toolBodies: true })
    // The first form's reports no longer reach the holder.
    first.report({ value: { iconStyle: 'dsh', shortNames: true, toolBodies: false } })
    expect(holder.current.iconStyle).toBe('none')
  })

  it('stops following on dispose, keeping the last view', () => {
    const { form, report } = formStub()
    const holder = new ChipPreferenceForm(form)
    holder.dispose()
    const seen: PreferenceView[] = []
    holder.subscribe(() => { seen.push(holder.getSnapshot()) })
    report({ value: { iconStyle: 'none', shortNames: true, toolBodies: false } })
    expect(seen).toEqual([])
  })

  it('hands the same snapshot object back until something changed', () => {
    const { form, report } = formStub()
    const holder = new ChipPreferenceForm(form)
    const before = holder.getSnapshot()
    report({ revision: 9 })
    expect(holder.getSnapshot()).toBe(before)
    report({ writable: false })
    expect(holder.getSnapshot()).not.toBe(before)
  })
})

describe('PreferenceWriteError', () => {
  it('is an Error a caller can match on', () => {
    const error = new PreferenceWriteError('refused')
    expect(error).toBeInstanceOf(Error)
    expect(error.name).toBe('PreferenceWriteError')
    expect(error.message).toBe('refused')
    expect(error.code).toBe('refused')
  })
})

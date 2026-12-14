// @vitest-environment node
/**
 * The reader of Session workspace roots.
 *
 * Every path a page chips asks this reader which root it resolves against, and
 * a tool body full of paths asks dozens of times within a frame. What the
 * reader must not do is have the session service replay a Session log for each
 * of those questions, nor put one to it twice at once.
 */
import { describe, expect, it, vi } from 'vitest'
import { workspaceReader, type SessionObservationView, type SessionQueryView } from '../src/workspace.ts'

/** One observation lease that records whether it was released. */
function lease(cwd?: string): { observation: SessionObservationView; released: () => boolean } {
  let released = false
  return {
    observation: { header: cwd === undefined ? {} : { cwd }, [Symbol.dispose]: () => { released = true } },
    released: () => released,
  }
}

/** A session service whose observation answers only when a case says so. */
function heldService(cwd: string): { query: SessionQueryView; observeSession: ReturnType<typeof vi.fn>; answer(): void } {
  const finish: (() => void)[] = []
  const observeSession = vi.fn(() => new Promise<SessionObservationView>(resolve => {
    finish.push(() => { resolve(lease(cwd).observation) })
  }))
  return { query: { observeSession }, observeSession, answer: () => { finish.shift()?.() } }
}

describe('workspace reader', () => {
  it('reads the root off the observation and releases the lease', async () => {
    const { observation, released } = lease('/w/one')
    const readSession = vi.fn()
    const observeSession = vi.fn(async () => observation)
    const read = workspaceReader({ observeSession, readSession }, () => {})
    expect(await read('s1')).toBe('/w/one')
    expect(released()).toBe(true)
    // The header alone: no projection is computed and no log is replayed.
    expect(observeSession).toHaveBeenCalledWith('s1', { projectionMode: 'none' })
    expect(readSession).not.toHaveBeenCalled()
  })

  it('answers one read to every question about a Session at once', async () => {
    const service = heldService('/w/shared')
    const read = workspaceReader(service.query, () => {})
    const answers = [read('s1'), read('s1'), read('s1')]
    await Promise.resolve()
    expect(service.observeSession).toHaveBeenCalledTimes(1)
    service.answer()
    expect(await Promise.all(answers)).toEqual(['/w/shared', '/w/shared', '/w/shared'])
    // A Session is asked again once that read is over: the header is read as
    // it stands then, not as it stood at some earlier question.
    const later = read('s1')
    await Promise.resolve()
    expect(service.observeSession).toHaveBeenCalledTimes(2)
    service.answer()
    expect(await later).toBe('/w/shared')
  })

  it('reads through readSession on a session service that predates observeSession', async () => {
    const read = workspaceReader({ readSession: async () => ({ session: { cwd: '/w/older' } }) }, () => {})
    expect(await read('s1')).toBe('/w/older')
  })

  it('names no root for a Session whose header names none', async () => {
    const warn = vi.fn()
    const absent = workspaceReader(undefined, warn)
    const emptyHeader = workspaceReader({ observeSession: async () => lease(undefined).observation }, warn)
    const blankHeader = workspaceReader({ observeSession: async () => lease('').observation }, warn)
    expect(await absent('s1')).toBeUndefined()
    expect(await emptyHeader('s1')).toBeUndefined()
    expect(await blankHeader('s1')).toBeUndefined()
    expect(warn).not.toHaveBeenCalled()
  })

  it('warns once for one failed read, however many questions shared it, and asks again after', async () => {
    let offline = true
    const warn = vi.fn()
    const read = workspaceReader({
      observeSession: async () => {
        if (offline) throw new Error('session store offline')
        return lease('/w/back').observation
      },
    }, warn)
    expect(await Promise.all([read('s1'), read('s1'), read('s1')])).toEqual([undefined, undefined, undefined])
    expect(warn).toHaveBeenCalledTimes(1)
    offline = false
    expect(await read('s1')).toBe('/w/back')
  })

  it('warns once for a readSession that fails on a session service with no observeSession', async () => {
    const warn = vi.fn()
    const read = workspaceReader({ readSession: async () => { throw new Error('session store offline') } }, warn)
    expect(await Promise.all([read('s1'), read('s1')])).toEqual([undefined, undefined])
    expect(warn).toHaveBeenCalledTimes(1)
  })
})

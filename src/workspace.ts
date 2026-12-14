/**
 * Reader of Session workspace roots.
 *
 * Every route that acts on a path asks which root it may resolve against, and
 * a page of path chips asks for each of its tokens at once: a tool body with
 * forty paths is forty questions within a frame. The answer is one field of the
 * Session header, so it is read through `observeSession`, which hands back a
 * live Session's header at once and a cold Session's from the cache the session
 * service keeps per persistence revision. (`readSession` replays the whole
 * Session log to answer the same question, which for a long Session held the
 * Host's single thread for most of a second per question; it stays the seat for
 * a session service that predates the other.) The first read of a cold Session
 * still loads its log and concurrent first reads would each load it, so the
 * questions about one Session share one read.
 *
 * A lookup that fails answers undefined, once per failure: the caller falls
 * back to the deployment's sandbox root, as it does for a Session whose header
 * names no directory.
 */

/** One observation lease, as far as its header is read. */
export interface SessionObservationView {
  readonly header: { readonly cwd?: string }
  /** Releases the lease; a cold Session's preparation is pinned until then. */
  readonly [Symbol.dispose]: () => void
}

/** The session query service, as far as a workspace root needs it. */
export interface SessionQueryView {
  /**
   * Observe one exact Session without listing the corpus or replaying its
   * log; a consumer that reads nothing but the header never copies the log.
   */
  observeSession?(sessionId: string, options: { readonly projectionMode: 'none' }): Promise<SessionObservationView>
  /** Read and replay-validate one complete Session log. */
  readSession?(sessionId: string): Promise<{ readonly session?: { readonly cwd?: string } | undefined }>
}

/**
 * Read one Session's workspace root.
 * @param sessionId - the Session the browser reported.
 * @returns the absolute workspace root, or undefined when it cannot be read.
 */
export type WorkspaceReader = (sessionId: string) => Promise<string | undefined>

/**
 * The directory a header names, when it names one.
 * @param header - a Session header, or none.
 * @returns the directory, or undefined when the header is absent or empty.
 */
function cwdOf(header: { readonly cwd?: string } | undefined): string | undefined {
  const cwd = header?.cwd
  return typeof cwd === 'string' && cwd.length > 0 ? cwd : undefined
}

/**
 * Build the reader of Session workspace roots.
 * @param query - the composition's session query service, or undefined when
 *   none is composed.
 * @param warn - receives a lookup that failed, once per failed read.
 * @returns the reader.
 */
export function workspaceReader(
  query: SessionQueryView | undefined,
  warn: (message: string, error: unknown) => void,
): WorkspaceReader {
  /** The read in flight for each Session. */
  const asking = new Map<string, Promise<string | undefined>>()

  const read = async (sessionId: string): Promise<string | undefined> => {
    try {
      if (query?.observeSession !== undefined) {
        const observation = await query.observeSession(sessionId, { projectionMode: 'none' })
        // The header is the caller's own copy; the lease is released whatever
        // the read of it comes to.
        try {
          return cwdOf(observation.header)
        } finally {
          observation[Symbol.dispose]()
        }
      }
      return query?.readSession === undefined ? undefined : cwdOf((await query.readSession(sessionId))?.session)
    } catch (error: unknown) {
      warn('dsh-file-link-menu: session lookup failed', error)
      return undefined
    }
  }

  return (sessionId) => {
    const pending = asking.get(sessionId)
    if (pending !== undefined) return pending
    const answer = read(sessionId).finally(() => { asking.delete(sessionId) })
    asking.set(sessionId, answer)
    return answer
  }
}

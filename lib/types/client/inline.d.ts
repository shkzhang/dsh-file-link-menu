/**
 * The inline chip layer: a path a message body names in plain prose becomes a
 * file or directory chip, once the Host confirms the path exists here.
 *
 * The markdown renderer chips a path only when a mention resolved it, so the
 * paths an answer writes as ordinary text — a deliverable list, a directory
 * the model tells the user about — render as plain text while the same path
 * chipped elsewhere acts like a file. This layer closes that gap from the DOM,
 * on the same terms the chip display layer (`enhance.ts`) already works:
 *
 * - Nothing the shell owns is removed or moved. A confirmed token is isolated
 *   with `splitText`, whose first part stays the node React tracks, and only
 *   the split-off middle node — one this layer created — is wrapped.
 * - Every chip carries the full path on `data-flm-full-path` and `title`, so
 *   the right-click menu acts on it and the display layer re-dresses it with
 *   the file-type glyph and the short name exactly as it does a mention chip
 *   (`chips.ts` recognizes `button[data-flm-inline]` as one of its shapes).
 * - Existence is the Host's word, not a guess: a token only becomes a chip
 *   after the stat route resolved it into an admitted root, so prose that
 *   merely looks like a path keeps the plain rendering.
 * - Every pass converges: a token already inside one of this layer's chips is
 *   skipped, and a token the Host refused is remembered and never asked for
 *   again. React rebuilding a message restores the raw text, and the observer
 *   simply runs again.
 * - A tool call's body is not prose. The command a terminal card echoes and
 *   the lines it printed are parameters and output, so they stay as the shell
 *   renders them unless the `toolBodies` setting asks for chips there too.
 * - The Session is read per text node, off the conversation root it sits in:
 *   the shell mounts more than one conversation at a time, and a relative token
 *   resolves against the workspace of the one the reader is looking at.
 */
import type { ChipPreferences } from './preferences.ts';
/** Attribute marking a chip this layer wrapped. */
export declare const INLINE_ATTR = "data-flm-inline";
/** What one confirmed path names, for the click behavior and the sheet. */
export declare const INLINE_KIND_ATTR = "data-flm-kind";
/**
 * Attribute carrying the token as the message wrote it.
 *
 * A chip the settings stop admitting is unwrapped back into that token, so the
 * sentence reads as the shell rendered it.
 */
export declare const INLINE_TOKEN_ATTR = "data-flm-token";
/**
 * Every path candidate one text node holds, with its character offsets.
 *
 * Offsets index the text node as it was read, so the caller can re-check a
 * node that changed while the Host was asked.
 * @param text - one text node's value.
 * @returns the admissible candidates, in order, offsets included.
 */
export declare function extractPathCandidates(text: string): readonly {
    readonly token: string;
    readonly start: number;
    readonly end: number;
}[];
/** What one confirmed path names, as the Host resolved it. */
export interface ResolvedPath {
    readonly path: string;
    readonly isDirectory: boolean;
}
/** What one chip layer attachment needs from its host. */
export interface InlineChipOptions {
    /**
     * Resolve one token to the path it names. A refusal answers null and is
     * final: the token is remembered and never asked about again.
     * @param token - the candidate as the message wrote it.
     * @param sessionId - the Session whose workspace a relative token resolves
     *   against, or undefined when the node sits in no conversation.
     */
    readonly stat: (token: string, sessionId: string | undefined) => Promise<ResolvedPath | null>;
    /**
     * Act on one chip click: open a file, reveal a directory.
     * @param path - the absolute path the Host resolved.
     * @param isDirectory - whether it names a directory.
     * @param sessionId - the Session the chip sits in, as `stat` received it.
     */
    readonly open: (path: string, isDirectory: boolean, sessionId: string | undefined) => void;
    /**
     * Name a Session for text that sits in no conversation root: chrome outside
     * every conversation, or a shell that mounts no such root. Absent, such text
     * belongs to no Session, and `stat` is asked with undefined.
     * @param node - a text node a pass is looking at.
     * @returns the Session id, or undefined when the composition names none.
     */
    readonly session?: (node: Node) => string | undefined;
}
/** Handle returned by {@link attachInlinePathChips}. */
export interface InlineChipLayer {
    /** Process everything currently on the page, once. */
    scan(): void;
    /**
     * Apply a change of settings: chips the settings stop admitting are unwapped.
     * @param next - the rendering the settings ask for now.
     */
    configure(next: ChipPreferences): void;
    /** Stop watching; chips already wrapped keep their rendering. */
    dispose(): void;
}
/**
 * Watch the document and chip every confirmed path in message prose.
 *
 * The stat round trip is asynchronous, so a pass collects the candidates
 * first, asks about the ones it does not know — at most {@link ASKING_LIMIT} at
 * once, so a tool body full of paths does not hold the Host's only thread and
 * the browser's connections to it — and wraps each answer against a re-read of
 * its text node: a node React rewrote in the meantime keeps its plain
 * rendering, and the next mutation brings it back through here.
 * @param options - stat resolver, click action, and the Session lookup.
 * @returns the scan/configure/dispose handle.
 */
export declare function attachInlinePathChips(options: InlineChipOptions): InlineChipLayer;
//# sourceMappingURL=inline.d.ts.map
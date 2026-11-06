/** Attribute marking a chip this layer wrapped. */
export declare const INLINE_ATTR = "data-flm-inline";
/** What one confirmed path names, for the click behavior and the sheet. */
export declare const INLINE_KIND_ATTR = "data-flm-kind";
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
/** What one chip layer attachment needs from its host. */
export interface InlineChipOptions {
    /**
     * Resolve one token to the path it names. A refusal answers null and is
     * final: the token is remembered and never asked about again.
     */
    readonly stat: (token: string) => Promise<{
        readonly path: string;
        readonly isDirectory: boolean;
    } | null>;
    /** Act on one chip click: open a file, reveal a directory. */
    readonly open: (path: string, isDirectory: boolean) => void;
}
/** Handle returned by {@link attachInlinePathChips}. */
export interface InlineChipLayer {
    /** Process everything currently on the page, once. */
    scan(): void;
    /** Stop watching; chips already wrapped keep their rendering. */
    dispose(): void;
}
/**
 * Watch the document and chip every confirmed path in message prose.
 *
 * The stat round trip is asynchronous, so a pass collects the candidates
 * first, asks about the ones it does not know, and wraps each answer against a
 * re-read of its text node — a node React rewrote in the meantime keeps its
 * plain rendering, and the next mutation brings it back through here.
 * @param options - stat resolver and click action.
 * @returns the scan/dispose handle.
 */
export declare function attachInlinePathChips(options: InlineChipOptions): InlineChipLayer;
//# sourceMappingURL=inline.d.ts.map
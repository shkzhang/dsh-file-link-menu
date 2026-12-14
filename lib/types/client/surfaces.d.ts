/**
 * The DOM anchors this plugin claims.
 *
 * The slot map has no file/link menu hole, so the browser half watches
 * `contextmenu` in the capture phase for the menu and `click` in the same
 * phase for the attachment preview, and recognizes a target from published
 * anchors:
 *
 * - external link: `<a href="http…">` (the shell marks external links with
 *   `target="_blank"`; same-page anchors carry no such href);
 * - delivered file card: `[data-presented-files-row]` with the absolute path
 *   on the chip's `title`;
 * - produced file chip: `[data-produced-files-row]`, same `title` convention;
 * - inline path mention: a `button[title]` carrying a path-shaped title and an
 *   accessible label, which is what the markdown renderer builds for a
 *   resolved mention;
 * - rendered `@` reference: a `button[data-ref-chip="file"]` whose `title` is
 *   the whole reference token (`@path`, or `@"path with spaces"`), which is
 *   what a sent message builds for a reference the user wrote. A token that is
 *   a paste name (`paster-…`, the name `dsh-auto-paste` writes) names an
 *   attachment rather than a path, so the Host resolves it against the
 *   attachment store and a click previews it like a card;
 * - tool call argument: the path button inside a `[data-tool]` card, which
 *   prints the path as its own text and carries no `title` (read, write, and
 *   image reads all render it that way). A single file is the official
 *   `.fileLink` button or the `.dsh-claude-file-link` button `dsh-style-plus`
 *   substitutes for it; one file of a multi-file patch is the official
 *   `.fileTargetLink` button;
 * - the conversation a node sits in: `[data-conversation-session]`, the root
 *   the shell wraps every mounted conversation in, carrying its Session id. It
 *   is how a gesture on the page names the Session to act in, instead of the
 *   one that was on screen when a contribution mounted;
 * - a tool call's body (its parameters and output): the elements a card
 *   mounts it in — a body wrapper, a terminal block, a styled file row's body
 *   — and, for a card that owns an expanding row, what sits under its root
 *   outside that row (see `inToolBody`);
 * - attached file: the card the shell draws for one attachment, in the
 *   transcript (`[data-message-attachments]`) and on the composer rail (the
 *   `role="group"` rail whose items hold the card), both carrying the
 *   attachment's display name on `title`. dsh's attachment store is
 *   content-addressed, so the name is not a path: the Host resolves it, and
 *   the browser keeps the name only.
 *
 * Losing an anchor costs the affected surface only: `detectTarget` returns
 * undefined and the shell's own menu opens as usual.
 */
/** Which surface a file target came from. */
export type FileSource = 'presented' | 'produced' | 'mention' | 'tool' | 'attachment';
/** What the menu acts on. */
export type MenuTarget = {
    readonly kind: 'link';
    readonly url: string;
} | {
    readonly kind: 'file';
    readonly path: string;
    readonly source: FileSource;
    /** Line a position suffix named (`path:12`); vscode-family openers use it. */
    readonly line?: number;
} | {
    readonly kind: 'attachment';
    readonly name: string;
    readonly source: 'attachment';
};
/**
 * Attribute the display layer stamps on a chip it shortened, carrying the full
 * path that chip still stands for.
 *
 * It lives here because this module owns the anchor vocabulary, and because it
 * is what keeps the two layers honest about each other: a shortened chip's
 * visible text is a file name, so every path read must come from the stamp
 * instead. `enhance.ts` writes it, `chips.ts` and this module read it.
 */
export declare const FULL_PATH_ATTR = "data-flm-full-path";
/**
 * The text a chip displays, EXCLUDING artwork drawn inside it.
 *
 * `textContent` recurses into the whole subtree, so it reads an SVG's drawn
 * content too — and four pieces of DSH's file-type artwork paint their label
 * with an SVG `<text>` element (`.css` draws the literal letters `CSS`, and
 * `.env`, `.ini`, and `objective-c` do the same). Read that way, a chip
 * carrying such a glyph yields the label glued to the path, which still reads
 * as a path, so the display layer writes it back: the chip grows by one copy of
 * the label every pass, without bound.
 *
 * Content inside an `<svg>` is a picture of text, never the document's text, so
 * no SVG subtree contributes here. That rule is about HTML, not about this
 * plugin's own markup, which is why nothing here needs to know which glyphs
 * exist; the rest of the tree is walked, because a produced chip's name
 * legitimately lives in a `<span>` beside its glyph.
 * @param element - the chip control.
 * @returns the concatenated text outside every SVG, trimmed.
 */
export declare function chipTextOf(element: Element): string;
/**
 * The attachment name one card or reference carries, when it is an attachment.
 *
 * Three surfaces draw one: the transcript's attachment row, the composer's
 * pending-attachment rail, and a chip for a pasted file, which names the paste
 * by its file name alone. The first two put the display name on the card's
 * `title` and neither carries a path, so a name with a separator in it is a
 * different surface's path chip (the deliverable and mention anchors) rather
 * than an attachment.
 * @param node - the event target's element, if any.
 * @returns the attachment target, or undefined when this is not an attachment.
 */
export declare function attachmentTargetOf(node: Element | null): MenuTarget | undefined;
/**
 * Whether one string plausibly names a filesystem path.
 *
 * Spaces are allowed: real paths carry them (`…/DSH Desktop-2.0.9.dmg`), and
 * the value usually arrives on `title`, where the renderer put the whole path.
 * Only control characters disqualify a value outright, so prose is kept out by
 * the separator-or-extension test rather than by a whitespace ban.
 * @param value - candidate string.
 * @returns true when it looks like a path rather than a sentence.
 */
export declare function looksLikePath(value: string): boolean;
/**
 * Strip one symmetric wrapping quote/backtick layer off a candidate.
 * @param value - candidate as the DOM carried it.
 * @returns the undecorated candidate.
 */
export declare function undecoratePath(value: string): string;
/**
 * Split a position suffix off one candidate path.
 * @param value - candidate as the DOM carried it, already undecorated.
 * @returns the bare path plus the leading line number when a suffix named one.
 */
export declare function splitPosition(value: string): {
    path: string;
    line?: number;
};
/**
 * Read one candidate into an acting path: strip the wrapping quote layer and
 * the position suffix (quotes may wrap the whole `path:line` token, so both
 * are stripped in turn), then apply the path shape test to what remains. A
 * URL names no local file and stays a link.
 * @param value - candidate as the DOM carried it.
 * @returns the bare path and line, or undefined when nothing path-shaped remains.
 */
export declare function pathCandidateOf(value: string): {
    path: string;
    line?: number;
} | undefined;
/** Whether one string is an absolute http(s) URL. */
export declare function httpUrlOf(value: string): string | undefined;
/**
 * Whether one reference token names a pasted attachment.
 * @param value - the undecorated reference token.
 * @returns true when the token is a paste name rather than a path.
 */
export declare function isPasteName(value: string): boolean;
/**
 * The path one `@` reference token carries.
 *
 * A rendered reference chip keeps the whole token on its `title` — `@path`, or
 * `@"path with spaces"` — because that token is also what the chip shows on
 * hover. Every action here needs the token alone.
 * @param title - the chip's title text.
 * @returns the undecorated token, or undefined when the title is not such a token.
 */
export declare function referencePathOf(title: string): string | undefined;
/**
 * Recognize the right-click target.
 * @param node - the event target's element, if any.
 * @param selection - current selection text, for right-clicking a bare URL.
 * @returns the target, or undefined when the event must stay with the shell.
 */
export declare function detectTarget(node: Element | null, selection?: string): MenuTarget | undefined;
/**
 * Read one relative anchor href as a workspace file target.
 * @param authored - the href exactly as authored (attribute value).
 * @returns the path with any position fragment (`#L34`, `#L12-L30`) or line
 * suffix (`:34`) split off, or undefined when the href names no path.
 */
export declare function linkedFileOf(authored: string): {
    path: string;
    line?: number;
} | undefined;
/**
 * The Session of the conversation a node sits in.
 *
 * The shell mounts more than one conversation at a time (the main chat and a
 * side conversation, or the previous Session while the next one mounts), and a
 * Session captured when a contribution was injected describes whichever of them
 * mounted last. The root is read per gesture instead, so a click resolves its
 * paths against the Session the user is actually looking at.
 * @param node - the node a gesture landed on.
 * @returns the Session id, or undefined outside every conversation.
 */
export declare function sessionOf(node: Node | null | undefined): string | undefined;
/**
 * Whether a node sits in a tool call's body — its parameters and output — as
 * opposed to the description line the card collapses to.
 *
 * A card mounts its body in one of two places, and each is recognized by what
 * it is rather than by where it is not:
 *
 * - beside the description row, inside an element that names itself a body:
 *   the official body wrapper, a terminal block, a styled file row's body.
 *   That is the positive evidence, and it is what a body always carries.
 * - or, for a disclosure card whose body wrapper carries no such name,
 *   anywhere under the card root outside the row — but only once the card is
 *   known to be a disclosure, which is read off the card itself (it owns an
 *   expanding row). A card with no row has no body to speak of, and nothing
 *   under it is ever taken for one.
 *
 * The description line is inside the element that expands the card
 * (`[aria-expanded]`), so reaching that element settles the question. A body
 * element alone is not enough for a card that mounts its body beside the card
 * root (a terminal card): the walk must then still reach a tool call, so
 * prose in a container that happens to share such a class is never taken for
 * a tool body.
 * @param node - the node a scan or a gesture is looking at.
 * @returns true when the node belongs to a tool call's body.
 */
export declare function inToolBody(node: Node | null | undefined): boolean;
/** What the menu anchor code reads off a pointer or keyboard gesture. */
export interface GesturePoint {
    readonly clientX: number;
    readonly clientY: number;
    readonly target: EventTarget | null;
}
/**
 * The viewport point a gesture opens the menu at.
 *
 * A pointer gesture carries its own position. One with no position — the
 * keyboard's context-menu key, or an event a script synthesized — reports
 * `(0, 0)`, which is a coordinate like any other and would park the menu in the
 * viewport's top-left corner, far from whatever was aimed at. The shell's own
 * menu trigger treats that pair as "no position" and falls back to the bottom
 * left of the control the gesture named; this does the same, so both menus
 * answer a keyboard gesture alike.
 * @param event - the `contextmenu` event.
 * @returns the viewport point to anchor the menu at.
 */
export declare function menuPointOf(event: GesturePoint): {
    readonly x: number;
    readonly y: number;
};
//# sourceMappingURL=surfaces.d.ts.map
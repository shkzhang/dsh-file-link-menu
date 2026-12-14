# DSH File Link Menu — Full Technical Reference

[Back to Overview](../README.en.md) · [中文技术参考](README.zh.md)

---

## 1. Capabilities & Menu Behavior

Right-click a delivered file card, produced chip, tool-row file button, inline path mention, attachment card, or external link — the menu offers only the rows that target and Host genuinely support:

| Target | Actions |
| --- | --- |
| File (delivered card, produced chip, tool row, inline mention) | Open in sidebar · Open file (default application) · Open in VS Code (with `:line` / `#L` jump) · Open with ▸ (probed applications) · Save as… · Copy file path · Reveal in file manager |
| External link (`http`/`https` anchor or selected bare URL) | Open in sidebar / new tab · Open in default browser · Copy link · Save link as… |
| Attachment (transcript row, composer pending rail, `paster-…` ref chip) | Open in sidebar · Open file · Save as… · Copy file path · Reveal in file manager |

Every row is composed from Host-reported capabilities (`GET /api/dsh-file-link-menu/caps`), so a Host without a desktop session hides launch rows rather than presenting actions that can only fail.

### Path Chips: File-Type Glyphs & Short Names

Path chips in tool descriptions, assistant answers, produced-file rows, and sent `@` references render as **file-type glyph + short filename** by default. When short names are enabled, `SKILL.md` chips show the enclosing skill directory name with DSH's skill icon. Both official tool rows and `dsh-style-plus` read/edit/write rows are supported. Tool parameters and output stay untouched unless `toolBodies` is enabled. Full paths remain available on hover and are used by all menu actions.

Artwork is borrowed from DSH's shared `FileTypeIcon` primitive so future file-type classifications added by the shell appear automatically. Unrecognized chips — including delivered file cards that already draw both an icon and a short name — preserve the shell's exact rendering.

Attachment cards in the transcript and composer rail support left-click sidebar preview and full right-click file actions by resolving the display name against DSH's content-addressed attachment store (newest match wins on duplicate names). Pasted `@` references created by `dsh-auto-paste` (`paster-…`) follow the same attachment-store resolution.

---

## 2. Architecture & DOM Anchor Contract

### Shared Context Menu & Accurate Positioning

- **DSH 0.2.2+**: Subscribes reactively to `contextMenus` via `ctx.inject(['contextMenus'], ...)` so plugin load order never causes missed registrations (even when `dsh-client-ui-context-menu` waits on `shortcuts`). Contributes actions to `file`, `url`, and the plugin's `dsh-file-link-menu/attachment` target kinds while the shell's `MenuOverlay` handles positioning and dismissal via `anchorPoint`.
- **Coexistence**: When the shared menu service is active, non-attachment targets are handled in the bubble phase so native `useContextMenu` triggers run first without duplication or metadata loss; pasted attachment chips (`paster-…`) are claimed in capture phase so they are not misclassified as workspace paths.
- **Fallback menu**: When `contextMenus` is absent, the plugin's own `<Menu>` passes both DSH 0.2.2+'s `anchorPoint` / `contextual` and legacy `getAnchorRect`, and portals into `document.body` while open so no ancestor `transform` or `contain` around `conversation.input.overlay` can offset the fixed anchor. Keyboard context-menu events without pointer coordinates anchor to the control's lower-left corner.

### Recognized DOM Anchors

- `[data-presented-files-row]` — delivered file cards (path in `title`);
- `[data-produced-files-row]` — produced file chips (path in `title`);
- `[data-tool]` — file buttons in official and `dsh-style-plus` tool descriptions;
- `button[title]` carrying a path-shaped `title` and an accessible label (or markdown file-link classes) — inline path mentions;
- `button[data-ref-chip="file"]` — rendered `@` references (`@path` or `@"path"`), with `paster-…` routed to the attachment store;
- `a[href]` — absolute `http(s)` URLs, `file:` links, or extension-bearing workspace citations;
- `[data-message-attachments]` — transcript attachment row (display name in `title`);
- Composer pending-attachment rail — labelled `role="group"` rail matched by CSS-module local name suffixes (`_rail`, `_item`, `_card`).

**Anchor failure is isolated.** If a future shell renames an anchor, `detectTarget` simply stops claiming that surface and the shell's native menu works untouched. All anchor selectors live in [`src/client/surfaces.ts`](../src/client/surfaces.ts).

### Display Layer Internals

Split across `chips.ts` (chip recognition & short-name derivation), `icons.ts` (detached React root rendering `FileTypeIcon` with per-instance SVG gradient id suffixes), `enhance.ts` (`MutationObserver` pass), and `inline.ts` (Host `stat`-verified inline path wrapping):

- Stamps `data-flm-full-path` and `data-flm-shown` to survive React text rewrites during streaming tool calls without showing stale filenames;
- Suffixes SVG gradient ids per instance so removing one chip never breaks `url(#…)` fills on sibling chips;
- Hides rather than removes shell-rendered glyphs so React's virtual DOM remains consistent.

---

## 3. Host HTTP Routes & Security Guarantees

| Route | Method | Purpose |
| --- | --- | --- |
| `/api/dsh-file-link-menu/caps` | GET | Platform, file manager type, probed apps, and settings namespace |
| `/api/dsh-file-link-menu/stat` | POST | Verify and classify an existing session path |
| `/api/dsh-file-link-menu/attachment` | POST | Resolve an attachment display name to its stored path |
| `/api/dsh-file-link-menu/open` | POST | Open a session file with the system default application |
| `/api/dsh-file-link-menu/reveal` | POST | Reveal a session file in the Host file manager |
| `/api/dsh-file-link-menu/open-with` | POST | Open a session file with a probed app (VS Code family supports line jump) |
| `/api/dsh-file-link-menu/download` | GET | Stream a session file as an attachment download |
| `/api/dsh-file-link-menu/save-as` | POST | Copy a session file into a user-selected directory |
| `/api/dsh-file-link-menu/open-url` | POST | Hand an external URL to the default browser |
| `/api/dsh-file-link-menu/download-link` | GET | Stream a remote URL as an attachment download |
| `/api/dsh-file-link-menu/save-link-as` | POST | Write a remote URL into a user-selected directory |

Security guarantees enforced by every route:

- Host/Origin and authentication checks run first through the composition's `connection` service;
- Every file path must resolve **after following symlinks** into one of two Host-owned roots: the **session workspace** or the **DSH attachment store** (including remote-bridge workspace mirrors);
- External applications launch via argv arrays passed directly to `spawn` with no shell interpolation;
- Host-fetched link saves (`save-link-as` / `download-link`) accept `http`/`https` only, re-validate every redirect hop, block loopback and private-network targets, and enforce timeout and byte caps. Opening a URL in the user's own browser permits local/intranet destinations just like clicking the link directly.

---

## 4. Settings & Configuration

Open **Settings → File link menu** to preview icons and configure the active profile:

| Field | Default | Description |
| --- | --- | --- |
| `iconStyle` | `dsh` | `dsh` (color), `mono` (outline), or `none` (no icon) |
| `shortNames` | `true` | Show short filenames (`SKILL.md` as skill badge); disable for full paths |
| `toolBodies` | `false` | Also enhance paths inside expanded tool parameters, terminal output, and file bodies |

Registered reactively via `ctx.inject(['configForms'], ...)` into `settings.section` and `configForms.whileServed`, reusing DSH's official segmented control and switch. The settings namespace follows the profile entry id (`file-link-menu` by default).

---

## 5. Development & Release

```sh
pnpm install
pnpm run typecheck
pnpm test
pnpm run build
```

- `lib/index.js`: Host-side ESM bundle
- `lib/client.js`: Browser module-loader bundle registered under `dsh-file-link-menu`
- One-click release (runs typecheck, tests, build, packs `.tgz`, pushes GitHub tag/Release, and publishes to npm):

```sh
pnpm run release -- patch
# Preview without pushing or publishing:
pnpm run release -- --dry-run
```

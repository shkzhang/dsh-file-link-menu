<div align="center">

<img src="assets/file-link-menu-color.svg" width="84" height="84" alt="DSH File Link Menu" />

# DSH File Link Menu

### **Right-click, right there · Clean file chips & smart context menus for DeepSeek Harness**

Adds native context-menu actions for files, links, and pasted attachments in **DeepSeek Harness**, and turns path chips across tool rows, produced files, and answers into crisp **file-type icon + short name** badges with a built-in Settings page.

<p>
  <a href="README.md">简体中文</a> ·
  <strong>English</strong> ·
  <a href="https://shkzhang.github.io/dsh-file-link-menu/en.html">Website</a> ·
  <a href="docs/README.md">Full Docs</a>
</p>

<p>
  <a href="https://www.npmjs.com/package/dsh-file-link-menu"><img src="https://img.shields.io/npm/v/dsh-file-link-menu?style=flat-square&color=6366f1&label=npm" alt="npm version" /></a>
  <img src="https://img.shields.io/badge/DeepSeek%20Harness-Plugin-6366f1?style=flat-square" alt="DeepSeek Harness Plugin" />
  <img src="https://img.shields.io/badge/DSH-0.2.2%2B-10b981?style=flat-square" alt="DSH 0.2.2+" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue?style=flat-square" alt="MIT License" /></a>
</p>

</div>

<br />

## Key Features

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🖱️ Smart Context Menus for Files, Links &amp; Attachments</h3>
      <p>Integrates natively with DSH 0.2.2's shared <code>contextMenus</code> service: jump straight to line numbers in <strong>VS Code</strong>, choose from probed editors in <strong>Open with</strong>, <strong>Save link as…</strong> to any folder, and preview or act on pasted attachments.</p>
    </td>
    <td width="50%" valign="top">
      <h3>🏷️ File-Type Glyphs, Short Names &amp; Skill Badges</h3>
      <p>Upgrades path chips in tool rows, produced files, inline paths, and <code>@</code> references into clean <strong>icon + filename</strong> pills using DSH's own <code>FileTypeIcon</code>. <code>SKILL.md</code> paths render as localized skill badges while keeping full paths on hover.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>⚙️ Native Settings Page with Live Preview</h3>
      <p>Open <strong>Settings → File link menu</strong> to switch between <strong>DSH color</strong>, <strong>monochrome outline</strong>, or <strong>no icon</strong>, toggle short filenames, and opt into tool-body enhancement with instant live chip previews.</p>
    </td>
    <td width="50%" valign="top">
      <h3>🛡️ Dual-Root Security &amp; Remote Workspace Awareness</h3>
      <p>Every Host route enforces Host/Origin and session authentication, restricts resolved symlinks to the <strong>session workspace</strong> and <strong>attachment store</strong>, launches apps via argv arrays without a shell, and blocks private-network SSRF on link saves.</p>
    </td>
  </tr>
</table>

<br />

---

## Interface Highlights

### 1. Context Menus Adapted to Host Capabilities
Right-click any delivered card, produced chip, tool-row file button, inline path, attachment card, or external link — the menu opens right at your pointer and shows only actions your Host actually supports:

- **Files & Attachments**: Open in sidebar · Open file · Open in VS Code (with `:line` / `#L` jump) · Open with ▸ (auto-probed VS Code, Cursor, Zed, Windsurf, Xcode, Ghostty, iTerm, etc.) · Save as… · Copy file path · Reveal in Finder / Explorer
- **External Links (`http`/`https` or selected bare URLs)**: Open in sidebar / new tab · Open in default browser · Copy link · Save link as…

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/menu-file.png" alt="File context menu: Open, Open in VS Code, Open with, Save as, Copy path, Reveal in Finder" width="100%" />
      <p align="center"><strong>File Context Menu</strong><br /><sub>VS Code line-jump, multi-app Open with submenu, Save as, and file-manager reveal.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/menu-link.png" alt="Link context menu: Open in new tab, Open in external browser, Copy link, Save link as" width="100%" />
      <p align="center"><strong>Link Context Menu</strong><br /><sub>Open externally, copy URL, or save remote link contents directly into a chosen folder.</sub></p>
    </td>
  </tr>
</table>

### 2. Clean Path Chips Across Tool Rows & Produced Files
No more walls of raw absolute paths — tool descriptions (both official rows and `dsh-style-plus`), produced file rows, verified inline paths in assistant replies, and `@` references render as crisp **type icon + filename** chips.

<table>
  <tr>
    <td width="56%" valign="top">
      <img src="assets/tool-rows.png" alt="Tool rows with file-type glyphs and short filenames" width="100%" />
      <p align="center"><strong>Tool Description Chips</strong><br /><sub>Read, edit, and write rows stay compact while full paths remain on hover.</sub></p>
    </td>
    <td width="44%" valign="top">
      <img src="assets/produced-files.png" alt="Produced files list with file-type glyphs" width="100%" />
      <p align="center"><strong>Produced Files &amp; Native Artwork</strong><br /><sub>Reuses DSH's own <code>FileTypeIcon</code> so new file types work automatically.</sub></p>
    </td>
  </tr>
</table>

<p align="center">
  <img src="assets/chip-read.png" alt="Single read row with type glyph, localized label, and filename" width="380" />
</p>

### 3. Visual Settings & Preferences
Open **Settings → File link menu** to customize display options for your active profile:

| Field | Default | Options |
| --- | --- | --- |
| `iconStyle` | `dsh` | `dsh` (DSH color), `mono` (DSH outline), or `none` (no icon) |
| `shortNames` | `true` | Show short filenames (`SKILL.md` as skill badge); turn off for full paths |
| `toolBodies` | `false` | Also render path chips inside expanded tool parameters, terminal output, and file bodies |

---

## Quick Start

Targets **DeepSeek Harness `0.2.2+`** (with backwards-compatible menu fallback for older shells). Prebuilt `lib/` artifacts ship inside both npm and GitHub Releases — no local build step required.

### Step 1: Install the Plugin

**Option A: DSH CLI (Recommended)**

```sh
dsh plugin add dsh-file-link-menu
# Or target a specific profile (e.g. web):
dsh plugin --profile web add dsh-file-link-menu
```

**Option B: DSH Desktop GUI**

Open **DeepSeek Harness Desktop → Plugins → Add Plugin**, enter `dsh-file-link-menu`, install and enable (restart Desktop if prompted).

### Step 2: Right-Click & Customize

- **Right-click** any file chip, tool-row path, attachment card, or external link to access its menu;
- **Left-click** any transcript or pending attachment card (including `dsh-auto-paste` chips) to preview it directly in the right sidebar;
- Open **Settings → File link menu** to adjust icon style, short names, and tool-body scanning.

---

## More Resources

- 📖 **[Full Technical Reference](docs/README.md)** — DOM anchor contract, display layer internals, Host HTTP routes, security guarantees, and development setup
- 🇨🇳 **[简体中文 README](README.md)** · **[中文完整技术参考](docs/README.zh.md)**
- 🌐 **[Project Website](https://shkzhang.github.io/dsh-file-link-menu/en.html)**
- 📄 Open source under the **[MIT License](LICENSE)**

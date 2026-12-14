var module = { exports: {} }; var exports = module.exports; window.__ModuleLoader__.load({ id: "dsh-file-link-menu", factory: (require) => {
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.ts
var index_exports = {};
__export(index_exports, {
  FileLinkMenuController: () => FileLinkMenuController,
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);

// src/shared.ts
var ROUTE_PREFIX = "/api/dsh-file-link-menu";
var CAPS_ROUTE = `${ROUTE_PREFIX}/caps`;
var OPEN_ROUTE = `${ROUTE_PREFIX}/open`;
var REVEAL_ROUTE = `${ROUTE_PREFIX}/reveal`;
var OPEN_WITH_ROUTE = `${ROUTE_PREFIX}/open-with`;
var DOWNLOAD_ROUTE = `${ROUTE_PREFIX}/download`;
var OPEN_URL_ROUTE = `${ROUTE_PREFIX}/open-url`;
var DOWNLOAD_LINK_ROUTE = `${ROUTE_PREFIX}/download-link`;
var ATTACHMENT_ROUTE = `${ROUTE_PREFIX}/attachment`;
var SAVE_AS_ROUTE = `${ROUTE_PREFIX}/save-as`;
var SAVE_LINK_AS_ROUTE = `${ROUTE_PREFIX}/save-link-as`;
var STAT_ROUTE = `${ROUTE_PREFIX}/stat`;
var MAX_BODY_BYTES = 64 * 1024;
var MAX_FILE_BYTES = 512 * 1024 * 1024;
var MAX_LINK_BYTES = 256 * 1024 * 1024;

// src/client/controller.ts
var MenuActionError = class extends Error {
  /**
   * @param code - stable failure code from the Host, or a browser-side code.
   */
  constructor(code) {
    super(code);
    this.code = code;
    this.name = "MenuActionError";
  }
};
function hostBase() {
  const origin = globalThis.location?.origin;
  return origin !== void 0 && origin !== "" && origin !== "null" ? origin : "http://dsh.internal";
}
var FileLinkMenuController = class {
  caps = null;
  loading;
  /** Capabilities already read, for the first render after a page cache. */
  get known() {
    return this.caps;
  }
  /** Read Host capabilities once per page; a failed read hides every Host row. */
  loadCaps() {
    this.loading ??= this.readCaps();
    return this.loading;
  }
  async readCaps() {
    try {
      const response = await fetch(new URL(CAPS_ROUTE, hostBase()), { headers: { accept: "application/json" } });
      if (!response.ok) return null;
      const payload = await response.json();
      this.caps = {
        platform: payload.platform,
        fileManager: payload.fileManager ?? null,
        desktop: payload.desktop === true,
        apps: Array.isArray(payload.apps) ? payload.apps.filter((id) => typeof id === "string") : [],
        openUrl: payload.openUrl === true,
        saveAs: payload.saveAs === true,
        saveLink: payload.saveLink === true,
        ...typeof payload.settingsNamespace === "string" && payload.settingsNamespace !== "" ? { settingsNamespace: payload.settingsNamespace } : {}
      };
      return this.caps;
    } catch {
      return null;
    }
  }
  /** Open one Session file with the default application. */
  async open(sessionId, path) {
    await this.mutate(OPEN_ROUTE, { sessionId, path });
  }
  /**
   * Resolve one attached file's display name to the path the Host stored it at.
   *
   * An attachment card carries the name only, so every action that needs a path
   * starts here; the answer's path is inside the Host's attachment store, which
   * the Host's own routes admit as a second root.
   * @param name - display name the attachment card carried.
   * @returns the stored path and byte length.
   */
  async attachmentPath(name) {
    const payload = await this.mutate(ATTACHMENT_ROUTE, { name });
    const { path, bytes } = payload;
    if (typeof path !== "string" || path.length === 0) throw new MenuActionError("unknown-attachment");
    return { path, bytes: typeof bytes === "number" ? bytes : 0 };
  }
  /** Select one Session file in the Host file manager. */
  async reveal(sessionId, path) {
    await this.mutate(REVEAL_ROUTE, { sessionId, path });
  }
  /**
   * Resolve one token a message body carried to the path it names here.
   *
   * The inline chip layer asks this before it wraps a token: only a path the
   * Host confirms becomes a chip, so prose that merely looks like a path keeps
   * its plain rendering. Every refusal — missing, outside every admitted root,
   * unauthenticated — answers null alike, because the caller only cares
   * whether a chip belongs there.
   * @param sessionId - Session whose workspace resolves a relative token.
   * @param path - token exactly as the message wrote it.
   * @returns the resolved absolute path and what it names, or null.
   */
  async stat(sessionId, path) {
    let response;
    try {
      response = await fetch(new URL(STAT_ROUTE, hostBase()), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId, path })
      });
    } catch {
      return null;
    }
    if (!response.ok) return null;
    try {
      const payload = await response.json();
      return payload.ok === true && typeof payload.path === "string" && payload.path !== "" ? { path: payload.path, isDirectory: payload.isDirectory === true } : null;
    } catch {
      return null;
    }
  }
  /**
   * Open one Session file with one probed application.
   * @param line - line a position suffix named; VSCode-fork editors land on it.
   */
  async openWith(sessionId, path, app, line) {
    await this.mutate(OPEN_WITH_ROUTE, {
      sessionId,
      path,
      app,
      ...line === void 0 || !Number.isInteger(line) || line < 1 ? {} : { line }
    });
  }
  /** Hand one external URL to the Host's default browser. */
  async openUrl(url) {
    await this.mutate(OPEN_URL_ROUTE, { url });
  }
  /**
   * Copy one Session file into a directory the user chose.
   * @param sessionId - Session that declared the file.
   * @param path - path as the menu read it off the DOM.
   * @param directory - absolute destination directory from the Host picker.
   * @returns the path the Host wrote.
   */
  async saveAs(sessionId, path, directory) {
    return await this.savedPath(await this.mutate(SAVE_AS_ROUTE, { sessionId, path, directory }));
  }
  /**
   * Write one remote URL into a directory the user chose.
   * @param url - validated http(s) URL.
   * @param directory - absolute destination directory from the Host picker.
   * @returns the path the Host wrote.
   */
  async saveLinkAs(url, directory) {
    return await this.savedPath(await this.mutate(SAVE_LINK_AS_ROUTE, { url, directory }));
  }
  /** Read the written path out of one save answer. */
  savedPath(payload) {
    const saved = payload.savedPath;
    if (typeof saved !== "string" || saved.length === 0) throw new MenuActionError("save-failed");
    return saved;
  }
  /** Start a browser download of one Session file. */
  download(sessionId, path) {
    this.triggerDownload(new URL(`${DOWNLOAD_ROUTE}?sessionId=${encodeURIComponent(sessionId)}&path=${encodeURIComponent(path)}`, hostBase()));
  }
  /** Start a browser download of one remote URL. */
  downloadLink(url) {
    this.triggerDownload(new URL(`${DOWNLOAD_LINK_ROUTE}?url=${encodeURIComponent(url)}`, hostBase()));
  }
  /** Copy one string to the clipboard, with a selection fallback for insecure origins. */
  async copyText(text) {
    try {
      if (navigator.clipboard?.writeText !== void 0) {
        await navigator.clipboard.writeText(text);
        return;
      }
    } catch {
    }
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "readonly");
    area.style.position = "fixed";
    area.style.top = "-1000px";
    area.style.opacity = "0";
    document.body.append(area);
    try {
      area.select();
      if (!document.execCommand("copy")) throw new MenuActionError("copy-failed");
    } catch {
      throw new MenuActionError("copy-failed");
    } finally {
      area.remove();
    }
  }
  async mutate(route, body) {
    let response;
    try {
      response = await fetch(new URL(route, hostBase()), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body)
      });
    } catch {
      throw new MenuActionError("network");
    }
    let payload = { ok: response.ok };
    try {
      payload = await response.json();
    } catch {
    }
    if (!response.ok || payload.ok !== true) throw new MenuActionError(payload.error ?? `http-${String(response.status)}`);
    return payload;
  }
  /**
   * Start one attachment download without navigating the app away.
   *
   * A direct anchor or location change makes the browser leave the Harness
   * page whenever the Host answers with anything but an attachment (a refusal,
   * for instance), which loses the whole conversation view. A hidden frame
   * takes that navigation instead, so a failed download is invisible here and
   * the Host's `Content-Disposition` still drives the shell's own save flow.
   */
  triggerDownload(url) {
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.setAttribute("data-dsh-file-link-menu-download", "");
    frame.style.display = "none";
    frame.src = url.toString();
    document.body.append(frame);
    setTimeout(() => {
      frame.remove();
    }, 6e4);
  }
};

// src/client/surfaces.ts
var PRESENTED_ROW = "[data-presented-files-row]";
var PRODUCED_ROW = "[data-produced-files-row]";
var MESSAGE_ATTACHMENTS = "[data-message-attachments]";
var FULL_PATH_ATTR = "data-flm-full-path";
var TEXT_NODE = 3;
var ELEMENT_NODE = 1;
function chipTextOf(element) {
  let text = "";
  for (const node of element.childNodes) {
    if (node.nodeType === TEXT_NODE) {
      text += node.nodeValue ?? "";
      continue;
    }
    if (node.nodeType !== ELEMENT_NODE) continue;
    const child = node;
    if (child.tagName.toLowerCase() === "svg") continue;
    text += chipTextOf(child);
  }
  return text.trim();
}
function classNamed(node, suffix) {
  const value = node.getAttribute("class");
  if (value === null) return false;
  return value.split(/\s+/u).some((name) => name.endsWith(suffix));
}
function attachmentTargetOf(node) {
  if (node == null) return void 0;
  const chip = chipTargetOf(node);
  if (chip !== void 0) return chip.kind === "attachment" ? chip : void 0;
  const card = node.closest(MESSAGE_ATTACHMENTS) !== null ? node.closest(`${MESSAGE_ATTACHMENTS} [title]`) : composerCardOf(node);
  if (card == null) return void 0;
  const name = (card.getAttribute("title") ?? "").trim();
  if (name.length === 0 || name.includes("/") || name.includes("\\")) return void 0;
  return { kind: "attachment", name, source: "attachment" };
}
function composerCardOf(node) {
  const card = node.closest("[title][class]");
  if (card == null || !classNamed(card, "_card")) return void 0;
  const item = card.parentElement;
  if (item == null || !classNamed(item, "_item")) return void 0;
  const rail = item.parentElement;
  if (rail == null || !classNamed(rail, "_rail") || rail.getAttribute("role") !== "group") return void 0;
  return card;
}
function looksLikePath(value) {
  if (value.length === 0 || value.length > 4096) return false;
  if (/[\u0000-\u001f]/u.test(value)) return false;
  const trimmed = value.trim();
  return trimmed.includes("/") || trimmed.includes("\\") || /\.[A-Za-z0-9]{1,8}$/u.test(trimmed);
}
var WRAPPING_QUOTES = /^(`|'|"){1}([\s\S]*)\1$/u;
function undecoratePath(value) {
  let current = value.trim();
  for (let guard = 0; guard < 2; guard += 1) {
    const match = WRAPPING_QUOTES.exec(current);
    const inner = match?.[2];
    if (match === null || inner === void 0 || inner === "") break;
    current = inner;
  }
  return current;
}
var POSITION_SUFFIX = /(?::(\d{1,7})(?::(\d{1,7}))?|:?#L\d{1,7}(?:-L?\d{1,7})?)$/u;
function splitPosition(value) {
  const match = POSITION_SUFFIX.exec(value);
  if (match === null) return { path: value };
  const digits = match[1] ?? /#L(\d{1,7})/u.exec(match[0])?.[1];
  const line = digits === void 0 ? void 0 : Number.parseInt(digits, 10);
  return {
    path: value.slice(0, match.index),
    ...line === void 0 || !Number.isSafeInteger(line) ? {} : { line }
  };
}
function pathCandidateOf(value) {
  if (value.length === 0 || value.length > 4096) return void 0;
  if (/^[a-z][a-z\d+.-]+:\/\//iu.test(value.trim())) return void 0;
  const first = splitPosition(undecoratePath(value));
  const path = undecoratePath(first.path);
  return looksLikePath(path) ? { path, ...first.line === void 0 ? {} : { line: first.line } } : void 0;
}
function httpUrlOf(value) {
  const trimmed = value.trim();
  if (!/^https?:\/\//iu.test(trimmed)) return void 0;
  try {
    const url = new URL(trimmed);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : void 0;
  } catch {
    return void 0;
  }
}
function selectionNamesUrl(selection, url) {
  const dress = (value) => {
    let current = value.trim();
    for (let round = 0; round < 3; round += 1) {
      const next = current.replace(/[.,;:!?)]+$/u, "").replace(/\/$/u, "");
      if (next === current) break;
      current = next;
    }
    return current;
  };
  return dress(selection) === dress(url);
}
var PASTE_NAME = /^paster-[^\s/\\]{1,240}$/u;
function isPasteName(value) {
  return PASTE_NAME.test(value);
}
function referencePathOf(title) {
  const token = title.trim();
  if (!token.startsWith("@")) return void 0;
  const body = token.slice(1);
  if (!body.startsWith('"')) return body.length === 0 ? void 0 : body;
  return body.length >= 3 && body.endsWith('"') ? body.slice(1, -1) : void 0;
}
function referenceChipOf(node) {
  const chip = node?.closest('button[data-ref-chip="file"][title]');
  if (chip == null) return void 0;
  const token = referencePathOf(chip.title);
  return token === void 0 ? void 0 : { chip, token };
}
function chipTargetOf(node) {
  const found = referenceChipOf(node);
  if (found === void 0) return void 0;
  if (isPasteName(found.token)) return { kind: "attachment", name: found.token, source: "attachment" };
  const candidate = pathCandidateOf(found.token);
  return candidate === void 0 ? void 0 : { kind: "file", path: candidate.path, source: "mention", ...candidate.line === void 0 ? {} : { line: candidate.line } };
}
function chipOf(node) {
  const direct = node?.closest("button[title]");
  if (direct != null) return direct;
  return node?.closest("code")?.querySelector("button[title]") ?? void 0;
}
function stampedPathOf(control) {
  const stamped = control.getAttribute(FULL_PATH_ATTR);
  if (stamped !== null && stamped !== "") return pathCandidateOf(stamped) ?? void 0;
  const title = control.title.trim();
  return title === "" ? void 0 : pathCandidateOf(title) ?? void 0;
}
function fileTargetOf(node) {
  const chip = chipOf(node);
  if (chip == null) return void 0;
  if (chip.dataset.refChip === "file") return chipTargetOf(node);
  const markdownChip = isMarkdownFileLinkChip(chip);
  const found = markdownChip ? pathCandidateOf(chip.getAttribute("title") ?? "") : stampedPathOf(chip);
  if (found === void 0) return void 0;
  const textLine = markdownChip ? splitPosition(chipTextOf(chip)).line : void 0;
  const line = textLine ?? found.line;
  const target = (source) => ({
    kind: "file",
    path: found.path,
    source,
    ...line === void 0 ? {} : { line }
  });
  if (chip.closest(PRESENTED_ROW) !== null) return target("presented");
  if (chip.closest(PRODUCED_ROW) !== null) return target("produced");
  if (!markdownChip && chip.getAttribute("aria-label") === null) return void 0;
  return target("mention");
}
function isMarkdownFileLinkChip(chip) {
  for (const token of chip.classList) {
    if (token.includes("fileMention") || token.includes("fileLink")) return true;
  }
  return false;
}
function toolTargetOf(node) {
  const card = node?.closest("[data-tool]");
  if (card == null) return void 0;
  const button = node?.closest("button");
  if (button == null || !card.contains(button)) return void 0;
  const stamped = button.getAttribute(FULL_PATH_ATTR);
  const raw = stamped !== null && stamped !== "" ? stamped : chipTextOf(button);
  const found = pathCandidateOf(raw);
  if (found === void 0) return void 0;
  if (stamped === null || stamped === "") {
    if (!found.path.includes("/")) return void 0;
  }
  return { kind: "file", path: found.path, source: "tool", ...found.line === void 0 ? {} : { line: found.line } };
}
function detectTarget(node, selection = "") {
  const anchor = node?.closest("a[href]");
  if (anchor != null) {
    const authored = anchor.getAttribute("href") ?? "";
    const url = httpUrlOf(authored);
    if (url !== void 0) return { kind: "link", url };
    if (authored.startsWith("file:")) return { kind: "file", path: authored, source: "mention" };
    const linked = linkedFileOf(authored);
    if (linked !== void 0) {
      return { kind: "file", path: linked.path, source: "mention", ...linked.line === void 0 ? {} : { line: linked.line } };
    }
  }
  const selectionUrl = httpUrlOf(selection);
  if (selectionUrl !== void 0 && selectionNamesUrl(selection, selectionUrl)) return { kind: "link", url: selectionUrl };
  return fileTargetOf(node) ?? attachmentTargetOf(node) ?? toolTargetOf(node);
}
function linkedFileOf(authored) {
  const trimmed = authored.trim();
  if (trimmed === "" || trimmed.startsWith("file:")) return void 0;
  if (/^[a-z][a-z\d+.-]*:/iu.test(trimmed)) return void 0;
  const hashIndex = trimmed.indexOf("#");
  const rawPath = hashIndex === -1 ? trimmed : trimmed.slice(0, hashIndex);
  const fragment = hashIndex === -1 ? "" : trimmed.slice(hashIndex + 1);
  const fragmentLine = /^L(\d{1,7})(?:-L?\d{1,7})?$/u.exec(fragment)?.[1];
  let decoded = rawPath;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
  }
  const found = pathCandidateOf(decoded);
  if (found === void 0) return void 0;
  const lastSegment = found.path.split(/[\\/]/u).filter(Boolean).at(-1) ?? "";
  if (!lastSegment.includes(".")) return void 0;
  const fragmentNumber = fragmentLine === void 0 ? void 0 : Number.parseInt(fragmentLine, 10);
  const line = fragmentNumber ?? found.line;
  return { path: found.path, ...line === void 0 ? {} : { line } };
}
function elementOf(node) {
  if (node === null || node === void 0) return null;
  return node.nodeType === ELEMENT_NODE ? node : node.parentElement;
}
var CONVERSATION_SESSION = "[data-conversation-session]";
function sessionOf(node) {
  const conversation = elementOf(node)?.closest(CONVERSATION_SESSION);
  const id = conversation?.getAttribute("data-conversation-session") ?? void 0;
  return id === void 0 || id === "" ? void 0 : id;
}
var TOOL_BODY = '.dsh-claude-file-body, [class*="_bodyWrap"], [data-terminal], [data-body]';
var TOOL_CARD = "[data-tool], [data-sample]";
var TOOL_CALL = '[data-slot="tool.call.toolview"], [data-chat-call-id]';
function inToolBody(node) {
  let body = false;
  for (let element = elementOf(node); element !== null; element = element.parentElement) {
    if (element.matches(TOOL_BODY)) body = true;
    if (element.hasAttribute("aria-expanded")) return false;
    if (element.matches(TOOL_CARD)) return body || element.querySelector("[aria-expanded]") !== null;
    if (element.matches(TOOL_CALL)) return body;
  }
  return false;
}
var GESTURE_ANCHOR = 'button, a, [role="button"]';
function menuPointOf(event) {
  if (event.clientX !== 0 || event.clientY !== 0) return { x: event.clientX, y: event.clientY };
  const element = elementOf(event.target);
  const anchor = element?.closest(GESTURE_ANCHOR) ?? element;
  const rect = anchor?.getBoundingClientRect();
  if (rect === void 0 || rect.width === 0 && rect.height === 0) return { x: 0, y: 0 };
  return { x: rect.left, y: rect.bottom };
}

// src/client/chips.ts
var ICON_ID_TOKEN = /dsh-code-icon-[A-Za-z0-9]+/gu;
function scopeIconIds(markup, instance) {
  return markup.replace(ICON_ID_TOKEN, (id) => `${id}-flm${String(instance)}`);
}
var ENHANCED_ATTR = "data-flm-enhanced";
var ICON_ATTR = "data-flm-icon";
var SHOWN_NAME_ATTR = "data-flm-shown";
var ICON_PATH_ATTR = "data-flm-icon-for";
var ICON_STYLE_ATTR = "data-flm-icon-style";
var CHIP_SELECTOR = [
  '[data-tool] button[class*="_fileLink"]',
  '[data-tool] button[class*="_fileTargetLink"]',
  "button.dsh-claude-file-link",
  "[data-produced-files-row] button[title]",
  "code > button[title]",
  'button[data-ref-chip="file"][title]',
  "button[data-flm-inline]"
].join(", ");
function classNamed2(node, token) {
  const value = node.getAttribute("class");
  if (value === null) return false;
  return value.split(/\s+/u).some((name) => name.includes(token));
}
function hasSeparator(value) {
  return value.includes("/") || value.includes("\\");
}
function isSkillFile(path) {
  return /(?:^|[/\\])SKILL\.md$/u.test(path);
}
function displayNameOf(path, directory = false) {
  if (!directory && isSkillFile(path)) {
    const parent = path.split(/[/\\]+/u).at(-2);
    if (parent && parent !== "." && parent !== ".." && !/^[a-z]:$/iu.test(parent)) return parent;
  }
  const trimmed = path.replace(/[/\\]+$/u, "");
  if (trimmed === "") return path;
  if (!hasSeparator(trimmed)) return trimmed;
  const name = trimmed.slice(Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\")) + 1);
  return name === "" ? trimmed : name;
}
function pathOf(element, shape) {
  if (shape === "reference") {
    const token = referencePathOf((element.getAttribute("title") ?? "").trim());
    if (token === void 0 || isPasteName(token)) return void 0;
    const candidate = pathCandidateOf(token);
    return candidate !== void 0 && (hasSeparator(token) || looksLikePath(token)) ? candidate.path : void 0;
  }
  const title = (element.getAttribute("title") ?? "").trim();
  const text = chipTextOf(element);
  const stamped = element.getAttribute(FULL_PATH_ATTR);
  const shown = element.getAttribute(SHOWN_NAME_ATTR);
  if (stamped !== null && stamped !== "" && shown !== null && shown !== "" && text !== shown && looksLikePath(text)) {
    return pathCandidateOf(text)?.path;
  }
  if (stamped !== null && stamped !== "") return pathCandidateOf(stamped)?.path;
  if (title !== "" && looksLikePath(title)) return pathCandidateOf(title)?.path;
  if (shape !== "tool") return void 0;
  return looksLikePath(text) ? pathCandidateOf(text)?.path : void 0;
}
function isElement(node) {
  if (node === null) return false;
  const candidate = node;
  return typeof candidate.closest === "function" && typeof candidate.getAttribute === "function" && typeof candidate.querySelector === "function";
}
var CLAUDE_FILE_LINK = "dsh-claude-file-link";
function shapeOf(element) {
  if (element.dataset.flmInline !== void 0) return "mention";
  if (element.closest("[data-tool]") !== null && (classNamed2(element, "_fileLink") || classNamed2(element, "_fileTargetLink") || element.classList.contains(CLAUDE_FILE_LINK))) {
    return "tool";
  }
  if (element.closest("[data-produced-files-row]") !== null) return "produced";
  if (element.dataset.refChip === "file") return "reference";
  if (element.parentElement?.tagName === "CODE" && element.getAttribute("aria-label") !== null) return "mention";
  return void 0;
}
function recognizeChip(element) {
  if (!isElement(element)) return void 0;
  const shape = shapeOf(element);
  if (shape === void 0) return void 0;
  const path = pathOf(element, shape);
  return path === void 0 ? void 0 : { element, shape, path, directory: element.dataset.flmKind === "dir" };
}

// src/client/enhance.ts
var SCAN_ROOTS = "[data-chat-flow], #root";
var TEXT_NODE2 = 3;
function textNodeOf(element) {
  const own = directTextOf(element);
  if (own !== null) return own;
  for (const child of element.children) {
    if (child.tagName.toLowerCase() === "svg") continue;
    const nested = directTextOf(child);
    if (nested !== null) return nested;
  }
  return null;
}
function directTextOf(element) {
  for (const node of element.childNodes) {
    if (node.nodeType === TEXT_NODE2 && (node.nodeValue ?? "").trim() !== "") return node;
  }
  return null;
}
function undress(element, path) {
  const shown = element.getAttribute(SHOWN_NAME_ATTR);
  if (element.getAttribute(ENHANCED_ATTR) === null && shown === null) return false;
  const icon = element.querySelector(`[${ICON_ATTR}]`);
  icon?.remove();
  element.removeAttribute(ICON_PATH_ATTR);
  element.removeAttribute(SHOWN_NAME_ATTR);
  element.removeAttribute(ENHANCED_ATTR);
  const text = textNodeOf(element);
  if (text !== null && shown !== null && text.nodeValue === shown) text.nodeValue = path;
  return true;
}
function applyChip(element, glyph, prefs, skillLabel) {
  const target = recognizeChip(element);
  if (target === void 0) return false;
  const { path } = target;
  if (!prefs.toolBodies && inToolBody(element)) return undress(element, path);
  const text = textNodeOf(element);
  let icon = element.querySelector(`[${ICON_ATTR}]`);
  let changed = false;
  if (icon !== null && (prefs.iconStyle === "none" || icon.getAttribute(ICON_STYLE_ATTR) !== prefs.iconStyle || element.getAttribute(ICON_PATH_ATTR) !== path)) {
    icon.remove();
    icon = null;
    element.removeAttribute(ICON_PATH_ATTR);
    changed = true;
  }
  if (icon === null && prefs.iconStyle !== "none") {
    const built = glyph(path, prefs.iconStyle, target.directory);
    if (built !== null) {
      built.setAttribute(ICON_STYLE_ATTR, prefs.iconStyle);
      element.insertBefore(built, element.firstChild);
      element.setAttribute(ICON_PATH_ATTR, path);
      changed = true;
    }
  }
  let name = path;
  if (prefs.shortNames) {
    name = displayNameOf(path, target.directory);
    if (!target.directory && isSkillFile(path)) name = skillLabel(name);
  }
  if (text !== null && text.nodeValue !== name) {
    text.nodeValue = name;
    changed = true;
  }
  if (text !== null && element.getAttribute(SHOWN_NAME_ATTR) !== name) {
    element.setAttribute(SHOWN_NAME_ATTR, name);
    changed = true;
  }
  if (element.getAttribute(FULL_PATH_ATTR) !== path) {
    element.setAttribute(FULL_PATH_ATTR, path);
    changed = true;
  }
  if (changed) element.setAttribute(ENHANCED_ATTR, "");
  return changed;
}
function applyRegion(node, glyph, prefs, skillLabel) {
  const start = isElement2(node) ? node : node.parentElement;
  if (start === null || start === void 0) return;
  const owner = start.closest(CHIP_SELECTOR);
  if (isElement2(owner)) applyChip(owner, glyph, prefs, skillLabel);
  else if (isElement2(start)) applyChip(start, glyph, prefs, skillLabel);
  for (const chip of start.querySelectorAll(CHIP_SELECTOR)) {
    if (isElement2(chip)) applyChip(chip, glyph, prefs, skillLabel);
  }
}
function isElement2(node) {
  if (node === null || node === void 0) return false;
  const candidate = node;
  return typeof candidate.matches === "function" && typeof candidate.querySelectorAll === "function" && typeof candidate.getAttribute === "function";
}
function attachChipEnhancement(glyph, initial, skillLabel) {
  const pending = /* @__PURE__ */ new Set();
  let frame = null;
  let disposed = false;
  let preferences = initial;
  const flush = () => {
    frame = null;
    if (disposed) return;
    const regions = [...pending];
    pending.clear();
    for (const node of regions) applyRegion(node, glyph, preferences, skillLabel);
  };
  const schedule = (node) => {
    pending.add(node);
    if (frame !== null) return;
    if (typeof requestAnimationFrame === "function") frame = requestAnimationFrame(flush);
    else if (typeof setTimeout === "function") frame = setTimeout(flush, 0);
  };
  const scan = () => {
    if (typeof document === "undefined" || document.body === null) return;
    for (const root of document.querySelectorAll(SCAN_ROOTS)) applyRegion(root, glyph, preferences, skillLabel);
  };
  const observer = typeof MutationObserver === "function" ? new MutationObserver((records) => {
    for (const record of records) schedule(record.target);
  }) : null;
  observer?.observe(document.body, { childList: true, subtree: true, characterData: true });
  scan();
  return {
    scan,
    configure: (next) => {
      preferences = next;
      scan();
    },
    dispose: () => {
      disposed = true;
      observer?.disconnect();
      if (frame !== null) {
        if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(frame);
        else clearTimeout(frame);
        frame = null;
      }
    }
  };
}

// src/client/inline.ts
var INLINE_ATTR = "data-flm-inline";
var INLINE_KIND_ATTR = "data-flm-kind";
var INLINE_TOKEN_ATTR = "data-flm-token";
var SHOW_TEXT = 4;
var EXCLUDED = [
  "[data-tool]",
  "[data-message-attachments]",
  "[data-presented-files-row]",
  "[data-produced-files-row]",
  "pre",
  "a",
  "button",
  "[contenteditable]",
  "input",
  "textarea",
  "select",
  `[${INLINE_ATTR}]`,
  // The Settings page's sample chips are this plugin's own rendering of a
  // path, shown for what the settings do; the prose layer must not chip them.
  "[data-flm-settings-page]"
].join(", ");
var DRESSING = ".,;:!?)]}>\"'`\uFF0C\u3001\u3002\uFF0E\uFF1B\uFF1A\uFF01\uFF1F\uFF09\u3011\u300B\u300D\u300F\u201D\u2019";
var PATH_CHARS = "[^\\s`*'\"<>[\\](){}|,;:!?\uFF0C\u3001\u3002\uFF0E\uFF1B\uFF1A\uFF01\uFF1F\uFF09\u3011\u300B\u300D\u300F\u201D\u2019\u201C\u2018\uFF08\u300A\u3010\u300C\u300E]";
var ABSOLUTE = new RegExp(`(?:/|~/)${PATH_CHARS}+`, "gu");
var RELATIVE = new RegExp(`${PATH_CHARS}+/${PATH_CHARS}+`, "gu");
var BEFORE_OK = /[\s`'"(\[{<“‘（《【「『]/u;
var RELATIVE_EXTENSION = /\.[A-Za-z0-9]{1,8}$/u;
var ASKING_LIMIT = 4;
function relativeAdmissible(token) {
  return RELATIVE_EXTENSION.test(token);
}
function undressed(token) {
  let end = token.length;
  while (end > 0 && DRESSING.includes(token[end - 1]) === true) end -= 1;
  return token.slice(0, end);
}
function outOfScope(token) {
  return /^[a-z][a-z0-9+.-]*:/iu.test(token);
}
function extractPathCandidates(text) {
  const found = [];
  const take = (pattern, relative) => {
    pattern.lastIndex = 0;
    for (let match = pattern.exec(text); match !== null; match = pattern.exec(text)) {
      const previous = match.index > 0 ? text[match.index - 1] : void 0;
      if (previous !== void 0 && !BEFORE_OK.test(previous)) continue;
      const raw = match[0];
      const lead = raw.length - raw.trimStart().length;
      const token = undressed(raw);
      if (token.length < 3) continue;
      if (outOfScope(token)) continue;
      if (relative && !relativeAdmissible(token)) continue;
      if (!relative && !/^[/~]/u.test(token)) continue;
      if (!relative && token.startsWith("/") && (token.match(/\//gu)?.length ?? 0) < 2) continue;
      const start = match.index + lead + raw.trimStart().indexOf(token);
      found.push({ token, start, end: start + token.length });
    }
  };
  take(ABSOLUTE, false);
  const claimed2 = found.map((candidate) => [candidate.start, candidate.end]);
  const absolutes = found.length;
  take(RELATIVE, true);
  const relatives = found.slice(absolutes).filter((candidate) => !claimed2.some(([start, end]) => candidate.start >= start && candidate.end <= end));
  return [...found.slice(0, absolutes), ...relatives];
}
function officialChipClass() {
  if (typeof document === "undefined" || document.body === null) return void 0;
  for (const selector of ["code > button[title]", 'button[data-ref-chip="file"]', 'button[class*="fileMention"]']) {
    const dressed = document.querySelector(selector)?.getAttribute("class") ?? void 0;
    if (dressed !== void 0 && dressed !== "") return dressed;
  }
  return void 0;
}
function attachInlinePathChips(options) {
  const known = /* @__PURE__ */ new Map();
  const asking = /* @__PURE__ */ new Map();
  const pending = /* @__PURE__ */ new Set();
  const waiting = [];
  let askingNow = 0;
  let frame = null;
  let disposed = false;
  let toolBodies = false;
  const inSlot = (task) => new Promise((resolve, reject) => {
    const run = () => {
      askingNow += 1;
      task().then(resolve, reject).finally(() => {
        askingNow -= 1;
        waiting.shift()?.();
      });
    };
    if (askingNow < ASKING_LIMIT) run();
    else waiting.push(run);
  });
  const ask = (token, sessionId) => {
    const cached = known.get(token);
    if (cached !== void 0) return Promise.resolve(cached);
    let answer = asking.get(token);
    if (answer === void 0) {
      answer = inSlot(() => disposed ? Promise.resolve(null) : options.stat(token, sessionId)).then((value) => {
        known.set(token, value);
        asking.delete(token);
        return value;
      }).catch(() => {
        known.set(token, null);
        asking.delete(token);
        return null;
      });
      asking.set(token, answer);
    }
    return answer;
  };
  const wrap = (node, start, end, token, resolved, sessionId) => {
    const value = node.nodeValue ?? "";
    if (value.slice(start, end) !== token) return;
    if (!node.isConnected) return;
    if (!toolBodies && inToolBody(node.parentElement)) return;
    const tail = node.splitText(end);
    const middle = node.splitText(start);
    const chip = node.ownerDocument.createElement("button");
    chip.type = "button";
    const dressed = officialChipClass();
    if (dressed !== void 0) chip.className = dressed;
    chip.setAttribute(INLINE_ATTR, "");
    chip.setAttribute(INLINE_TOKEN_ATTR, token);
    chip.setAttribute(INLINE_KIND_ATTR, resolved.isDirectory ? "dir" : "file");
    chip.setAttribute(FULL_PATH_ATTR, resolved.path);
    chip.title = resolved.path;
    chip.setAttribute("aria-label", resolved.path);
    chip.addEventListener("click", () => {
      options.open(resolved.path, resolved.isDirectory, sessionId);
    });
    middle.replaceWith(chip);
    chip.append(middle);
    void tail;
  };
  const unwrapExcluded = () => {
    if (typeof document === "undefined") return;
    for (const chip of document.querySelectorAll(`[${INLINE_ATTR}]`)) {
      if (!inToolBody(chip)) continue;
      chip.replaceWith(chip.ownerDocument.createTextNode(chip.getAttribute(INLINE_TOKEN_ATTR) ?? chipTextOf(chip)));
    }
  };
  const admissible = (element) => element.closest(EXCLUDED) === null && (toolBodies || !inToolBody(element));
  const process = (root) => {
    const start = isElement3(root) ? root : root.parentElement;
    if (start === null || start === void 0) return;
    if (!admissible(start)) return;
    const walker = start.ownerDocument.createTreeWalker(start, SHOW_TEXT);
    const nodes = [];
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
      const value = node.nodeValue ?? "";
      if (!value.includes("/")) continue;
      const parent = node.parentElement;
      if (parent === null) continue;
      if (!admissible(parent)) continue;
      nodes.push(node);
    }
    for (const node of nodes) {
      const sessionId = sessionOf(node) ?? options.session?.(node);
      for (const candidate of extractPathCandidates(node.nodeValue ?? "")) {
        void ask(candidate.token, sessionId).then((answer) => {
          if (disposed || answer === null) return;
          wrap(node, candidate.start, candidate.end, candidate.token, answer, sessionId);
        });
      }
    }
  };
  const flush = () => {
    frame = null;
    if (disposed) return;
    const regions = [...pending];
    pending.clear();
    for (const node of regions) process(node);
  };
  const schedule = (node) => {
    pending.add(node);
    if (frame !== null) return;
    if (typeof requestAnimationFrame === "function") frame = requestAnimationFrame(flush);
    else if (typeof setTimeout === "function") frame = setTimeout(flush, 0);
  };
  const scan = () => {
    if (typeof document === "undefined" || document.body === null) return;
    for (const root of document.querySelectorAll("[data-chat-flow], #root")) process(root);
  };
  const observer = typeof MutationObserver === "function" ? new MutationObserver((records) => {
    for (const record of records) schedule(record.target);
  }) : null;
  observer?.observe(document.body, { childList: true, subtree: true, characterData: true });
  scan();
  return {
    scan,
    configure: (next) => {
      const wasAdmitted = toolBodies;
      toolBodies = next.toolBodies;
      if (wasAdmitted && !toolBodies) unwrapExcluded();
      else if (!wasAdmitted && toolBodies) scan();
    },
    dispose: () => {
      disposed = true;
      observer?.disconnect();
      if (frame !== null) {
        if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(frame);
        else clearTimeout(frame);
        frame = null;
      }
    }
  };
}
function isElement3(node) {
  if (node === null || node === void 0) return false;
  const candidate = node;
  return typeof candidate.matches === "function" && typeof candidate.querySelectorAll === "function";
}

// src/client/icons.ts
var import_react = require("react");
var import_client = require("react-dom/client");
var import_react_dom = require("react-dom");
var primitives = __toESM(require("@deepseek-ai/dsh-client-ui-primitives"), 1);
var RENDER_SIZE = 16;
var MONO_ICONS = {
  folder: ["IconFolderCloseRegular", "IconFolderClose16"],
  code: ["IconCodeOutlineRegular", "IconCodeOutline16"],
  data: ["IconDatabaseOutlineRegular", "IconDatabaseOutline16"],
  document: ["IconListPenOutlineRegular", "IconListPenOutline16"]
};
var LINK_ICONS = ["IconLinkOutlineRegular", "IconLinkOutline16"];
var SKILL_ICONS = ["IconSkillOutlineRegular", "IconSkillOutline16"];
var CODE_SUFFIXES = /* @__PURE__ */ new Set([
  "ts",
  "tsx",
  "mts",
  "cts",
  "js",
  "jsx",
  "mjs",
  "cjs",
  "py",
  "rb",
  "go",
  "rs",
  "java",
  "kt",
  "kts",
  "swift",
  "c",
  "h",
  "cc",
  "cpp",
  "cxx",
  "hpp",
  "hh",
  "cs",
  "fs",
  "php",
  "pl",
  "lua",
  "r",
  "scala",
  "dart",
  "clj",
  "ex",
  "exs",
  "erl",
  "hs",
  "ml",
  "mli",
  "nim",
  "zig",
  "v",
  "d",
  "proto",
  "gradle",
  "cmake",
  "mk",
  "sh",
  "bash",
  "zsh",
  "fish",
  "ps1",
  "psm1",
  "cmd",
  "bat",
  "sql",
  "graphql",
  "gql",
  "prisma",
  "vue",
  "svelte",
  "astro",
  "html",
  "htm",
  "xml",
  "xsl",
  "xslt",
  "css",
  "scss",
  "sass",
  "less"
]);
var DATA_SUFFIXES = /* @__PURE__ */ new Set([
  "json",
  "jsonc",
  "json5",
  "yaml",
  "yml",
  "toml",
  "ini",
  "cfg",
  "conf",
  "env",
  "csv",
  "tsv",
  "plist",
  "properties",
  "lock",
  "nix",
  "tf",
  "hcl",
  "service"
]);
function suffixOf(path) {
  const base = path.replace(/[/\\]+$/u, "").split(/[\\/]/u).pop() ?? "";
  const dot = base.lastIndexOf(".");
  return dot < 0 ? "" : base.slice(dot + 1).toLowerCase();
}
function monoCategoryOf(path, directory) {
  if (directory) return "folder";
  const suffix = suffixOf(path);
  if (CODE_SUFFIXES.has(suffix)) return "code";
  if (DATA_SUFFIXES.has(suffix)) return "data";
  return "document";
}
var monoIconOf = (category) => iconNamed(MONO_ICONS[category]);
var linkIconOf = () => iconNamed(LINK_ICONS);
function iconNamed(names) {
  for (const name of names) {
    const candidate = Reflect.get(primitives, name);
    if (typeof candidate === "function") return candidate;
  }
  return void 0;
}
var instanceCounter = 0;
var IconFactory = class {
  cache = /* @__PURE__ */ new Map();
  holder = null;
  root = null;
  /**
   * Markup for one piece of artwork, built once and shared by every later chip.
   *
   * The root is reused, so its holder still shows the artwork rendered before.
   * That is harmless while every render takes effect at once, but `flushSync`
   * does nothing while React itself is rendering — a caller on the render path
   * would read that earlier artwork and cache it under this key, and every
   * later chip of this category would show the wrong picture. Clearing the
   * holder first tells the two apart: a clear that did not take effect means
   * the render that follows would not either, so nothing is cached and the
   * caller asks again from outside a render.
   * @param key - the cache key: the artwork style and what it was drawn for.
   * @param draw - renders the artwork into the detached root.
   * @returns the markup, or undefined when no glyph can be built right now.
   */
  render(key, draw) {
    const cached = this.cache.get(key);
    if (cached !== void 0) return cached;
    this.holder ??= document.createElement("div");
    this.root ??= (0, import_client.createRoot)(this.holder);
    try {
      (0, import_react_dom.flushSync)(() => {
        this.root?.render(null);
      });
      if (this.holder.innerHTML !== "") return void 0;
      (0, import_react_dom.flushSync)(() => {
        this.root?.render(draw());
      });
    } catch {
      return void 0;
    }
    const markup = this.holder.innerHTML;
    if (markup === "") return void 0;
    this.cache.set(key, markup);
    return markup;
  }
  /**
   * The artwork that draws one chip's glyph.
   * @param path - file path the glyph is chosen for.
   * @param style - the artwork to draw.
   * @param directory - whether the chip names a directory.
   * @returns the artwork, or undefined when the style has no glyph or the
   * shell ships no primitive for it.
   */
  artworkFor(path, style, directory) {
    if (style === "none") return void 0;
    if (!directory && isSkillFile(path)) {
      const Icon = iconNamed(SKILL_ICONS);
      if (Icon !== void 0) return { key: "skill", draw: () => (0, import_react.createElement)(Icon, { size: RENDER_SIZE }) };
    }
    if (style === "mono") {
      const category = monoCategoryOf(path, directory);
      const Icon = monoIconOf(category);
      if (Icon === void 0) return void 0;
      return { key: `mono:${category}`, draw: () => (0, import_react.createElement)(Icon, { size: RENDER_SIZE }) };
    }
    const FileTypeIcon2 = primitives.FileTypeIcon;
    if (typeof FileTypeIcon2 !== "function") return void 0;
    if (directory) {
      return { key: "dsh:folder", draw: () => (0, import_react.createElement)(FileTypeIcon2, { kind: "folder", size: RENDER_SIZE }) };
    }
    let type;
    try {
      type = primitives.classifyFileType(path);
    } catch {
      return void 0;
    }
    return { key: `dsh:${type}`, draw: () => (0, import_react.createElement)(FileTypeIcon2, { path, size: RENDER_SIZE }) };
  }
  /**
   * Build one glyph element whose ids are unique to this instance.
   * @param path - file path the glyph is chosen for.
   * @param style - the artwork to draw.
   * @param directory - whether the chip names a directory.
   * @returns the element, or null when no glyph can be built.
   */
  elementFor(path, style, directory) {
    const artwork = this.artworkFor(path, style, directory);
    if (artwork === void 0) return null;
    const markup = this.render(artwork.key, artwork.draw);
    if (markup === void 0) return null;
    const holder = document.createElement("div");
    instanceCounter += 1;
    holder.innerHTML = scopeIconIds(markup, instanceCounter);
    const element = holder.firstElementChild;
    if (element === null) return null;
    element.setAttribute(ICON_ATTR, "");
    return element;
  }
  /**
   * The React node that draws one glyph, for a surface React itself renders.
   *
   * It is the same node the DOM layers render into their detached root, so the
   * two cannot drift apart; React gives its ids their own scope here, so there
   * is no markup to unscope.
   * @param path - file path the glyph is chosen for.
   * @param style - the artwork to draw.
   * @param directory - whether the chip names a directory.
   * @returns the node, or undefined when that artwork is unavailable.
   */
  nodeFor(path, style, directory) {
    return this.artworkFor(path, style, directory)?.draw();
  }
};
function createIconFactory() {
  const factory = new IconFactory();
  return {
    elementFor: (path, style, directory) => factory.elementFor(path, style, directory),
    nodeFor: (path, style, directory) => factory.nodeFor(path, style, directory)
  };
}

// src/client/FileLinkMenu.tsx
var import_react2 = require("react");
var import_react_dom2 = require("react-dom");
var import_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");
var import_jsx_runtime = require("react/jsx-runtime");
var OPEN_WITH = "file.openWith";
var OPEN_WITH_PREFIX = `${OPEN_WITH}.`;
var APP_LABEL_KEYS = {
  vscode: "app.vscode",
  vscodeinsiders: "app.vscodeinsiders",
  cursor: "app.cursor",
  zed: "app.zed",
  windsurf: "app.windsurf",
  sublimetext: "app.sublimetext",
  xcode: "app.xcode",
  ghostty: "app.ghostty",
  iterm: "app.iterm",
  warp: "app.warp",
  kitty: "app.kitty",
  terminal: "app.terminal"
};
var ERROR_KEYS = {
  "copy-failed": "error.copy",
  "network": "error.fetch",
  "invalid-path": "error.badRequest",
  "bad-request": "error.badRequest",
  "outside-workspace": "error.outsideWorkspace",
  "missing": "error.missing",
  "no-workspace": "error.noWorkspace",
  "unknown-attachment": "error.unknownAttachment",
  "no-attachment-store": "error.noAttachmentStore",
  "not-a-file": "error.notAFile",
  "too-large": "error.tooLarge",
  "unsupported-platform": "error.unsupported",
  "unknown-app": "error.unknownApp",
  "invalid-url": "error.invalidUrl",
  "private-address": "error.privateAddress",
  "unresolved-host": "error.unresolvedHost",
  "fetch-failed": "error.fetch",
  "bad-response": "error.fetch",
  "too-many-redirects": "error.fetch"
};
function revealKey(caps) {
  if (caps?.fileManager === "explorer") return "file.revealExplorer";
  if (caps?.fileManager === "directory") return "file.revealDirectory";
  return "file.revealFinder";
}
function errorKey(code) {
  const mapped = ERROR_KEYS[code];
  if (mapped !== void 0) return mapped;
  return code.startsWith("remote-") ? "error.remote" : "error.generic";
}
function menuItems(target, caps, t, canPreview) {
  if (target.kind === "link") {
    const rows2 = [{ id: "link.openTab", label: t("link.openTab") }];
    if (caps?.openUrl === true) rows2.push({ id: "link.openExternal", label: t("link.openExternal") });
    rows2.push({ type: "separator", id: "link.separator" });
    rows2.push({ id: "link.copy", label: t("link.copy") });
    if (caps?.saveLink === true) rows2.push({ id: "link.saveAs", label: t("link.saveAs") });
    return rows2;
  }
  const apps = (caps?.apps ?? []).filter((id) => APP_LABEL_KEYS[id] !== void 0);
  const rows = [];
  if (canPreview) rows.push({ id: "file.preview", label: t("file.preview") });
  rows.push({ id: "file.open", label: t("file.open") });
  if (apps.includes("vscode")) rows.push({ id: "file.openInVscode", label: t("file.openInVscode") });
  if (apps.length > 0) {
    rows.push({
      id: OPEN_WITH,
      label: t("file.openWith"),
      submenu: apps.map((id) => ({ id: `${OPEN_WITH_PREFIX}${id}`, label: t(APP_LABEL_KEYS[id]) }))
    });
  }
  rows.push({ type: "separator", id: "file.separator.primary" });
  if (caps?.saveAs === true) rows.push({ id: "file.saveAs", label: t("file.saveAs") });
  rows.push({ id: "file.copyPath", label: t("file.copyPath") });
  if (caps?.desktop === true) {
    rows.push({ type: "separator", id: "file.separator.host" });
    rows.push({ id: "file.reveal", label: t(revealKey(caps)) });
  }
  return rows;
}
var MenuBoundary = class extends import_react2.Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error, info) {
    console.error("[dsh-file-link-menu] menu render failed; the built-in menus are untouched", error, info.componentStack);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
};
var claimed = /* @__PURE__ */ new WeakSet();
function FileLinkMenuSurface({ sessionId, controller, pickDirectory, previewFile, openMenu, hasSharedMenu, t }) {
  const [state, setState] = (0, import_react2.useState)(null);
  const [caps, setCaps] = (0, import_react2.useState)(controller.known);
  const [toast, setToast] = (0, import_react2.useState)(null);
  const occurrenceRef = (0, import_react2.useRef)(0);
  (0, import_react2.useEffect)(() => {
    let live = true;
    void controller.loadCaps().then((loaded) => {
      if (live) setCaps(loaded);
    });
    return () => {
      live = false;
    };
  }, [controller]);
  (0, import_react2.useEffect)(() => {
    const answer = (event, target) => {
      claimed.add(event);
      event.preventDefault();
      event.stopPropagation();
      const session = sessionOf(event.target) ?? sessionId;
      const point = menuPointOf(event);
      if (openMenu !== void 0 && openMenu(target, point, session) !== false) {
        return;
      }
      occurrenceRef.current += 1;
      setState({
        occurrence: occurrenceRef.current,
        target,
        point,
        rect: new DOMRect(point.x, point.y, 0, 0),
        sessionId: session
      });
    };
    const onCapture = (event) => {
      if (event.defaultPrevented || event.button !== 2 || claimed.has(event)) return;
      const sharedActive = hasSharedMenu !== void 0 ? hasSharedMenu() : openMenu !== void 0;
      if (sharedActive) {
        const attachment = attachmentTargetOf(event.target);
        if (attachment !== void 0) answer(event, attachment);
        return;
      }
      const selection = globalThis.getSelection?.()?.toString() ?? "";
      const target = detectTarget(event.target, selection);
      if (target === void 0) return;
      answer(event, target);
    };
    const onBubble = (event) => {
      if (event.defaultPrevented || event.button !== 2 || claimed.has(event)) return;
      const sharedActive = hasSharedMenu !== void 0 ? hasSharedMenu() : openMenu !== void 0;
      if (!sharedActive) return;
      const selection = globalThis.getSelection?.()?.toString() ?? "";
      const target = detectTarget(event.target, selection);
      if (target === void 0) return;
      answer(event, target);
    };
    document.addEventListener("contextmenu", onCapture, true);
    document.addEventListener("contextmenu", onBubble, false);
    return () => {
      document.removeEventListener("contextmenu", onCapture, true);
      document.removeEventListener("contextmenu", onBubble, false);
    };
  }, [openMenu, hasSharedMenu, sessionId]);
  const items = (0, import_react2.useMemo)(
    () => state === null ? [] : menuItems(state.target, caps, t, previewFile !== void 0),
    [state, caps, previewFile, t]
  );
  const close = (0, import_react2.useCallback)(() => {
    setState(null);
  }, []);
  const anchorRect = (0, import_react2.useCallback)(() => state?.rect ?? null, [state]);
  const fail = (0, import_react2.useCallback)((id, error) => {
    const code = error instanceof MenuActionError ? error.code : "generic";
    console.warn(`[dsh-file-link-menu] ${id} failed: ${code}`);
    setToast(t(errorKey(code)));
  }, [t]);
  const pathOf3 = (0, import_react2.useCallback)(
    async (target) => {
      if (target.kind === "file") return target.path;
      return (await controller.attachmentPath(target.name)).path;
    },
    [controller]
  );
  const showAttachment = (0, import_react2.useCallback)((path, session) => {
    if (previewFile !== void 0) {
      try {
        previewFile(path);
        return;
      } catch (error) {
        console.warn("[dsh-file-link-menu] sidebar preview refused the file; opening it with the Host", error);
      }
    }
    void controller.open(session, path).catch((error) => {
      fail("attachment.preview", error);
    });
  }, [previewFile, controller, fail]);
  (0, import_react2.useEffect)(() => {
    const onClick = (event) => {
      if (event.defaultPrevented || event.button !== 0 || claimed.has(event)) return;
      const node = event.target;
      const target = attachmentTargetOf(node);
      if (target?.kind !== "attachment") return;
      const pressed = node?.closest("button");
      if (pressed != null && pressed.getAttribute("data-ref-chip") === null) return;
      claimed.add(event);
      event.preventDefault();
      event.stopPropagation();
      const session = sessionOf(node) ?? sessionId;
      void controller.attachmentPath(target.name).then(
        (found) => {
          showAttachment(found.path, session);
        },
        (error) => {
          fail("attachment.preview", error);
        }
      );
    };
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
    };
  }, [controller, showAttachment, fail, sessionId]);
  const saveTo = (0, import_react2.useCallback)((id, action, fallback) => {
    if (pickDirectory === void 0) {
      fallback();
      setToast(t("action.saveStarted"));
      return;
    }
    void pickDirectory().then(
      (directory) => {
        if (directory === null || directory === "") {
          setToast(t("action.saveCancelled"));
          return;
        }
        void action(directory).then(
          (saved) => {
            setToast(t("action.saved", { path: saved }));
          },
          (error) => {
            fail(id, error);
          }
        );
      },
      (error) => {
        fail(id, error);
      }
    );
  }, [pickDirectory, fail, t]);
  const run = (0, import_react2.useCallback)((id) => {
    if (state === null) return;
    const { target } = state;
    const sessionId2 = state.sessionId;
    setState(null);
    const report = (promise, done) => {
      void promise.then(
        () => {
          if (done !== void 0) setToast(t(done));
        },
        (error) => {
          const code = error instanceof MenuActionError ? error.code : "generic";
          console.warn(`[dsh-file-link-menu] ${id} failed: ${code}`);
          setToast(t(errorKey(code)));
        }
      );
    };
    try {
      if (target.kind === "link") {
        if (id === "link.openTab") {
          globalThis.open(target.url, "_blank", "noopener,noreferrer");
          return;
        }
        if (id === "link.openExternal") {
          report(controller.openUrl(target.url));
          return;
        }
        if (id === "link.copy") {
          report(controller.copyText(target.url), "action.copied");
          return;
        }
        if (id === "link.saveAs") {
          saveTo("link.saveAs", (directory) => controller.saveLinkAs(target.url, directory), () => {
            controller.downloadLink(target.url);
          });
          return;
        }
        return;
      }
      const file = target;
      const withPath = (use) => {
        void pathOf3(file).then(use, (error) => {
          fail(id, error);
        });
      };
      if (id === "file.preview") {
        withPath((path) => {
          try {
            previewFile?.(path);
          } catch (error) {
            console.warn("[dsh-file-link-menu] sidebar preview refused the file; opening it with the Host", error);
            void controller.open(sessionId2, path).catch((openError) => {
              fail(id, openError);
            });
          }
        });
        return;
      }
      if (id === "file.open") {
        withPath((path) => {
          report(controller.open(sessionId2, path));
        });
        return;
      }
      if (id === "file.openInVscode") {
        withPath((path) => {
          report(controller.openWith(sessionId2, path, "vscode", file.kind === "file" ? file.line : void 0));
        });
        return;
      }
      if (id === "file.copyPath") {
        withPath((path) => {
          report(controller.copyText(path), "action.copied");
        });
        return;
      }
      if (id === "file.saveAs") {
        withPath((path) => {
          saveTo("file.saveAs", (directory) => controller.saveAs(sessionId2, path, directory), () => {
            controller.download(sessionId2, path);
          });
        });
        return;
      }
      if (id === "file.reveal") {
        withPath((path) => {
          report(controller.reveal(sessionId2, path));
        });
        return;
      }
      if (id.startsWith(OPEN_WITH_PREFIX)) {
        const app = id.slice(OPEN_WITH_PREFIX.length);
        withPath((path) => {
          report(controller.openWith(sessionId2, path, app, file.kind === "file" ? file.line : void 0));
        });
      }
    } catch (error) {
      setToast(t(errorKey(error instanceof MenuActionError ? error.code : "generic")));
    }
  }, [state, controller, saveTo, pathOf3, previewFile, fail, t]);
  const menuNode = /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MenuBoundary, { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    import_dsh_client_ui_primitives.Menu,
    {
      open: state !== null,
      anchor: state === null ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { "data-dsh-file-link-menu-anchor": true, hidden: true }) : null,
      items,
      onSelect: run,
      onClose: close,
      portal: true,
      contextual: true,
      selection: "fill",
      autoFocus: true,
      anchorPoint: state?.point,
      getAnchorRect: anchorRect
    },
    state?.occurrence ?? 0
  ) });
  const renderedMenu = state !== null && typeof document !== "undefined" && document.body !== null ? (0, import_react_dom2.createPortal)(menuNode, document.body) : menuNode;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
    renderedMenu,
    toast !== null && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Toast, { text: toast, onDone: () => {
      setToast(null);
    } })
  ] });
}

// src/client/config-forms.ts
var SETTINGS_SECTION = "settings.section";
var SETTINGS_SECTION_ICON = "settings.section.icon";

// src/client/SettingsPage.tsx
var import_react3 = require("react");
var import_dsh_client_ui_primitives2 = require("@deepseek-ai/dsh-client-ui-primitives");

// src/client/preferences.ts
var DEFAULT_PREFERENCES = {
  iconStyle: "dsh",
  shortNames: true,
  toolBodies: false
};
var ICON_STYLES = ["dsh", "mono", "none"];
function iconStyleOf(value) {
  return typeof value === "string" && ICON_STYLES.includes(value) ? value : DEFAULT_PREFERENCES.iconStyle;
}
function preferencesOf(value) {
  const record = typeof value === "object" && value !== null ? value : {};
  return {
    iconStyle: iconStyleOf(record.iconStyle),
    shortNames: typeof record.shortNames === "boolean" ? record.shortNames : DEFAULT_PREFERENCES.shortNames,
    toolBodies: typeof record.toolBodies === "boolean" ? record.toolBodies : DEFAULT_PREFERENCES.toolBodies
  };
}
function samePreferences(left, right) {
  return left.iconStyle === right.iconStyle && left.shortNames === right.shortNames && left.toolBodies === right.toolBodies;
}

// src/client/settings.module.css
if (typeof document !== "undefined") {
  const style = document.createElement("style");
  style.dataset.pluginCss = "dsh-file-link-menu/settings";
  style.textContent = "/* This plugin's Settings page.\n   The rows are laid out like the shell's own settings rows (its font-size and\n   developer-tools rows): the same cell rhythm, the same hairline separator,\n   and the same title and description type, so the page reads as one of the\n   panel's own. Class names are rewritten by the build's CSS-modules step. */\n\n.dsh-flm-settings-page {\n  display: flex;\n  flex-direction: column;\n  width: 100%;\n}\n\n.dsh-flm-settings-row {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  padding: 16px 0;\n  border-bottom: 0.5px solid var(--dsw-alias-border-l2);\n}\n\n.dsh-flm-settings-rowText {\n  flex: 1;\n  min-width: 0;\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  padding-right: 48px;\n}\n\n/* Narrow settings panel: the 48px gutter separates the label from its control\n   across a wide row, and only squeezes the label here. */\n@media (max-width: 767px) {\n  html:not([data-windows-titlebar]):not([data-platform='darwin']) .dsh-flm-settings-rowText {\n    padding-right: 16px;\n  }\n}\n\n.dsh-flm-settings-title {\n  font-size: 14px;\n  font-weight: 400;\n  line-height: 22px;\n  color: var(--dsw-alias-label-primary);\n}\n\n.dsh-flm-settings-desc {\n  font-size: 12px;\n  font-weight: 400;\n  line-height: 18px;\n  color: var(--dsw-alias-label-tertiary);\n}\n\n/* A refused write, said once under the rows. */\n.dsh-flm-settings-alert {\n  padding: 8px 0 0;\n  font-size: 12px;\n  line-height: 18px;\n  color: var(--dsw-alias-state-error-primary);\n}\n\n/* Why the controls are locked when no write is in flight. */\n.dsh-flm-settings-note {\n  padding: 8px 0 0;\n  font-size: 12px;\n  line-height: 18px;\n  color: var(--dsw-alias-label-tertiary);\n}\n\n.dsh-flm-settings-preview {\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  padding: 16px 0;\n}\n\n/* The sample chips on the surface the shell puts a control on. */\n.dsh-flm-settings-previewLine {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: baseline;\n  gap: 4px 16px;\n  padding: 8px 14px;\n  border-radius: var(--dsw-radius-md);\n  background: var(--dsw-alias-bg-module-platform);\n  font-size: 13px;\n  line-height: 24px;\n  color: var(--dsw-alias-label-secondary);\n}\n\n/* The conversation's own path chip: the link colour, medium weight, and a\n   glyph seated on the middle of the line (the baseline alignment the chips'\n   own sheet records). */\n.dsh-flm-settings-chip {\n  display: inline-flex;\n  align-items: baseline;\n  max-width: 100%;\n  color: var(--dsw-alias-link);\n  font-weight: 500;\n}\n\n.dsh-flm-settings-chipGlyph {\n  flex: none;\n  align-self: center;\n  width: 1.15em;\n  height: 1.15em;\n  margin-right: 5px;\n}\n\n.dsh-flm-settings-chipGlyph svg {\n  display: block;\n  width: 100%;\n  height: 100%;\n}\n\n/* Stand-in for the shell's segmented control, on a shell without one. */\n.dsh-flm-settings-choice {\n  display: inline-flex;\n  align-items: center;\n  flex: none;\n  gap: 2px;\n  padding: 2px;\n  border-radius: var(--dsw-radius-md);\n  background: var(--dsw-alias-bg-module-platform);\n}\n\n.dsh-flm-settings-choiceButton {\n  height: 32px;\n  padding: 0 12px;\n  border: none;\n  border-radius: 10px;\n  background: transparent;\n  color: var(--dsw-alias-label-secondary);\n  font: inherit;\n  font-size: 14px;\n  line-height: 22px;\n  cursor: pointer;\n}\n\n.dsh-flm-settings-choiceButton[aria-pressed='true'] {\n  background: var(--dsw-alias-bg-layer-1);\n  color: var(--dsw-alias-label-primary);\n}\n\n.dsh-flm-settings-choiceButton:disabled {\n  cursor: default;\n  opacity: 0.6;\n}\n";
  document.head.appendChild(style);
}
var settings_default = { "page": "dsh-flm-settings-page", "row": "dsh-flm-settings-row", "rowText": "dsh-flm-settings-rowText", "title": "dsh-flm-settings-title", "desc": "dsh-flm-settings-desc", "alert": "dsh-flm-settings-alert", "note": "dsh-flm-settings-note", "preview": "dsh-flm-settings-preview", "previewLine": "dsh-flm-settings-previewLine", "chip": "dsh-flm-settings-chip", "chipGlyph": "dsh-flm-settings-chipGlyph", "choice": "dsh-flm-settings-choice", "choiceButton": "dsh-flm-settings-choiceButton" };

// src/client/SettingsPage.tsx
var import_jsx_runtime2 = require("react/jsx-runtime");
var ICON_STYLE_CONTROL = "dsh-file-link-menu-icon-style";
var SAMPLES = [
  { path: "src/client/SideChatView.tsx", directory: false },
  { path: "docs/\u6307\u5357.md", directory: false },
  { path: "plugins/dsh-file-link-menu", directory: true }
];
function ChoiceRow({ id, value, options, onChange, label, disabled, className }) {
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: className ?? settings_default.choice, role: "group", "aria-label": label, children: options.map((option) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
    "button",
    {
      type: "button",
      id: `${id}-${option.value}`,
      className: settings_default.choiceButton,
      "aria-pressed": option.value === value,
      disabled: disabled === true || option.disabled === true,
      title: option.title,
      onClick: () => {
        onChange(option.value);
      },
      children: option.label
    },
    option.value
  )) });
}
var FixedChoice = typeof import_dsh_client_ui_primitives2.SegmentedControl === "function" ? import_dsh_client_ui_primitives2.SegmentedControl : ChoiceRow;
function FileLinkMenuNavIcon({ size }) {
  const Icon = linkIconOf();
  return Icon === void 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Icon, { size });
}
function SampleChip({ path, directory, preferences, icons }) {
  const glyph = icons.nodeFor(path, preferences.iconStyle, directory);
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: settings_default.chip, "data-flm-settings-chip": preferences.iconStyle, children: [
    glyph === void 0 ? void 0 : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: settings_default.chipGlyph, children: glyph }),
    preferences.shortNames ? displayNameOf(path) : path,
    directory ? "/" : void 0
  ] });
}
function FileLinkMenuSettingsPage({ form, icons, t }) {
  const { preferences, state } = (0, import_react3.useSyncExternalStore)(form.subscribe, form.getSnapshot, form.getSnapshot);
  const [busy, setBusy] = (0, import_react3.useState)(false);
  const [failed, setFailed] = (0, import_react3.useState)(false);
  const write = (patch) => {
    setFailed(false);
    setBusy(true);
    void form.set(patch).catch(() => {
      setFailed(true);
    }).finally(() => {
      setBusy(false);
    });
  };
  const locked = busy || state !== "ready";
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: settings_default.page, "data-flm-settings-page": "", children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: settings_default.row, children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: settings_default.rowText, children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: settings_default.title, children: t("settings.iconStyle.title") }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: settings_default.desc, children: t("settings.iconStyle.desc") })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        FixedChoice,
        {
          id: ICON_STYLE_CONTROL,
          value: preferences.iconStyle,
          label: t("settings.iconStyle.title"),
          disabled: locked,
          onChange: (next) => {
            write({ iconStyle: iconStyleOf(next) });
          },
          options: [
            { value: "dsh", label: t("settings.iconStyle.dsh") },
            { value: "mono", label: t("settings.iconStyle.mono") },
            { value: "none", label: t("settings.iconStyle.none") }
          ]
        }
      )
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: settings_default.row, children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: settings_default.rowText, children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: settings_default.title, children: t("settings.shortNames.title") }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: settings_default.desc, children: t("settings.shortNames.desc") })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        import_dsh_client_ui_primitives2.Switch,
        {
          checked: preferences.shortNames,
          disabled: locked,
          label: t("settings.shortNames.title"),
          onChange: (next) => {
            write({ shortNames: next });
          }
        }
      )
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: settings_default.row, children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: settings_default.rowText, children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: settings_default.title, children: t("settings.toolBodies.title") }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: settings_default.desc, children: t("settings.toolBodies.desc") })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        import_dsh_client_ui_primitives2.Switch,
        {
          checked: preferences.toolBodies,
          disabled: locked,
          label: t("settings.toolBodies.title"),
          onChange: (next) => {
            write({ toolBodies: next });
          }
        }
      )
    ] }),
    failed ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: settings_default.alert, role: "alert", children: t("settings.failed") }) : void 0,
    state === "read-only" || state === "no-form" ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: settings_default.note, children: t("settings.readOnly") }) : void 0,
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: settings_default.preview, children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: settings_default.title, children: t("settings.preview.title") }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: settings_default.previewLine, children: SAMPLES.map((sample) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        SampleChip,
        {
          path: sample.path,
          directory: sample.directory,
          preferences,
          icons
        },
        sample.path
      )) })
    ] })
  ] });
}

// src/client/context-menu.ts
var FILE_TARGET = "file";
var URL_TARGET = "url";
var ATTACHMENT_TARGET = "dsh-file-link-menu/attachment";
function optionalService(ctx, key) {
  const reader = ctx.get;
  if (typeof reader === "function") {
    const value = reader.call(ctx, key);
    return typeof value === "object" && value !== null ? value : void 0;
  }
  try {
    const value = Reflect.get(ctx, key);
    return typeof value === "object" && value !== null ? value : void 0;
  } catch {
    return void 0;
  }
}
function whenService(ctx, key, attach) {
  let injector;
  try {
    injector = Reflect.get(ctx, "inject");
  } catch {
    injector = void 0;
  }
  if (typeof injector === "function") {
    ;
    injector.call(ctx, [key], (child) => {
      const service2 = optionalService(child, key);
      if (service2 !== void 0) attach(child, service2);
    });
    return;
  }
  const service = optionalService(ctx, key);
  if (service !== void 0) attach(ctx, service);
}

// src/client/menu.ts
var OPEN_WITH2 = "file.openWith";
var OPEN_WITH_PREFIX2 = `${OPEN_WITH2}.`;
var APP_LABEL_KEYS2 = {
  vscode: "app.vscode",
  vscodeinsiders: "app.vscodeinsiders",
  cursor: "app.cursor",
  zed: "app.zed",
  windsurf: "app.windsurf",
  sublimetext: "app.sublimetext",
  xcode: "app.xcode",
  ghostty: "app.ghostty",
  iterm: "app.iterm",
  warp: "app.warp",
  kitty: "app.kitty",
  terminal: "app.terminal"
};
var ERROR_KEYS2 = {
  "copy-failed": "error.copy",
  network: "error.fetch",
  "invalid-path": "error.badRequest",
  "bad-request": "error.badRequest",
  "outside-workspace": "error.outsideWorkspace",
  missing: "error.missing",
  "no-workspace": "error.noWorkspace",
  "unknown-attachment": "error.unknownAttachment",
  "no-attachment-store": "error.noAttachmentStore",
  "not-a-file": "error.notAFile",
  "too-large": "error.tooLarge",
  "unsupported-platform": "error.unsupported",
  "unknown-app": "error.unknownApp",
  "invalid-url": "error.invalidUrl",
  "private-address": "error.privateAddress",
  "unresolved-host": "error.unresolvedHost",
  "fetch-failed": "error.fetch",
  "bad-response": "error.fetch",
  "too-many-redirects": "error.fetch"
};
function revealKey2(caps) {
  if (caps?.fileManager === "explorer") return "file.revealExplorer";
  if (caps?.fileManager === "directory") return "file.revealDirectory";
  return "file.revealFinder";
}
function errorKey2(code) {
  const mapped = ERROR_KEYS2[code];
  if (mapped !== void 0) return mapped;
  return code.startsWith("remote-") ? "error.remote" : "error.generic";
}
function reportFailure(deps, code) {
  console.warn(`[dsh-file-link-menu] action failed: ${code}`);
  deps.notify(deps.t(errorKey2(code)), false);
}
async function attempt(deps, run, done) {
  try {
    await run();
    if (done !== void 0) deps.notify(deps.t(done), true);
  } catch (error) {
    reportFailure(deps, error instanceof MenuActionError ? error.code : "generic");
  }
}
async function saveInto(deps, action, fallback) {
  if (deps.pickDirectory === void 0) {
    fallback();
    deps.notify(deps.t("action.saveStarted"), true);
    return;
  }
  let directory;
  try {
    directory = await deps.pickDirectory();
  } catch (error) {
    reportFailure(deps, error instanceof MenuActionError ? error.code : "generic");
    return;
  }
  if (directory === null || directory === "") {
    deps.notify(deps.t("action.saveCancelled"), false);
    return;
  }
  try {
    const saved = await action(directory);
    deps.notify(deps.t("action.saved", { path: saved }), true);
  } catch (error) {
    reportFailure(deps, error instanceof MenuActionError ? error.code : "generic");
  }
}
async function pathOf2(deps, value) {
  if (value.path !== void 0) return value.path;
  if (value.name === void 0) throw new MenuActionError("invalid-path");
  return (await deps.controller.attachmentPath(value.name)).path;
}
function attachmentActions(deps, value) {
  const rows = [
    {
      id: "attachment.preview",
      label: deps.t("file.preview"),
      run: async () => {
        let path;
        try {
          path = await pathOf2(deps, value);
        } catch (error) {
          reportFailure(deps, error instanceof MenuActionError ? error.code : "generic");
          return;
        }
        try {
          deps.previewFile?.(path);
        } catch {
          await attempt(deps, () => deps.controller.open(value.sessionId, path));
        }
      }
    },
    {
      id: "attachment.open",
      label: deps.t("file.open"),
      run: () => attempt(deps, async () => {
        deps.controller.open(value.sessionId, await pathOf2(deps, value));
      })
    }
  ];
  return rows;
}
function fileActions(deps, value, caps) {
  const apps = (caps?.apps ?? []).filter((id) => APP_LABEL_KEYS2[id] !== void 0);
  const rows = [];
  const withPath = (id, use) => ({
    id,
    label: "",
    run: () => attempt(deps, async () => {
      await use(await pathOf2(deps, value));
    })
  });
  if (apps.includes("vscode")) {
    const row = withPath("file.openInVscode", (path) => deps.controller.openWith(value.sessionId, path, "vscode", value.line));
    rows.push({ ...row, label: deps.t("file.openInVscode") });
  }
  if (apps.length > 0) {
    rows.push({
      id: OPEN_WITH2,
      label: deps.t("file.openWith"),
      children: apps.map((id) => {
        const child = withPath(`${OPEN_WITH_PREFIX2}${id}`, (path) => deps.controller.openWith(value.sessionId, path, id, value.line));
        return { ...child, label: deps.t(APP_LABEL_KEYS2[id]) };
      })
    });
  }
  return rows;
}
function linkActions(deps, value, caps) {
  if (caps?.saveLink !== true) return [];
  return [{
    id: "link.saveAs",
    label: deps.t("link.saveAs"),
    separatorBefore: true,
    run: () => saveInto(
      deps,
      (directory) => deps.controller.saveLinkAs(value.url, directory),
      () => {
        deps.controller.downloadLink(value.url);
      }
    )
  }];
}
function attachmentFullActions(deps, value, caps) {
  const rows = [...attachmentActions(deps, value)];
  if (caps?.saveAs === true) {
    rows.push({
      id: "attachment.saveAs",
      label: deps.t("file.saveAs"),
      separatorBefore: true,
      run: () => saveInto(
        deps,
        async (directory) => deps.controller.saveAs(value.sessionId, await pathOf2(deps, value), directory),
        () => {
          void pathOf2(deps, value).then((path) => {
            deps.controller.download(value.sessionId, path);
          }, () => {
            reportFailure(deps, "generic");
          });
        }
      )
    });
  }
  rows.push({
    id: "attachment.copyPath",
    label: deps.t("file.copyPath"),
    run: () => attempt(deps, async () => {
      await deps.controller.copyText(await pathOf2(deps, value));
    }, "action.copied")
  });
  if (caps?.desktop === true) {
    rows.push({
      id: "attachment.reveal",
      label: deps.t(revealKey2(caps)),
      separatorBefore: true,
      run: () => attempt(deps, async () => {
        await deps.controller.reveal(value.sessionId, await pathOf2(deps, value));
      })
    });
  }
  return rows;
}
function menuRequestOf(target, sessionId) {
  if (target.kind === "link") return { kind: URL_TARGET, value: { sessionId, url: target.url } };
  if (target.kind === "attachment") return { kind: ATTACHMENT_TARGET, value: { sessionId, name: target.name } };
  const value = target.line === void 0 ? { sessionId, path: target.path } : { sessionId, path: target.path, line: target.line };
  return { kind: FILE_TARGET, value };
}

// src/client/locales.ts
var NS = "dsh.fileLinkMenu";
var zh = {
  "chip.skill": "{name} \u6280\u80FD",
  "file.preview": "\u5728\u4FA7\u8FB9\u680F\u6253\u5F00",
  "file.open": "\u6253\u5F00\u6587\u4EF6",
  "file.openWith": "\u6253\u5F00\u65B9\u5F0F",
  "file.openInVscode": "\u5728 VS Code \u4E2D\u6253\u5F00\uFF08\u8FDC\u7A0B\u4F1A\u8BDD\u6253\u5F00\u8FDC\u7A0B\u76EE\u5F55\uFF09",
  "file.saveAs": "\u53E6\u5B58\u4E3A\u2026",
  "file.copyPath": "\u590D\u5236\u6587\u4EF6\u8DEF\u5F84",
  "file.revealFinder": "\u5728\u8BBF\u8FBE\u4E2D\u663E\u793A",
  "file.revealExplorer": "\u5728\u6587\u4EF6\u8D44\u6E90\u7BA1\u7406\u5668\u4E2D\u663E\u793A",
  "file.revealDirectory": "\u6253\u5F00\u6240\u5728\u6587\u4EF6\u5939",
  "link.openTab": "\u5728\u65B0\u6807\u7B7E\u9875\u4E2D\u6253\u5F00",
  "link.openExternal": "\u5728\u5916\u90E8\u6D4F\u89C8\u5668\u4E2D\u6253\u5F00",
  "link.copy": "\u590D\u5236\u94FE\u63A5",
  "link.saveAs": "\u94FE\u63A5\u53E6\u5B58\u4E3A\u2026",
  "action.copied": "\u5DF2\u590D\u5236\u5230\u526A\u8D34\u677F",
  "action.saveStarted": "\u5DF2\u5F00\u59CB\u4E0B\u8F7D",
  "action.saved": "\u5DF2\u4FDD\u5B58\u5230 {path}",
  "action.saveCancelled": "\u5DF2\u53D6\u6D88\u4FDD\u5B58",
  "error.copy": "\u590D\u5236\u5931\u8D25\uFF0C\u8BF7\u624B\u52A8\u590D\u5236\u3002",
  "error.open": "\u6253\u5F00\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002",
  "error.reveal": "\u65E0\u6CD5\u5728\u6587\u4EF6\u7BA1\u7406\u5668\u4E2D\u663E\u793A\u3002",
  "error.missing": "\u6587\u4EF6\u4E0D\u5B58\u5728\u6216\u5DF2\u88AB\u79FB\u52A8\u3002",
  "error.outsideWorkspace": "\u8BE5\u6587\u4EF6\u4E0D\u5728\u5F53\u524D\u4F1A\u8BDD\u7684\u5DE5\u4F5C\u533A\u5185\uFF0C\u5DF2\u62D2\u7EDD\u64CD\u4F5C\u3002",
  "error.noWorkspace": "\u8FD9\u4E2A\u4F1A\u8BDD\u6CA1\u6709\u5DE5\u4F5C\u533A\u76EE\u5F55\u3002",
  "error.notAFile": "\u8FD9\u662F\u4E00\u4E2A\u76EE\u5F55\uFF0C\u4E0D\u80FD\u53E6\u5B58\u4E3A\u6587\u4EF6\u3002",
  "error.tooLarge": "\u6587\u4EF6\u592A\u5927\uFF0C\u65E0\u6CD5\u53E6\u5B58\u3002",
  "error.noDirectory": "\u76EE\u6807\u76EE\u5F55\u4E0D\u5B58\u5728\u6216\u4E0D\u53EF\u5199\u3002",
  "error.saveFailed": "\u5199\u5165\u76EE\u6807\u6587\u4EF6\u5931\u8D25\u3002",
  "error.unsupported": "\u5F53\u524D\u5E73\u53F0\u4E0D\u652F\u6301\u8FD9\u4E2A\u64CD\u4F5C\u3002",
  "error.unknownApp": "\u8FD9\u4E2A\u5E94\u7528\u5DF2\u4E0D\u53EF\u7528\uFF0C\u8BF7\u5237\u65B0\u9875\u9762\u3002",
  "error.invalidUrl": "\u94FE\u63A5\u65E0\u6548\uFF0C\u53EA\u652F\u6301 http \u548C https\u3002",
  "error.privateAddress": "\u51FA\u4E8E\u5B89\u5168\u8003\u8651\uFF0C\u5DF2\u62D2\u7EDD\u8BBF\u95EE\u5185\u7F51\u5730\u5740\u3002",
  "error.unresolvedHost": "\u65E0\u6CD5\u89E3\u6790\u8BE5\u94FE\u63A5\u7684\u57DF\u540D\u3002",
  "error.remote": "\u8FDC\u7AEF\u62D2\u7EDD\u4E86\u4E0B\u8F7D\u8BF7\u6C42\u3002",
  "error.fetch": "\u94FE\u63A5\u4E0B\u8F7D\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002",
  "error.badRequest": "\u8BF7\u6C42\u65E0\u6548\uFF0C\u8BF7\u5237\u65B0\u9875\u9762\u540E\u91CD\u8BD5\u3002",
  "error.unknownAttachment": "\u627E\u4E0D\u5230\u8FD9\u4E2A\u9644\u4EF6\uFF0C\u5B83\u53EF\u80FD\u5DF2\u88AB\u79FB\u9664\u3002",
  "error.noAttachmentStore": "\u8FD9\u4E2A\u90E8\u7F72\u6CA1\u6709\u4FDD\u5B58\u9644\u4EF6\u7684\u76EE\u5F55\u3002",
  "error.generic": "\u64CD\u4F5C\u672A\u5B8C\u6210\uFF0C\u8BF7\u91CD\u8BD5\u3002",
  "app.vscode": "VS Code",
  "app.vscodeinsiders": "VS Code Insiders",
  "app.cursor": "Cursor",
  "app.zed": "Zed",
  "app.windsurf": "Windsurf",
  "app.sublimetext": "Sublime Text",
  "app.xcode": "Xcode",
  "app.ghostty": "Ghostty",
  "app.iterm": "iTerm",
  "app.warp": "Warp",
  "app.kitty": "kitty",
  "app.terminal": "\u7EC8\u7AEF",
  "settings.nav": "\u6587\u4EF6\u94FE\u63A5\u83DC\u5355",
  "settings.iconStyle.title": "\u56FE\u6807\u98CE\u683C",
  "settings.iconStyle.desc": "\u8DEF\u5F84\u6807\u7B7E\u4E0A\u6587\u4EF6\u56FE\u6807\u7684\u753B\u6CD5\u3002",
  "settings.iconStyle.dsh": "DSH \u5F69\u8272",
  "settings.iconStyle.mono": "\u5355\u8272\u7EBF\u6761",
  "settings.iconStyle.none": "\u65E0\u56FE\u6807",
  "settings.shortNames.title": "\u53EA\u663E\u793A\u6587\u4EF6\u540D",
  "settings.shortNames.desc": "\u5F00\u542F\u540E\u8DEF\u5F84\u6807\u7B7E\u53EA\u663E\u793A\u6587\u4EF6\u540D\uFF0C\u5B8C\u6574\u8DEF\u5F84\u4FDD\u7559\u5728\u60AC\u505C\u63D0\u793A\u91CC\uFF1B\u5173\u95ED\u5219\u663E\u793A\u5B8C\u6574\u8DEF\u5F84\u3002",
  "settings.toolBodies.title": "\u5DE5\u5177\u53C2\u6570\u4E0E\u8F93\u51FA",
  "settings.toolBodies.desc": "\u9ED8\u8BA4\u53EA\u5904\u7406\u5DE5\u5177\u8C03\u7528\u7684\u63CF\u8FF0\u884C\uFF1B\u5F00\u542F\u540E\uFF0C\u547D\u4EE4\u884C\u3001\u7EC8\u7AEF\u8F93\u51FA\u548C\u6587\u4EF6\u6B63\u6587\u91CC\u7684\u8DEF\u5F84\u4E5F\u66FF\u6362\u4E3A\u6807\u7B7E\u3002",
  "settings.preview.title": "\u9884\u89C8",
  "settings.failed": "\u8BBE\u7F6E\u6CA1\u6709\u4FDD\u5B58\uFF0C\u8BF7\u91CD\u8BD5\u3002",
  "settings.readOnly": "\u5F53\u524D\u90E8\u7F72\u4E0D\u63A5\u53D7\u4FEE\u6539\u8FD9\u4E9B\u8BBE\u7F6E\u3002"
};
var en = {
  "chip.skill": "{name} Skill",
  "file.preview": "Open in sidebar",
  "file.open": "Open file",
  "file.openWith": "Open with",
  "file.openInVscode": "Open in VS Code (remote sessions open the remote folder)",
  "file.saveAs": "Save as\u2026",
  "file.copyPath": "Copy file path",
  "file.revealFinder": "Reveal in Finder",
  "file.revealExplorer": "Show in File Explorer",
  "file.revealDirectory": "Open containing folder",
  "link.openTab": "Open in new tab",
  "link.openExternal": "Open in default browser",
  "link.copy": "Copy link",
  "link.saveAs": "Save link as\u2026",
  "action.copied": "Copied to clipboard",
  "action.saveStarted": "Download started",
  "action.saved": "Saved to {path}",
  "action.saveCancelled": "Save cancelled",
  "error.copy": "Copy failed. Copy it manually.",
  "error.open": "Could not open the file. Try again.",
  "error.reveal": "Could not show the file in the file manager.",
  "error.missing": "The file is gone or was moved.",
  "error.outsideWorkspace": "That file is outside this Session workspace, so the action was refused.",
  "error.noWorkspace": "This Session has no workspace directory.",
  "error.notAFile": "That is a directory, not a file to save.",
  "error.tooLarge": "The file is too large to save.",
  "error.noDirectory": "The destination directory does not exist or is not writable.",
  "error.saveFailed": "Could not write the destination file.",
  "error.unsupported": "This platform does not support the action.",
  "error.unknownApp": "That application is no longer available. Refresh the page.",
  "error.invalidUrl": "Invalid link. Only http and https are supported.",
  "error.privateAddress": "Refused: private network addresses are not allowed.",
  "error.unresolvedHost": "The link host name could not be resolved.",
  "error.remote": "The remote host refused the download.",
  "error.fetch": "The link download failed. Try again.",
  "error.badRequest": "Invalid request. Refresh the page and try again.",
  "error.unknownAttachment": "That attachment could not be found; it may have been removed.",
  "error.noAttachmentStore": "This deployment has no attachment store.",
  "error.generic": "The action did not complete. Try again.",
  "app.vscode": "VS Code",
  "app.vscodeinsiders": "VS Code Insiders",
  "app.cursor": "Cursor",
  "app.zed": "Zed",
  "app.windsurf": "Windsurf",
  "app.sublimetext": "Sublime Text",
  "app.xcode": "Xcode",
  "app.ghostty": "Ghostty",
  "app.iterm": "iTerm",
  "app.warp": "Warp",
  "app.kitty": "kitty",
  "app.terminal": "Terminal",
  "settings.nav": "File link menu",
  "settings.iconStyle.title": "Icon style",
  "settings.iconStyle.desc": "The artwork a path chip draws for its file.",
  "settings.iconStyle.dsh": "DSH color",
  "settings.iconStyle.mono": "Monochrome",
  "settings.iconStyle.none": "No icon",
  "settings.shortNames.title": "Show file names only",
  "settings.shortNames.desc": "A path chip shows the file name, with the full path on hover; off shows the full path.",
  "settings.toolBodies.title": "Tool parameters and output",
  "settings.toolBodies.desc": "Only a tool call\u2019s description line is chipped by default; on also chips the paths in its command line, terminal output, and file body.",
  "settings.preview.title": "Preview",
  "settings.failed": "The setting was not saved. Try again.",
  "settings.readOnly": "This deployment does not accept changes to these settings."
};

// src/client/preview.ts
var TEXT_PREVIEW_KIND = "text";
var FILE_ADDRESS_PREFIX = "dsh-resource://file/";
function encodeSegment(segment) {
  return encodeURIComponent(segment).replace(/%3A/giu, ":");
}
function sessionFileAddress(sessionId, path) {
  const segments = path.replace(/\\/gu, "/").split("/").map(encodeSegment).join("/");
  return `${FILE_ADDRESS_PREFIX}session/${encodeSegment(sessionId)}/${segments}`;
}
function previewFileInSidebar(sidebar, sessionId, path) {
  sidebar.openResource(sessionFileAddress(sessionId, path), { kind: TEXT_PREVIEW_KIND });
}

// src/client/settings-form.ts
var SETTINGS_NAMESPACE = "file-link-menu";
var PreferenceWriteError = class extends Error {
  constructor(code) {
    super(code);
    this.code = code;
    this.name = "PreferenceWriteError";
  }
};
var ChipPreferenceForm = class {
  view = { preferences: DEFAULT_PREFERENCES, state: "no-form" };
  listeners = /* @__PURE__ */ new Set();
  form;
  unsubscribe;
  /**
   * @param form - the entry's form. Omitted while the entry id is still
   *   unknown (the Host reports it with its capabilities); `follow` names it
   *   later, and the defaults stay in force until then.
   */
  constructor(form) {
    if (form !== void 0) this.follow(form);
  }
  /** The preferences in force; what a chip layer starts from. */
  get current() {
    return this.view.preferences;
  }
  /** The current view, for `useSyncExternalStore`. */
  getSnapshot = () => this.view;
  /** Run a callback after every change of the view, for `useSyncExternalStore`. */
  subscribe = (listener) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  /**
   * Follow one form, replacing whatever form was followed before.
   * @param form - the form of this plugin's Host entry.
   */
  follow(form) {
    this.unsubscribe?.();
    this.form = form;
    this.publish({ preferences: this.view.preferences, state: "loading" });
    this.accept(form.getSnapshot());
    this.unsubscribe = form.subscribe(() => {
      this.accept(form.getSnapshot());
    });
  }
  /**
   * Store one or more preferences, as one write the Host takes whole.
   * @param patch - the fields to change.
   * @throws {PreferenceWriteError} `no-form` while no form is followed,
   *   `refused` when the Host rejected the write.
   */
  async set(patch) {
    const form = this.form;
    if (form === void 0) throw new PreferenceWriteError("no-form");
    const operations = [...Object.entries(patch)].map(([field, value]) => ({ op: "set", path: [field], value }));
    if (!await form.mutate(operations)) throw new PreferenceWriteError("refused");
  }
  /** Stop following the form; the last view stays what it was. */
  dispose() {
    this.unsubscribe?.();
    this.unsubscribe = void 0;
  }
  /** Fold one form report into the view. */
  accept(snapshot) {
    const preferences = snapshot.status === "ready" ? preferencesOf(snapshot.value) : this.view.preferences;
    const state = snapshot.status === "ready" ? snapshot.writable ? "ready" : "read-only" : snapshot.status;
    if (samePreferences(preferences, this.view.preferences) && state === this.view.state) return;
    this.publish({ preferences, state });
  }
  /** Make a view the current one and report it. */
  publish(view) {
    this.view = view;
    for (const listener of [...this.listeners]) listener();
  }
};

// src/client/chips.module.css
if (typeof document !== "undefined") {
  const style = document.createElement("style");
  style.dataset.pluginCss = "dsh-file-link-menu/chips";
  style.textContent = "/* The stamped file-type glyph.\n   Attribute selectors only: the build's CSS-modules step rewrites `.class`\n   names, and this sheet has no class to rewrite \u2014 every rule is keyed off the\n   attributes the enhancement layer stamps, which are the layer's own contract.\n   Every rule is scoped to a re-dressed chip, so a chip this plugin did not\n   touch keeps the shell's rendering exactly. */\n\n/* The shell's own chip glyph, beside the type glyph this layer stamps. It is\n   hidden rather than removed: React still owns that node, and taking it out of\n   the tree would leave the virtual DOM and the document disagreeing. */\n[data-flm-enhanced] > svg:not([data-flm-icon]),\n[data-flm-enhanced] > span > svg:not([data-flm-icon]) {\n  display: none;\n}\n\n/* The stamped glyph.\n   `1em` rides the chip's own font size, which each surface sets for itself (a\n   row's path link, an inline mention's code size). The offset seats its optical\n   center on the text's baseline for the surfaces that lay a chip out as inline\n   flow; a chip whose own rule is flex centers it through `align-self` and\n   ignores this. */\n[data-flm-icon] {\n  flex: none;\n  width: 1.15em;\n  height: 1.15em;\n  vertical-align: -0.18em;\n}\n\n/* Spacing belongs to the chip, not to the glyph: a produced chip is inline-flex\n   with its own `gap`, while a tool path link and an inline mention are plain\n   inline flow where the two would otherwise touch. */\n[data-flm-enhanced] > [data-flm-icon] {\n  margin-right: 5px;\n}\n\n/* An inline-flex chip already separates its children with `gap`. */\n[data-produced-files-row] [data-flm-icon] {\n  margin-right: 0;\n}\n\n/* A chip the shell lays out as flex, with a glyph in it.\n   The glyph is a picture: it has no text baseline, so a chip that centers its\n   children reports the glyph's bottom edge as its own baseline, and the line\n   seats the whole chip that much higher than the text beside it \u2014 the raised,\n   misaligned look a centered chip with an icon has. Aligning the children on\n   the baseline makes the chip report its text's baseline instead. The pair of\n   attributes is what outranks the shell's own single-class `align-items` rule\n   wherever the two stylesheets land in the document. */\n[data-flm-enhanced][data-flm-icon-for],\n[data-flm-inline][data-flm-icon-for] {\n  align-items: baseline;\n}\n\n/* The glyph takes no part in that alignment: centered on its own, it keeps its\n   middle on the line's. */\n[data-flm-enhanced] > [data-flm-icon],\n[data-flm-inline] > [data-flm-icon] {\n  align-self: center;\n}\n";
  document.head.appendChild(style);
}

// src/client/inline.module.css
if (typeof document !== "undefined") {
  const style = document.createElement("style");
  style.dataset.pluginCss = "dsh-file-link-menu/inline";
  style.textContent = "/* The inline path chip this plugin wraps into message prose.\n   Attribute selectors only, for the reason chips.module.css records: the\n   build's CSS-modules step rewrites `.class` names, and the attributes are\n   this layer's own contract.\n\n   The chip's look comes from the official chip classes the layer copies onto\n   it at wrap time; this sheet only supplies the two details the official\n   classes cannot: the plain fallback for the rare page that holds no chip to\n   copy from yet, and the directory marker. */\n\n/* Inline layout is this layer's own contract, independent of whatever\n   official classes a page lent the chip: the copied classes style colors and\n   borders, but a tool-row class would otherwise lay the chip out as a block\n   and every wrapped path would break onto its own line.\n   The children align on the baseline, not the center: the glyph carries no\n   text baseline (`chips.module.css` records what centering did to one). */\n[data-flm-inline] {\n  display: inline-flex;\n  align-items: baseline;\n  max-width: 100%;\n}\n\n/* Fallback look for a page with no official chip to copy classes from. */\n[data-flm-inline]:not([class]) {\n  padding: 0 4px;\n  border: 1px solid color-mix(in oklab, currentColor 25%, transparent);\n  border-radius: 4px;\n  background: color-mix(in oklab, currentColor 7%, transparent);\n  font: inherit;\n  font-size: 0.92em;\n  color: inherit;\n  cursor: pointer;\n}\n\n/* A directory chip keeps a trailing separator so the two kinds read apart at\n   a glance, including after the display layer shortened the text. */\n[data-flm-kind='dir']::after {\n  content: '/';\n  opacity: 0.6;\n}\n";
  document.head.appendChild(style);
}

// src/client/index.ts
var inject = ["slots", "locale"];
var SETTINGS_ROW = "file-link-menu";
function apply(ctx) {
  try {
    const controller = new FileLinkMenuController();
    ctx.effect(() => ctx.locale.register(NS, { zh, en }), "dsh-file-link-menu: dictionaries");
    const t = ctx.locale.bind(NS);
    let activeMenus;
    whenService(ctx, "contextMenus", (child, menus) => {
      activeMenus = menus;
      child.effect(() => () => {
        if (activeMenus === menus) activeMenus = void 0;
      }, "dsh-file-link-menu: active contextMenus");
      const depsFor = (value) => {
        const picker = optionalService(ctx, "uiWorkspace");
        const sidebar = optionalService(ctx, "sidebarRight");
        return {
          controller,
          t,
          notify: (text, success) => {
            menus.notify(text, success);
          },
          ...picker === void 0 ? {} : { pickDirectory: () => picker.pickDirectory() },
          ...sidebar === void 0 || value.sessionId === "" ? {} : {
            previewFile: (path) => {
              previewFileInSidebar(sidebar, value.sessionId, path);
            }
          }
        };
      };
      const capsNow = async () => {
        try {
          return controller.known ?? await controller.loadCaps();
        } catch {
          return null;
        }
      };
      child.effect(() => menus.register({
        id: "dsh-file-link-menu/file",
        target: FILE_TARGET,
        order: 300,
        resolve: async (value) => fileActions(depsFor(value), value, await capsNow())
      }), "dsh-file-link-menu: shared file rows");
      child.effect(() => menus.register({
        id: "dsh-file-link-menu/url",
        target: URL_TARGET,
        order: 300,
        resolve: async (value) => linkActions(depsFor({ sessionId: value.sessionId }), value, await capsNow())
      }), "dsh-file-link-menu: shared url rows");
      child.effect(() => menus.register({
        id: "dsh-file-link-menu/attachment",
        target: ATTACHMENT_TARGET,
        order: 300,
        resolve: async (value) => attachmentFullActions(depsFor(value), value, await capsNow())
      }), "dsh-file-link-menu: shared attachment rows");
    });
    const preferences = new ChipPreferenceForm();
    const icons = createIconFactory();
    const injected = { id: "", preview: void 0 };
    const sessionFor = () => injected.id === "" ? void 0 : injected.id;
    const quietOpen = (path, isDirectory, sessionId) => {
      if (sessionId === void 0) return;
      if (isDirectory) {
        void controller.reveal(sessionId, path).catch(() => {
        });
        return;
      }
      const preview = injected.preview;
      if (preview !== void 0) {
        try {
          preview(path);
        } catch {
          void controller.open(sessionId, path).catch(() => {
          });
        }
        return;
      }
      void controller.open(sessionId, path).catch(() => {
      });
    };
    ctx.effect(() => {
      const chips = attachChipEnhancement(icons.elementFor, preferences.current, (name) => t("chip.skill", { name }));
      const stopLocale = ctx.locale.subscribe(chips.scan);
      const inline = attachInlinePathChips({
        session: sessionFor,
        stat: async (token, sessionId) => sessionId === void 0 ? null : controller.stat(sessionId, token),
        open: quietOpen
      });
      const stop = preferences.subscribe(() => {
        chips.configure(preferences.current);
        inline.configure(preferences.current);
      });
      return () => {
        stop();
        stopLocale();
        chips.dispose();
        inline.dispose();
      };
    }, "dsh-file-link-menu: path chips");
    whenService(ctx, "configForms", (child, forms) => {
      let live = true;
      child.effect(() => () => {
        live = false;
      }, "dsh-file-link-menu: settings lifetime");
      void controller.loadCaps().then((caps) => {
        if (!live) return;
        const namespace = caps?.settingsNamespace ?? SETTINGS_NAMESPACE;
        preferences.follow(forms.get(namespace));
        child.effect(
          () => forms.whileServed([namespace], () => {
            const page = ctx.slots.inject(SETTINGS_SECTION, () => ctx.slots.register({
              name: SETTINGS_SECTION,
              id: SETTINGS_ROW,
              // Behind the shell's own sections, in the company of plugin pages.
              order: 40,
              label: () => t("settings.nav"),
              locale: NS,
              inject: () => ({ form: preferences, icons })
            }, FileLinkMenuSettingsPage));
            const glyph = linkIconOf() === void 0 ? () => {
            } : ctx.slots.inject(SETTINGS_SECTION_ICON, () => ctx.slots.register({
              name: SETTINGS_SECTION_ICON,
              id: SETTINGS_ROW,
              locale: NS
            }, FileLinkMenuNavIcon));
            return () => {
              glyph();
              page();
            };
          }),
          "dsh-file-link-menu: settings page"
        );
      }).catch((error) => {
        console.warn("[dsh-file-link-menu] settings page not registered", error);
      });
    });
    ctx.slots.inject("conversation.input.overlay", () => ctx.slots.register({
      name: "conversation.input.overlay",
      id: "file-link-menu",
      // Among the composer's overlays the entry renders nothing visible, so its
      // order only decides where the invisible host sits.
      order: 1e3,
      locale: NS,
      // Optional services are read here rather than in `apply`: the injection
      // runs once the client composition is up, while a row applied earlier
      // than the workspace or Sidebar plugin would still find it missing.
      inject: (sessionId) => {
        const picker = optionalService(ctx, "uiWorkspace");
        const sidebar = optionalService(ctx, "sidebarRight");
        injected.id = sessionId ?? "";
        injected.preview = sidebar === void 0 || sessionId === void 0 || sessionId.length === 0 ? void 0 : (path) => previewFileInSidebar(sidebar, sessionId, path);
        const currentMenus = () => activeMenus ?? optionalService(ctx, "contextMenus");
        return {
          sessionId: sessionId ?? "",
          controller,
          hasSharedMenu: () => currentMenus() !== void 0,
          openMenu: (target, point, sessionIdOfGesture) => {
            const current = currentMenus();
            if (current === void 0) return false;
            current.open(menuRequestOf(target, sessionIdOfGesture), point);
            return true;
          },
          ...picker === void 0 ? {} : { pickDirectory: () => picker.pickDirectory() },
          ...sidebar === void 0 ? {} : {
            previewFile: (path) => {
              if (sessionId === void 0 || sessionId.length === 0) {
                throw new Error("no Session is on screen to preview in");
              }
              previewFileInSidebar(sidebar, sessionId, path);
            }
          }
        };
      }
    }, FileLinkMenuSurface));
  } catch (error) {
    console.error("[dsh-file-link-menu] client registration failed; the built-in menus are untouched", error);
  }
}
return module.exports; } });
//# sourceMappingURL=client.js.map

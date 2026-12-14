# DSH File Link Menu — 完整使用与技术参考

[返回简介](../README.md) · [English Reference](README.md)

---

## 1. 功能与菜单行为

在产物文件 chip、交付文件卡片、工具调用文件按钮、回复里的内联路径、附件卡片或外部链接上点右键，菜单只给出该目标真正支持的项：

| 目标 | 菜单项 |
| --- | --- |
| 文件（交付卡片 / 产物 chip / 工具行 / 内联路径） | 在侧边栏打开 · 打开文件（系统默认应用）· 在 VS Code 中打开（支持 `:line` / `#L` 行号跳转）· 打开方式 ▸（已探测到的应用）· 另存为… · 复制文件路径 · 在文件管理器中显示 |
| 外部链接（`http`/`https` 锚点或选中的裸 URL） | 在侧边栏 / 新标签页中打开 · 在外部浏览器中打开 · 复制链接 · 链接另存为… |
| 附件（对话附件行 / 输入框待发送附件栏 / `paster-…` 引用 chip） | 在侧边栏打开 · 打开文件 · 另存为… · 复制文件路径 · 在文件管理器中显示 |

每一项都按宿主自报的能力组合（`GET /api/dsh-file-link-menu/caps`）：没有桌面会话的宿主会隐藏启动类菜单项，而不是给出必然失败的按钮。

### 路径 chip 显示类型图标与文件名

工具调用描述行、回复、产物和已发送的 `@` 引用中的路径标签默认显示「文件类型图标 + 文件名」。开启短名时，`SKILL.md` 标签显示「技能图标 + 技能名称 + 技能」，技能名称取自所在目录，图标由宿主提供。官方工具行和 `dsh-style-plus` 的读取、编辑、写入描述行都支持。工具参数和输出默认保留原样。悬停可查看完整路径，菜单操作也使用这条路径。

图标复用 DSH 自己的图形资源（共享 UI primitives 里的 `FileTypeIcon`），因此 `.tsx` chip 显示 React 原子、`.md` 显示 Markdown 标记，未来外壳新增的分类无需修改本插件即可自动生效。插件识别不了的 chip——包括本来就画了图标和短名的交付卡片——完全保留官方渲染。

附件卡片（对话里已发送的附件、输入框里待发送的附件）左键可在右侧边栏预览，右键给出完整文件菜单。卡片上只有文件名、没有路径，因此由宿主把名字解析成附件仓库中的真实路径；仓库按内容寻址，重名时取最近写入的那一个。用户手写的 `@` 引用在消息发出后渲染为文件 chip，其中由 `dsh-auto-paste` 写入的 `paster-…` 粘贴文件名会由本插件按附件回查并在右侧边栏预览。

---

## 2. 实现方式与 DOM 锚点契约

### 共享菜单与定位机制

- **DSH 0.2.2+**：插件通过 Cordis `ctx.inject(['contextMenus'], ...)` 响应式订阅官方 `contextMenus` 服务（避免因 `ui-context-menu` 等待 `shortcuts` 而晚于本插件启动导致的漏注册），向 `file`、`url` 和插件私有 `dsh-file-link-menu/attachment` 目标贡献菜单项。外壳的 `MenuOverlay` 在 `shell.overlay` 中使用 `anchorPoint` 精确定位并管理关闭。
- **共存策略**：共享菜单激活时，常规目标在冒泡阶段兜底（已由原生 `useContextMenu` 触发器处理的元素直接保留原生触发器，不重复弹窗或覆盖目标元数据），仅对 `paster-…` 等粘贴附件在捕获阶段优先认领，避免被误判为工作区相对路径。
- **旧版外壳兼容**：当组合中不存在 `contextMenus` 服务时，自动回退到插件内置 `<Menu>`，同时传递 DSH 0.2.2+ 的 `anchorPoint` / `contextual` 与旧版的 `getAnchorRect`，并在打开时通过 `createPortal(..., document.body)` 脱离 `conversation.input.overlay` 祖先布局约束，确保弹窗始终紧贴鼠标坐标。键盘右键无坐标时自动锚定到控件左下角。

### 识别的 DOM 锚点

- `[data-presented-files-row]` — 交付文件卡片，路径在 chip 的 `title` 上；
- `[data-produced-files-row]` — 产物文件 chip，同样用 `title` 携带全路径；
- `[data-tool]` — 官方工具描述行和 `dsh-style-plus` 描述行的文件按钮；
- 带路径形状 `title` 且有可访问标签（或 Markdown 文件链接类）的 `button[title]` — 内联路径引用；
- `button[data-ref-chip="file"]` — 用户消息中的 `@` 引用（`title` 为 `@path` 或 `@"path"`），`paster-…` 按附件回查；
- `a[href]` — 原值为绝对 `http(s)` 地址、本地 `file:` 地址或带扩展名的相对工作区引用；
- `[data-message-attachments]` — 对话附件行（卡片 `title` 为附件显示名）；
- 输入框待发送附件栏 — 带 `role="group"` 的栏，按 CSS Modules 本地类名后缀 `_rail` / `_item` / `_card` 匹配。

**锚点失效只影响对应界面。** 若未来 DSH 改动这些锚点，`detectTarget` 会放弃识别该界面，官方菜单照常工作，不触碰任何会话数据。全部锚点定义集中在 [`src/client/surfaces.ts`](../src/client/surfaces.ts)。

### 显示层设计

显示层拆分为 `chips.ts`（识别 chip 与短名计算）、`icons.ts`（将共享 `FileTypeIcon` 渲染到游离 React root 并为 SVG 渐变 id 生成实例后缀）、`enhance.ts`（从 `MutationObserver` 驱动更新）和 `inline.ts`（对消息正文中的纯文本路径向宿主 `stat` 确认后再包成 chip）：

- 记录 `data-flm-full-path` 与 `data-flm-shown`，兼容流式工具调用中 React 重写子节点，避免重渲染后残留旧文件名；
- 为每个 SVG 渐变 id 追加实例后缀，避免同类型 chip 共享 `useId()` 导致某一 chip 卸载后其它图标填充失效；
- 对外壳原生绘制的图标仅隐藏、不移除 DOM 节点，保持 React 虚拟 DOM 一致性。

---

## 3. 宿主 HTTP 路由与安全保证

| 路由 | 方法 | 用途 |
| --- | --- | --- |
| `/api/dsh-file-link-menu/caps` | GET | 返回平台、文件管理器类型、已探测应用与设置命名空间 |
| `/api/dsh-file-link-menu/stat` | POST | 校验并识别会话路径（文件 / 目录） |
| `/api/dsh-file-link-menu/attachment` | POST | 将附件显示名解析为附件仓库内的真实路径 |
| `/api/dsh-file-link-menu/open` | POST | 用系统默认应用打开会话内文件 |
| `/api/dsh-file-link-menu/reveal` | POST | 在文件管理器中定位文件 |
| `/api/dsh-file-link-menu/open-with` | POST | 用指定应用打开文件（VS Code 家族支持行号直达） |
| `/api/dsh-file-link-menu/download` | GET | 以附件流式下载会话内文件 |
| `/api/dsh-file-link-menu/save-as` | POST | 将会话内文件复制到用户选定目录 |
| `/api/dsh-file-link-menu/open-url` | POST | 将 URL 交给系统默认浏览器 |
| `/api/dsh-file-link-menu/download-link` | GET | 以附件流式下载远端链接 |
| `/api/dsh-file-link-menu/save-link-as` | POST | 将远端链接写入用户选定目录 |

强制安全保证：

- 每条路由先通过 `connection` 服务执行 Host / Origin 与登录校验；
- 所有文件路径必须在**跟随符号链接后**落在两个宿主授权根之一：**会话工作区**或 **DSH 附件仓库**（支持通过远程桥接识别远程工作区映射路径）；根外路径、URL 形态、缺失文件与未命名工作区的相对路径一律拒绝；
- 应用启动全部采用 argv 数组直接 `spawn`，不经过 Shell；
- `链接另存为` / `download-link` 仅接受 `http` / `https`，逐跳校验重定向、拒绝回环与私网地址，并限制超时与响应体积；`在外部浏览器中打开` 则直接交给用户本地浏览器，因此本机面板与内网地址可照常打开。

---

## 4. 设置与配置

打开 **设置 → 文件链接菜单** 即可预览图标并编辑当前 Profile 配置：

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `iconStyle` | `dsh` | `dsh`（彩色）、`mono`（单色线条）、`none`（无图标） |
| `shortNames` | `true` | 开启后仅显示文件名（`SKILL.md` 显示为技能徽标），关闭后显示完整路径 |
| `toolBodies` | `false` | 开启后同时美化工具展开参数、终端输出与文件正文中的路径 |

设置页通过 `ctx.inject(['configForms'], ...)` 响应式注册至 `settings.section` 与 `configForms.whileServed`，复用官方分段选择器与开关；命名空间自动跟随 Profile 条目 id（默认 `file-link-menu`）。

---

## 5. 本地开发与发版

```sh
pnpm install
pnpm run typecheck
pnpm test
pnpm run build
```

- `lib/index.js`：宿主端 ESM 产物；
- `lib/client.js`：浏览器端模块加载器产物（注册 id 为 `dsh-file-link-menu`）；
- 一键发版（执行类型检查、测试、构建、打包 `.tgz`、推送 GitHub Tag/Release 并发布至 npm）：

```sh
pnpm run release -- patch
# 预览但不推送：
pnpm run release -- --dry-run
```

<div align="center">

<img src="assets/file-link-menu-color.svg" width="84" height="84" alt="DSH File Link Menu" />

# DSH File Link Menu

### **右键即达 · 让对话里的每一个文件与链接都顺手可控**

为 **DeepSeek Harness** 补齐文件、链接与附件的右键操作体验，并将工具行、产物与回复中的路径 chip 美化为清晰的 **「文件类型图标 + 短文件名」**，内置原生设置中心实时预览。

<p>
  <strong>简体中文</strong> ·
  <a href="README.en.md">English</a> ·
  <a href="https://shkzhang.github.io/dsh-file-link-menu/">项目官网</a> ·
  <a href="docs/README.zh.md">完整文档</a>
</p>

<p>
  <a href="https://www.npmjs.com/package/dsh-file-link-menu"><img src="https://img.shields.io/npm/v/dsh-file-link-menu?style=flat-square&color=6366f1&label=npm" alt="npm version" /></a>
  <img src="https://img.shields.io/badge/DeepSeek%20Harness-Plugin-6366f1?style=flat-square" alt="DeepSeek Harness 插件" />
  <img src="https://img.shields.io/badge/DSH-0.2.2%2B-10b981?style=flat-square" alt="适配 DSH 0.2.2+" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue?style=flat-square" alt="MIT 许可" /></a>
</p>

</div>

<br />

## 核心特色

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🖱️ 文件、链接与附件智能右键菜单</h3>
      <p>深度接入 DSH 0.2.2 原生 <code>contextMenus</code> 服务：文件支持 <strong>在 VS Code 中打开（直达行号）</strong> 与已探测编辑器的 <strong>打开方式</strong> 子菜单，链接支持 <strong>链接另存为…</strong>，粘贴附件支持侧边栏一键预览与路径回查。</p>
    </td>
    <td width="50%" valign="top">
      <h3>🏷️ 路径芯片图标 + 短名与技能徽标</h3>
      <p>自动把工具行、产物列表、回复内联路径与 <code>@</code> 引用显示为「<strong>文件类型图标 + 文件名</strong>」。复用 DSH 原生 <code>FileTypeIcon</code>，<code>SKILL.md</code> 自动呈现为技能徽标，悬停仍可查看完整路径。</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>⚙️ 原生设置中心与所见即所得预览</h3>
      <p>打开 <strong>设置 → 文件链接菜单</strong>，自由切换 <strong>DSH 彩色 / 单色线条 / 无图标</strong> 三种风格、开关「只显示文件名」与「工具参数与输出」扫描范围，顶部示例 chip 实时预览效果。</p>
    </td>
    <td width="50%" valign="top">
      <h3>🛡️ 双根安全校验与远程工作区感知</h3>
      <p>所有宿主动作均经过 Host/Origin 与会话登录校验，路径严格限制在<strong>会话工作区</strong>与<strong>附件仓库</strong>两个根内（跟随符号链接防逃逸），直接 <code>spawn</code> 无 Shell 拼接；「链接另存为」自动拦截内网与重定向风险。</p>
    </td>
  </tr>
</table>

<br />

---

## 界面亮点聚焦

### 1. 文件与链接右键菜单：按宿主能力动态呈现
在交付卡片、产物芯片、工具调用文件按钮、回复内联路径、粘贴附件或外部链接上点击右键，菜单紧贴指针位置弹出，仅显示当前宿主真正支持的操作项：

- **文件 / 附件**：在侧边栏打开 · 打开文件 · 在 VS Code 中打开（支持 `:line` / `#L` 行号跳转）· 打开方式 ▸（自动探测 VS Code、Cursor、Zed、Windsurf、Xcode、Ghostty、iTerm 等）· 另存为… · 复制文件路径 · 在访达 / 资源管理器中显示
- **外部链接（`http`/`https` 或选中的裸 URL）**：在侧边栏 / 新标签页中打开 · 在外部浏览器中打开 · 复制链接 · 链接另存为…

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/menu-file.png" alt="文件右键菜单：打开文件、在 VS Code 中打开、打开方式、另存为、复制文件路径、在访达中显示" width="100%" />
      <p align="center"><strong>文件右键菜单</strong><br /><sub>直达 VS Code / 多编辑器打开方式、另存为与文件管理器定位。</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/menu-link.png" alt="链接右键菜单：在新标签页中打开、在外部浏览器中打开、复制链接、链接另存为" width="100%" />
      <p align="center"><strong>链接右键菜单</strong><br /><sub>一键外部浏览器打开、复制地址，或安全下载并另存到本地目录。</sub></p>
    </td>
  </tr>
</table>

### 2. 工具行、产物与内联路径芯片美化
告别冗长难读的绝对路径——工具描述行（兼容官方与 `dsh-style-plus`）、产物文件列表、消息正文中的已确认路径以及 `@` 引用均自动升级为「文件类型图标 + 短文件名」；`SKILL.md` 路径还会自动显示为「技能图标 + 技能名 + 技能」。

<table>
  <tr>
    <td width="56%" valign="top">
      <img src="assets/tool-rows.png" alt="工具行：每条路径 chip 都以文件类型图标开头，只显示文件名" width="100%" />
      <p align="center"><strong>工具描述行路径芯片</strong><br /><sub>读取、编辑、写入行一目了然，悬停即可查看完整路径。</sub></p>
    </td>
    <td width="44%" valign="top">
      <img src="assets/produced-files.png" alt="产物文件列表，chip 同样带文件类型图标" width="100%" />
      <p align="center"><strong>产物列表与单行样式</strong><br /><sub>复用 DSH 官方 <code>FileTypeIcon</code>，原生跟随未来新增文件类型。</sub></p>
    </td>
  </tr>
</table>

<p align="center">
  <img src="assets/chip-read.png" alt="单条读取行：类型图标、本地化标题与文件名" width="380" />
</p>

### 3. 可视化设置与偏好配置
打开 **设置 → 文件链接菜单**，即可在当前 Profile 下实时调整显示偏好（也可在 `cordis.yml` / `cordis.patch.yml` 中配置）：

| 配置项 | 默认值 | 可选值与说明 |
| --- | --- | --- |
| `iconStyle` | `dsh` | `dsh`（DSH 彩色图标）、`mono`（DSH 单色线条图标）、`none`（不显示图标） |
| `shortNames` | `true` | 开启时仅显示文件名（`SKILL.md` 显示技能名），关闭后保留完整路径 |
| `toolBodies` | `false` | 开启后同时美化展开的工具参数、终端输出与文件正文中的路径 |

---

## 极简上手

适配 **DeepSeek Harness `0.2.2+`**（并保留对旧版本外壳的兼容回退），npm 包与 GitHub Release 均已预构建 `lib/`，安装零编译。

### 第一步：安装插件

**方式一：DSH 命令行一键安装（推荐）**

```sh
dsh plugin add dsh-file-link-menu
# 如需指定 Profile（例如 web）：
dsh plugin --profile web add dsh-file-link-menu
```

**方式二：桌面端图形界面安装**

打开 **DeepSeek Harness Desktop → 插件 → 添加插件**，输入包名 `dsh-file-link-menu` 安装并启用（如提示重启，重新打开 Desktop 即可）。

### 第二步：随手右键与自定义风格

- 在对话中的任意文件芯片、工具行文件、附件卡片或链接上**右键点击**，立即调出完整操作菜单；
- 左键点击待发送或已发送的附件卡片（含 `dsh-auto-paste` 粘贴芯片），直接在右侧边栏预览；
- 打开 **设置 → 文件链接菜单** 切换图标风格、短名显示或工具正文增强。

---

## 更多资源

- 📖 **[完整使用与技术参考](docs/README.zh.md)** — DOM 锚点契约、显示层机制、11 个宿主 HTTP 路由、安全校验保证与本地开发指引
- 🌍 **[English README](README.en.md)** · **[Full English Reference](docs/README.md)**
- 🌐 **[项目官网](https://shkzhang.github.io/dsh-file-link-menu/)**
- 📄 基于 **[MIT License](LICENSE)** 开源

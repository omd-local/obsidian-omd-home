**[English](README.md) | [简体中文](README.zh-CN.md)**

<img src="docs/assets/omd-home-icon.png" alt="OMD Home 像素图标：Markdown 笔记中的一道门" width="48" align="right">

# OMD Home

**你的研究资料，由你掌控。**

使用 OMD Home 和 Engine，将受支持的网页、PDF、文档、图片和音频转换为自己 Obsidian 库内的 Markdown 笔记。在统一 Inbox 中审阅资料，写作时找回原始网址或文件路径。基础采集和审阅无需 AI 账号；网页采集会访问原网站。

本地优先 · AI 可选 · 出处可追溯 · 人工审阅

<sub>OMD HOME // 0.2.9 · 仅支持桌面端</sub>

**[开始使用](#install)** · [用户指南](#guides-and-support) · [最新 Release](https://github.com/omd-local/obsidian-omd-home/releases/latest) · [支持开发](#支持开发)

**Official field guide / 官方使用指南:** [English](https://omd-docs.shionshine.workers.dev/) · [简体中文](https://omd-docs.shionshine.workers.dev/zh/)

[Mac setup](https://omd-docs.shionshine.workers.dev/install/) · [Mac 安装](https://omd-docs.shionshine.workers.dev/zh/install/) · [Formats & features](https://omd-docs.shionshine.workers.dev/media-to-markdown/) · [格式与功能](https://omd-docs.shionshine.workers.dev/zh/media-to-markdown/) · [Privacy FAQ](https://omd-docs.shionshine.workers.dev/privacy/) · [隐私 FAQ](https://omd-docs.shionshine.workers.dev/zh/privacy/)

[读者反馈表 / Reader feedback](https://docs.google.com/forms/d/e/1FAIpQLSdmmRMsJxRPKWXUISKV53UcUBNYgN2HhYJMgr7zqQE3Vofw9g/viewform)

## 关于

如果你经常保存资料，却还没来得及读完和整理，OMD Home 可以将 Capture（采集）接到待审阅的 Markdown 笔记 Inbox。逐篇阅读，再决定是否添加链接和标签、标记为已审阅。笔记保存在自己的仓库中。Capture 需要单独安装 OMD 引擎；AI 和日历均为可选功能。下文保留界面的英文名称，方便对照操作。

<a href="docs/assets/omd-home-preview.png"><img src="docs/assets/omd-home-preview.png" alt="Obsidian 中的 OMD Home：采集操作、近期日程和 Inbox 中的 Markdown 采集笔记。" width="960" /></a>

<sub>经过编辑的 Home 演示预览，私人标题已替换；点击图片可查看完整尺寸。</sub>

<a id="从网页到-markdown-笔记"></a>

## 从 Capture 到 Inbox

[安装插件并连接 OMD](#install) 后，先走完这条流程：

1. **采集一个来源。** 在 Home 选择 **Capture**，打开 **Capture URL or file**。粘贴 `https://example.com/`，关闭 **Polish Markdown** 和 **Review links and tags**，再选择 **Capture**。在 **Current task** 查看进度。
2. **找到保存的笔记。** 采集完成后，笔记会出现在 **OMD Inbox**。示例网页保存在仓库的 `Sources/Web/`。Inbox 是待审阅视图，不会把所有笔记移进 `Inbox/` 文件夹。
3. **阅读并决定要改什么。** 在 **OMD Inbox** 选择 **Review**，打开笔记和审阅面板。打开 Review 不会运行 AI。配置本地 AI 后，可按需选择 **Generate suggestions**，检查建议，再选择 **Apply suggestions** 应用。
4. **完成审阅或留待以后。** 选择 **Done reviewing**；如果没有应用过建议，再确认 **Mark reviewed anyway**。笔记将离开 Inbox，仍可在 **Recent notes** 找到。暂时没处理完时，选择 **Keep in Inbox**。

Capture 会先写入 Markdown 笔记；可选的链接和标签建议仅在你选择 **Apply suggestions** 后应用。整条流程无需 AI 也能完成。

<a id="install"></a>

## 安装

先按下方步骤在 Community plugins 搜索。若应用内没有 OMD Home，请[手动安装已发布的 0.2.9 Release](#from-a-github-release)。[公开介绍页](https://community.obsidian.md/plugins/omd-home)可查看项目信息。两种方式都无需 GitHub 账号、Git 或 Node.js；BRAT 是另一种可选安装方式。

完整的 Mac 操作步骤见[简体中文指南](docs/getting-started-mac.md)或 [English guide](docs/getting-started-mac.en.md)。插件配合独立安装的 [OMD CLI **0.3.0b6** beta](https://github.com/omd-local/markdown-everything/releases/tag/v0.3.0b6)，用于基础 Capture 和可选 DeepSeek。Mac 用户优先按 [OMD Companion](docs/companion-install.zh-CN.md)完成一次配套安装；已有 Homebrew 或指南中的 [Python wheel 安装方式](docs/getting-started-mac.md#python-wheel)仍可使用。插件与后端分别安装；基础转换不需要 AI，也不需要为 DeepSeek 另建引擎环境。

### 1. 安装 Obsidian 插件

需要 **Obsidian 桌面版 1.11.4 或更新版本**。OMD Home **仅支持桌面端**，不能在 Obsidian Mobile 上运行。

1. 在目标仓库打开 **Settings > Community plugins**。Obsidian 1.15.1 若显示提示，先阅读说明，再选择 **Exit Restricted mode**；较早版本可能显示 **Turn on community plugins**。
2. 选择 **Browse**，搜索 `OMD Home`，只打开仓库为 `omd-local/obsidian-omd-home` 的结果。**没有匹配结果？** 请[手动安装已发布的 0.2.9 Release](#from-a-github-release)，完成后继续下方的后端设置，不要安装名称相似的其他插件。
3. 选择 **Install**，等待完成，再选择 **Enable**。
4. 关闭设置，按 **Command–P**，运行 **OMD Home: Open home**。首次使用会打开一次设置指南；以后可用 **OMD Home: Open setup guide** 返回。

**完成标志：** Home 打开，Installed plugins 中出现 **OMD Home**。采集还需要第 2 步的独立后端。目录安装的是当前公开插件，不会同时安装 OMD、Python、模型或可选日历辅助程序。

<a id="2-为采集安装本地-omd-后端"></a>

### 2. 按需安装一次 Companion

Mac 用户按 [OMD Companion](docs/companion-install.zh-CN.md)下载
[OMD-Companion-macOS.zip](https://github.com/omd-local/obsidian-omd-home/releases/download/0.2.9/OMD-Companion-macOS.zip)，
解压后双击 **Install OMD Companion.command**。需要采集时选择 **Capture + Calendar**；
只用 Apple 日历则选择 **Calendar only**，无需 Capture 依赖。已有兼容安装会复用；
OMD 已显示就绪时，可跳过安装，直接完成首次 Capture。

日历组件采用 ad hoc 签名，安装器未签名，两者均未经过 Apple 公证。macOS 拦截已核对的下载时，
按[指南中的安全和恢复说明](docs/companion-install.zh-CN.md#2-下载并打开一个包)处理。

OMD 在你的电脑上执行转换。Obsidian 插件不会安装或更新 OMD、Python、Ollama 或日历组件。
Companion 是独立的可选下载；Calendar-only 无需 Homebrew、Python 或开发工具。

已有 CLI 环境或选择手动备用路线时，请参阅 [CLI 安装指南](https://github.com/omd-local/markdown-everything/blob/main/docs/macos-engine.md)。Home 0.2.9 配合 **OMD 0.3.0b6** 使用。如果已经安装 Homebrew，且其前置条件就绪，在 Terminal 中运行：

```bash
brew install omd-local/omd/omd
omd --version
omd doctor
omd capabilities --json
```

已经通过 Homebrew 安装过 OMD 时，改为运行 `brew update` 和 `brew upgrade omd-local/omd/omd`。使用 Home 实际检查的那个可执行文件，确认版本为 **0.3.0b6**、协议为 **1**。

返回 **Settings > OMD Home > Capture and processing**，选择 **Detect OMD** 或 **Check again**，确认 OMD 就绪后继续。

<details>
<summary>引擎连接、Command Line Tools 与升级帮助</summary>

已有兼容且能运行的 OMD 引擎可直接连接和采集，无需设置 Homebrew 或开发工具。**Download OMD engine** 会先检查引擎连接；确实需要安装时，当前 Homebrew 源码安装路线才可能要求最新 Command Line Tools，并安装自己的 Python 和转换依赖。

下载了 bottle，或看到 `xcode-select: install requested`，都不表示安装已经完成。如果 Homebrew 报 Command Line Tools 过旧或 Tahoe 错误，打开 **Download OMD engine**，查看自动工具检查和对应修复步骤，再选择 **Check tools again**。手动诊断见[中文](docs/getting-started-mac.md#install-backend)或[英文](docs/getting-started-mac.en.md#install-backend)指南。

完整 Xcode 应用和 `sudo xcodebuild -license accept` 不是默认安装要求。工具检查未知或超时时，以 **Check tools again** 为主操作，同时提供明确标为未验证的手动安装出口；确实缺少前置条件时仍需修复。安装后用 **Check OMD connection** 确认连接成功。已有源码/Python 环境的用户可继续使用[公开的源码安装路线](https://github.com/omd-local/markdown-everything#quick-start)。

在 **Settings > OMD Home** 中滚动到 **Capture and processing**，选择 **Detect OMD** 或 **Check again**。后端检查与 AI 的 **Check setup** 分开。Home 会扫描常见 CLI 位置并保留自定义路径；如果 Obsidian 与 Terminal 找到的安装不同，参阅[连接 OMD](#connect-omd)。后端显示就绪后再继续。AI、OCR、转录与日历根据需要分别配置。

**升级：**先备份仓库并停止采集。目录安装可在 **Settings > Community plugins > Check for updates** 检查，有新版本时点 OMD Home 旁的 **Update**，再确认已安装版本为 **0.2.9**；手动安装则先停用插件，再替换三个文件。保留 `data.json`、笔记以及单独安装的辅助程序。外部 CLI 沿用原先的 Homebrew 或源码/Python 环境路线升级，插件不会替你更新它。恢复和辅助程序升级方法见 Mac 指南。

</details>

### 3. 保存第一篇 Markdown 笔记

1. 打开 **Capture URL or file**。
2. 粘贴简单的公开网址，例如 `https://example.com/`；也可以从 Finder 拖入一个较小的 HTML 或 PDF 文件，放到弹窗中的 **Drop a local file here**。
3. 首次转换测试先关闭 **Polish Markdown** 和 **Review links and tags**，配置本地 AI 后再启用。
4. 选择 **Capture**，查看 **Current task**，再从 **OMD Inbox** 打开保存的笔记，检查正文和来源。示例网页保存在仓库的 `Sources/Web/`，OMD 会自动创建该文件夹。

接下来按自己的工作流添加 [OCR 语言、音频转录、本地 AI 或日历集成](#choose-your-setup)。独立的后端浏览器界面暂缓提供；OMD Home 就是 Obsidian 内的操作界面。

<details>
<summary>其他安装方式：手动 Release、BRAT 与 CI 候选包</summary>

<a id="from-a-github-release"></a>

### 安装指定 GitHub Release

1. 从 [OMD Home **0.2.9** Release](https://github.com/omd-local/obsidian-omd-home/releases/tag/0.2.9) 下载三个文件：[main.js](https://github.com/omd-local/obsidian-omd-home/releases/download/0.2.9/main.js)、[manifest.json](https://github.com/omd-local/obsidian-omd-home/releases/download/0.2.9/manifest.json) 和 [styles.css](https://github.com/omd-local/obsidian-omd-home/releases/download/0.2.9/styles.css)。
2. 在目标仓库打开 **Settings > Community plugins** 并阅读提示。Obsidian 1.15.1 若显示 **Exit Restricted mode**，选择它；较早版本可能显示 **Turn on community plugins**。点击 Installed plugins 旁的**文件夹图标**，打开当前仓库的插件目录。
3. 在其中新建普通文件夹 `omd-home`；Mac 可按 **Command–Shift–N**。把三个文件直接放进去。`.obsidian` 由 Obsidian 创建，无需自己新建隐藏文件夹。
4. 回到 Community plugins，点击**刷新图标**，启用 **OMD Home**，运行 **OMD Home: Open home**。没有显示时，退出并重新打开 Obsidian。

三个文件必须来自同一个 Release。GitHub 的 **Source code (zip)** 不能直接作为插件安装。插件文件不包含 OMD、Python、模型或可选日历辅助程序。如果文件夹图标无法打开尚不存在的目录，[Mac 手动安装步骤](docs/getting-started-mac.md#manual-install)会说明如何进入已有的 `.obsidian`，仅创建普通的 `plugins` 和 `omd-home` 文件夹。

### 用 BRAT 安装

[BRAT](https://community.obsidian.md/plugins/obsidian42-brat) 是 **TfTHacker** 开发的独立社区插件，可替你下载并放置 Release 文件。

1. 在 **Settings > Community plugins > Browse** 中搜索 **TfTHacker** 开发的 **BRAT**，然后选择 **Install** 和 **Enable**。
2. 在 **Settings > BRAT** 中选择 **Add beta plugin**，粘贴 `https://github.com/omd-local/obsidian-omd-home`。点击输入框外，等待版本列表加载。
3. 选择 **0.2.9**。这是公开仓库，GitHub token 留空；勾选 **Enable after installing the plugin**，再选择 **Add plugin**。
4. 关闭设置，按 **Command–P**，运行 **OMD Home: Open home**。

选择 **0.2.9** 会固定插件版本。BRAT 不会安装后端、模型或日历辅助程序。逐步操作见完整的[中文](docs/getting-started-mac.md#install-plugin)或[英文](docs/getting-started-mac.en.md#install-plugin)指南。

### 测试尚未发布的 CI 候选包

只有明确测试 main 提交或开放中的 PR 时，才使用[候选测试指南](docs/first-install-beta.md#optional-test-a-ci-candidate)。CI 构建产物需要登录 GitHub，保留 14 天，与公开 Release 文件分开。请核对 `build-info.json` 和 `SHA256SUMS`，不要替换为较旧 PR 的测试包。

</details>

## 核心工作流

先完成一次 Capture，再按需展开其他工作流。

<details>
<summary>Home、Omnibox、Calendar 与 Inbox</summary>

### 一个入口，四个空间

Home、Omnibox、Calendar 和 Inbox 是进入仓库后的四个空间，分别处理一天中的不同任务。Markdown 文件始终是内容的依据。

<img src="docs/assets/omd-home-system-overview.svg" alt="OMD Home 系统概览" />

#### 四个空间，共用你的 Markdown 内容

| 界面 | 用途 |
|---|---|
| **Home** | 居中的仪表盘，展示 Today、Upcoming、Recent notes、Pinned notes、Vault tags、系统状态和需要处理的工作。 |
| **Omnibox** | 仓库搜索、Obsidian 与社区插件命令、快速笔记、网址或文件采集、创建日程、录音命令，以及只读的 `@` 仓库问答。 |
| **Calendar** | Markdown 日程及明确选中的 macOS 日历，支持月、周、日和列表视图。 |
| **OMD Inbox** | 最近采集、先审阅再应用的链接和标签建议、当前任务、失败、时间、详情、重试和取消。 |

组件使用 12 列网格，调整位置时会为占用位置的卡片让位，并按设备视口保存布局。每个组件菜单都提供标准尺寸，桌面布局无需勉强适配另一块屏幕。

</details>

<details>
<summary>采集来源并审阅修改</summary>

<img src="docs/assets/omd-home-capture-flow.svg" alt="将网址或文件采集为 Markdown，在 Inbox 找到笔记，并在应用修改前审阅可选的 AI 建议。" />

### 采集来源，决定要应用的修改

可以粘贴一个公开网址、一个本地文件路径、向 Home 拖入一个文件，或粘贴恰好包含一个 HTTP(S) 网址的常见抖音、小红书 / Rednote 分享文案。OMD Home 启动受管理的 OMD 进程，显示进度；实际转换由 [Markdown Everything](https://github.com/omd-local/markdown-everything) 负责。

OMD Home 尚未接入本地文件夹或每行一项的批量采集。Capture 会立即写入所请求的 Markdown 笔记；只有可选的链接和标签修改需要等待审阅。

#### 支持的来源

<img src="docs/assets/omd-home-source-menu.svg" alt="OMD 来源菜单：文档、OCR 图片、本地音频、网页、公开帖子、媒体网址、仅后端支持的批量处理，以及分开的抖音和小红书 Cookie 访问设置。" />

| 来源 | 格式或示例 | 前置条件与限制 |
|---|---|---|
| **文档** | PDF、DOCX、PPTX、XLSX、HTML、CSV、JSON、XML、EPUB、ZIP | MarkItDown 及相关转换器。 |
| **图片** | PNG、JPG、WEBP、TIFF、BMP | Tesseract OCR 及所选语言包。 |
| **音频** | MP3、WAV、M4A、FLAC、OGG | 需安装本地 Whisper、对应模型和 ffmpeg；Apple Silicon 安装方式见 Mac 指南。 |
| **网页** | 文章、微信公众号、公开网页 | 来源适配器或网页转换；仍受来源网站访问规则约束。 |
| **公开帖子** | Reddit、X、Bluesky、Mastodon、Threads、Hacker News、Telegram | 使用有范围限制的公开适配器；浏览器能登录不保证转换器能访问。 |
| **媒体网址** | Apple Podcasts、YouTube、TikTok、Bilibili | 元数据与本地转录；需安装所选路线的工具和模型，视频网址还需要 yt-dlp。缺少工具或来源访问条件可能导致 Capture 停止。 |
| **本地批量处理** | 文件夹、已保存的每行一项列表 | 仅后端 CLI 支持，每项分别路由；尚未接入 Home Capture。 |
| **抖音 / 小红书（Rednote）** | 网址或支持的单链接分享文案 | 通常需分别从 `douyin.com` 和 `xiaohongshu.com` 导出 Netscape 格式的 `cookies.txt`。只使用有权访问的账号和内容；不要跨平台复用或提交 Cookie 文件。 |

OMD 不会绕过付费墙、登录限制、验证码、访问控制或平台限制。公开帖子也可能被删除、设为私密、隔离、限制地区或限流。本地 Cookie 路径与就绪检查见下方[抖音与小红书 / Rednote 访问设置](#douyin-and-xiaohongshu--rednote-access)。

#### 改善笔记，保留来源

- **Review links and tags** 只生成建议。只有明确点击 **Apply suggestions** 才会写入。建议的笔记主题仅是想法，新标签默认不勾选，建议摘要也可选择是否加入。应用建议后，笔记仍留在 Inbox；只有 **Done reviewing** 会将其标记为 Reviewed。
- **Polish Markdown** 与 **Review links and tags** 采集开关只出现在 Capture 弹窗中。新采集会记住上次提交的选择；取消弹窗不会改变它们。Polish Markdown 默认关闭。

打开笔记的 **AI tools > Improve formatting**，或运行 **OMD Home: Improve note formatting**，可预览一次本地格式整理并决定是否应用。对于内容丰富的采集笔记，处理仅限 Body 或 Transcript，来源元数据、图片和 OCR 内容仍受保护。拒绝输出时笔记不变。此功能需要后端声明支持本地写作接口。

当 OMD 发现不完整或可能有问题的转录时，**Review and repair transcript** 提供单独的审阅流程。应用前请检查修复建议；自动测试不能保证每个语音片段都正确。

</details>

<details>
<summary>根据仓库中的依据回答问题</summary>

### 向仓库提问，查看依据

在 Omnibox 输入 `@` 提问。仓库问答为只读操作，答案显示在专属结果面板中，附有证据标记、检索模式、耗时和 **Copy result**。

使用答案前，打开引用笔记核对依据。

<img src="docs/assets/omd-home-vault-ai.svg" alt="OMD Home 仓库问答流程" />

关键词与语义搜索结合关键词匹配和本地安装的嵌入模型。语义搜索失败时，OMD Home 会明确标出已退回关键词搜索，不会声称使用了混合结果。可选语义重排默认关闭。

仓库答案描述的是实际检索到的证据，而非整个仓库。仅有一个来源时，答案以 **Based on 1 retrieved note.** 开头。直接证据放在 **From the note**（或 **From your notes**）中，非空的解释放在 **What this may mean** 中。每条实质性陈述都需包含行内来源引用。云端答案返回后，仓库链接在本地恢复。

模型选择与可选云端回答见[本地 AI 与云端回答](#local-ai-and-cloud-answers)。

</details>

<details>
<summary>创建日程并审阅同步冲突</summary>

### 日历同步，冲突由你决定

可创建仅保存在仓库中的 Markdown 日程，或将其关联到设置中选中的可写日历。OMD Home 不会默认启用所有日历。

<img src="docs/assets/omd-home-calendar-flow.svg" alt="OMD Home 日历同步流程" />

- **Vault**、**Calendar** 和 **Linked** 是即时生效的来源筛选，至少保留一个可见来源。
- 已添加到 macOS 日历的 Google Calendar 和 Outlook Calendar 也可参与同步，但还需在 OMD Home 中明确选中。
- Start 和 End 使用本地日期、时间控件。全天日程的 End 是不包含在日程内的结束日期。
- 两份关联日程在同步前都发生修改时，OMD Home 会询问保留哪一份。

</details>

<a id="choose-your-setup"></a>

## 按需配置

基础 Capture 需要 OMD；其他工具仅在使用对应功能时添加。

<details>
<summary>功能要求、OCR 与音频转录</summary>

先使用仓库和基础采集，再为需要的工作流添加工具。插件会在启用集成前检查相应后端能力。

| 功能 | 最低配置 | 范围 |
|---|---|---|
| Home、搜索、命令、快速笔记、Markdown 日程 | Obsidian 桌面版 | 仅当前仓库 |
| 网址、社交分享文案和文件采集 | 兼容的本地 OMD，尽可能自动发现；社交采集需要精确匹配的采集认证能力声明，并按需提供平台专属的 Netscape `cookies.txt` | 一次提交一个网址、支持的单链接抖音/小红书分享文案或一个文件；网址采集会访问来源网站 |
| 图片 OCR | Tesseract 及所选语言包 | 图片文字；不承诺支持扫描 PDF OCR |
| 音频转录 | 本地 Whisper、其模型和 ffmpeg | Mac 指南使用 Apple Silicon MLX；工具和模型与插件分开安装 |
| 链接与标签建议 | 兼容的 OMD 可执行文件和本地 Ollama | 先审阅；Apply 前不写入 |
| 本地仓库问答 | 支持检索的 OMD、Python 解释器和本地 Ollama | 通过本机回环连接处理限定范围的证据，只读 |
| 云端回答服务 | OMD 支持 `ai_service`、服务商模型发现、凭证和逐次提问授权；DeepSeek 需要 OMD 0.3.0b6 或之后的兼容版本 | 检索留在本地；获批后服务商仅收到问题、限定片段和不透明来源 ID。OMD Home 不会额外添加来源文件名或路径；已包含在获批片段中的文字会按预览原样发送。 |
| 关键词与语义搜索 | 设置中选中的本地嵌入模型 | 派生向量保存在本地，不持久化查询向量 |
| Apple 日历同步 | macOS 14+、EventKit 辅助程序和日历权限 | 展示和同步选中日历 |
| Google 或 Outlook 日历同步 | 账号已添加到 macOS 日历 | 使用同一套已选 EventKit 日历 |

此表描述插件的集成范围。是否可用取决于已安装后端声明的能力和可选工具。OMD **0.3.0b6** 同时提供基础 Capture 和 DeepSeek 披露修复。先完成基础采集，仅在需要时配置[可选 DeepSeek](docs/getting-started-mac.md#deepseek-candidate)。

### OCR 与音频转录

Capture 将 OCR 和语音识别分别设置。首次使用时，图片文字默认为 **English**，语音默认为 **Auto-detect speech**。可在 Settings 的 **Recognition defaults** 中设置整个仓库的默认值，或从首次打开的 **Welcome to OMD Home** 视图点击语言设置链接。OCR 可以使用 `chi_sim+eng` 或 `chi_tra+eng`；语音可明确选择 `en` 或 `zh`。现有设置（包括 **No language preference**）会保留。Capture 中更改语言只影响当前采集；Retry 会保留该选择，不修改仓库默认值。

采集语言设置的范围有限：OCR 作用于图片、截图和已启用的文章图片 OCR，不作用于普通网页文字或普通/扫描 PDF 页。OMD Home 不承诺自动检测 OCR 语言。**No language preference** 不发送明确的语言参数，由优先级较低的转换器设置决定；**Auto-detect** 则明确要求自动检测语音语言。Polish Markdown 是转换后的整理步骤，不是 OCR，也不是翻译。OCR 预设失败时，请安装提示的 Tesseract 语言包，运行 `tesseract --list-langs` 检查后重试。

[音频转录步骤](docs/getting-started-mac.md#7-选装apple-silicon-本地语音转录)说明如何单独安装 Whisper 程序与模型。从 Home 0.2.4 起，Capture 只使用本地已缓存的模型文件；缺少模型时，按指南在 Terminal 独立安装，完成后重试。较早的 0.2.3 Release 仍可能触发 Whisper 首次使用时的下载，尚未包含此保护。

</details>

<details>
<summary>本地 AI、语义搜索与可选云端回答</summary>

<a id="local-ai-and-cloud-answers"></a>

### 本地 AI 与云端回答

OMD Home 可以明确配置本机 Ollama、通过本地 Ollama 应用连接的 Ollama Cloud、OpenAI API 和 Anthropic API。DeepSeek API 与 Capture 使用同一个 **OMD 0.3.0b6** 安装，其中包含此前已验证的披露修复。请参阅[可选 DeepSeek 检查](docs/getting-started-mac.md#deepseek-candidate)。缺失、未验证或过期的披露仍会阻止请求；披露就绪并不表示 API key 有效，也不保证模型可用。

设置中提供：

- **Check setup**：检查所选服务商、模型和安全边界。
- **Test semantic search**：测试本地检索。
- 命令面板中的 `OMD Home: Refresh local AI models`：重新扫描本地 Ollama 模型，不改变已保存的选择。

1. [下载 Ollama Mac 应用](https://ollama.com/download)，移入 Applications，打开并保持运行。OMD Home 分别检查 macOS CLI 和后台服务；可以使用 Ollama.app 内经过验证的程序，因此 Terminal 不必存在 `ollama` 的 PATH 项。[完整 Mac 指南](docs/getting-started-mac.md#8-选装本地-ai格式整理和语义检索)包含模型、写作和检索检查。
2. 如需本地仓库问答、内容建议或 Polish Markdown，选择兼容的本地文本模型，再运行 **Check setup**。`qwen3:4b-instruct` 是可选的默认模型。Home 中的 **Use another model** 会打开对应的 **Answer model** 或 **Local writing model** 设置。选择已下载模型，或使用 **Custom… → Save model → Check setup** 并填写准确的本地模型 ID。

   检查后的模型目录缺少所选回答或写作模型时，Home 的 **Needs attention** 卡片和 Settings 会显示准确且经过验证的命令，以及 **Copy install command**。复制成功后按钮显示 **Copied**，并告诉你在哪运行；复制失败时，命令文字仍可选择。将命令粘贴到 Terminal，等待下载结束，再选择 **Check setup**。

   macOS 复制的命令包含已验证的完整可执行文件路径，也支持用户 Applications 路径中的空格。CLI 发现尚未完成时不会提供安装命令；不可用时，按显示的 Applications/首次启动修复步骤处理，或选择 **Download Ollama**，然后 **Check setup** 重试。这些检查只访问文件并执行有时限的 `--version`，不会安装程序或修改 PATH。检查会刷新模型目录并验证同一模型。Ollama 无法连接与模型不兼容有不同的修复引导；插件不会替你下载或切换文本模型。

3. 要在关键词搜索之外启用语义搜索，在 **Advanced AI controls > Vault retrieval** 下选择本地嵌入模型，例如 `bge-m3`，然后点击 **Test semantic search**。缺少所选模型时，使用 **Copy install command**，自行在 Terminal 运行并等候完成，再执行 **Check setup** 和 **Test semantic search**。复制、检查设置和提问均不会下载模型。**Switch to keyword search** 会关闭之后仓库问题的语义搜索并保存该选择；关键词搜索不需要嵌入模型。
4. 在 **Settings > OMD Home > AI answers** 选择回答服务商。
   - **Ollama on this computer**：选择本地模型，点击 **Check setup**。Ollama 缺少能力元数据时，标为 **unverified** 的已下载模型仍可选择，使用前由 Check setup 检查。
   - **Ollama Cloud**：按照下方 [Ollama Cloud](#ollama-cloud) 完成首次登录、模型选择和逐次请求预览。
   - **OpenAI API**、**Anthropic API** 或 **DeepSeek API**：配置开发者 API key，开启所选服务商的 **Allow … answers**，从目录选择模型，运行 **Check setup**。DeepSeek 使用同一个 [OMD 0.3.0b6 后端](docs/getting-started-mac.md#install-backend)。在 macOS 将实际 API key 粘贴到密码框，点击 **Save & check**，存入 macOS Keychain 并立即检查连接。在 Windows 和 Linux，启动 Obsidian 前设置 `OPENAI_API_KEY`、`ANTHROPIC_API_KEY` 或 `DEEPSEEK_API_KEY`。密钥不会进入笔记或插件设置。OpenAI API 计费独立于 ChatGPT 订阅，Anthropic API 计费也独立于 Claude 订阅。
5. 磁盘上的本地模型发生变化后，在命令面板运行 **OMD Home: Refresh local AI models**，再回到 **Check setup**。
6. Python bridge override 留空，以使用 `main.js` 内捆绑的桥接程序。macOS/Linux 根据已安装 CLI 启动器的 shebang 定位 Python 环境；Windows 检查启动器旁或其 `Scripts` 环境根目录中的 `python.exe`。非标准环境请指定明确的 Python 可执行文件。

<a id="ollama-cloud"></a>

#### Ollama Cloud

Ollama Cloud 需要 Ollama 账号，并遵守 Ollama 对云端模型设置的计费或用量规则。OMD Home 只读取本地 Ollama 应用的云端状态，不管理 Ollama 计费，也不会替你切换服务商。

1. 登录 Ollama：

   ```bash
   ollama signin
   ```

2. 确认云端模型可用：

   ```bash
   ollama pull gpt-oss:120b-cloud
   ollama run gpt-oss:120b-cloud
   ```

3. 在 **Settings > OMD Home > AI answers** 中选择 **Ollama Cloud**。
4. 点击 **Check setup** 加载检测到的云端模型元数据。
5. 选择想使用的云端模型。
6. 只有希望 `@` 问题发送问题与限定范围的证据片段时，才开启所选服务商的 **Allow … answers**。标签始终对应当前服务商，例如 **Allow Ollama Cloud answers**。
7. 每次都检查预览弹窗。Cancel 不发送任何内容；Send 使用固定的所选服务商和模型。

服务商官方参考：

- [Ollama API 简介](https://docs.ollama.com/api/introduction)
- [OpenAI API 模型文档](https://developers.openai.com/api/docs/models)
- [Anthropic API 概览](https://platform.claude.com/docs/en/api/overview)
- [DeepSeek API 文档](https://api-docs.deepseek.com/api/deepseek-api)

OMD Home 不会下载模型、自动选择模型或自动切换服务商。模型安装命令供你复制后在 Terminal 独立运行。本地回答和写作下拉菜单展示所有留在本机运行的已下载模型。兼容的文本生成模型以及等待能力验证的模型可以选择；已知不兼容的模型仍显示，但不可选择并附有原因。依赖远端运行的模型不进入本地目录。已保存但不兼容、依赖远端或已失效的选择会保留显示并提供修复指引，不会被悄悄替换。

如果希望 Ollama 自身只在本地运行，仍可在 `~/.ollama/server.json` 设置 `disable_ollama_cloud`，或在 Ollama 环境中设置 `OLLAMA_NO_CLOUD=1`。OMD Home 不要求这些设置才能使用本地模型，也不会替你写入文件。

</details>

<details>
<summary>连接选中的 Apple 日历账号</summary>

### Apple 日历设置

Apple 日历同步需要 **macOS 14+** 和本地日历组件。OMD Home 0.2.9 请按
[OMD Companion 指南](docs/companion-install.zh-CN.md)，以 **Calendar only** 完成一次安装，
再回到 **Settings > OMD Home > Calendar**。若仍显示组件缺失，选择 **Check setup** 重新检测；
就绪后选择 **Connect Apple Calendar**。
已有兼容安装可跳过下载；多个笔记库共用此用户级组件。无需另找 helper、编译 Swift 或填写路径，
只用日历也不安装 Capture 依赖。

macOS 要求 **Full Access** 才能读取日历事件。OMD Home 列出名称和来源供你选择，常规展示和
同步使用选中的日历；这个筛选由 OMD Home 执行，不是 macOS 对单个日历的授权。连接后选择日历，
需要写入时再选择可写的 **Default calendar**。组件检测本身不申请权限、不执行 Sync。

拒绝或撤回权限后，在 **System Settings > Privacy & Security > Calendars** 允许对应 helper
或宿主，再返回连接或刷新。没有组件或权限，仍可使用仅保存在笔记库中的 Markdown 日程。

<details>
<summary>已发布的 0.2.7 与高级 Calendar QA</summary>

公开的 **0.2.7 Release 仍只有三个插件文件**，尚不支持 Companion 自动识别。使用该版本或进行
Calendar QA 时，请按[预编译 helper 指南](docs/calendar-helper-download.md)，核对 helper 与插件包的
完整 `source_commit`。预编译 helper 无需 Swift 或 Xcode，但测试包尚未经过 Apple 公证。插件不安装
或更新组件。[完整日历步骤](docs/getting-started-mac.md#11-选装apple-calendar)保留手动和开发者路线。

0.2.7 的 **Check helper**（已检查后为 **Refresh calendars**）先核对协议，再读取名称和来源，
可能触发系统授权。刻意使用自定义 helper 时可设置 **Advanced Calendar helper > Helper override**。
此入口用于高级测试和恢复；有正在处理的 QA override 时，应先按相应恢复说明操作，不要直接清空。

</details>

Windows 和 Linux 保留 Markdown 日历功能，但不显示 Apple 日历控件。

</details>

<details>
<summary>采集抖音与小红书 / Rednote 帖子</summary>

<a id="douyin-and-xiaohongshu--rednote-access"></a>

### 抖音与小红书 / Rednote 访问设置

部分公开帖子需要你自己的浏览器登录会话。为每个平台分别导出 Netscape 格式的 `cookies.txt`，再将其本地路径添加到 OMD Home。

1. **导出当前网站的 Cookie。** 按照 [Cookie 操作指南](docs/social-capture-cookies.zh-CN.md)，使用 Chrome 的 **Get cookies.txt LOCALLY**、Firefox，或进阶 Terminal 方式。已经有文件？[直接查看如何添加到 Obsidian](docs/social-capture-cookies.zh-CN.md#add-the-file-in-obsidian)。
2. **返回 Settings → OMD Home → Capture and processing → Social capture access**，或在 **Capture URL or file** 中展开 **Site access**。从 Finder 将文件拖到 **Douyin cookies** 或 **Xiaohongshu / Rednote cookies** 一行，也可以粘贴其绝对路径。文件放在仓库和 Git 代码库之外；两项设置各自独立，绝不会相互替代。
3. **采集你在浏览器中能打开的公开帖子。** 点击 **Capture**，检查访问条件并开始转换。在 **Home → Inbox** 查看 Markdown 笔记。会话过期时，重新登录、导出新文件并更新路径，再使用 **Needs attention → Retry capture**。

**[中文 Cookie 操作指南](docs/social-capture-cookies.zh-CN.md) · [English cookie guide](docs/social-capture-cookies.md)**

Home 只保存路径，不会自动导入浏览器会话。本地 OMD 只在获准的平台 HTTPS 请求中使用匹配的 Cookie，不会发送给 AI 服务商。Cookie 文件可能代表你的登录状态：只使用有权访问的账号和内容，不要提交或分享文件。导出 Cookie 不保证平台一定允许采集。

粘贴一个网址，或包含恰好一个 HTTP(S) 网址的平台分享文案。请使用真实且能打开的公开帖子；示意短链接不是真实测试内容。Capture 关闭前，OMD Home 会执行当前来源的就绪检查。文件缺失、不可读、格式无效、域名不匹配和过期时，会给出修复提示，不暴露完整本地路径。详见指南中的[故障排查表](docs/social-capture-cookies.zh-CN.md#if-something-needs-attention)。

小红书短链接的首次检查是临时结果，因为重定向后才能知道最终主机。本地 OMD 使用 Cookie 前会重新检查解析后的目标；被拒绝的重定向不会收到 Cookie。

社交采集要求 OMD 能力声明包含 `capture_auth_options.share_text.supported: true`、`capture_auth_options.share_text.requires_single_http_url: true`，并在 `capture_auth_options.platform_cookie_flags` 中声明 `douyin: --douyin-cookies` 和 `xhs: --xhs-cookies`。声明缺失或不同，请更新 OMD，并使用 **Capture and processing** 下的 **Check again**。**Retry capture** 会恢复原始来源和采集选项，同时读取当前保存的 Cookie 路径，因此修复或替换后的文件会生效。

</details>

## 平台支持

| 平台 | 当前可用范围 |
|---|---|
| **macOS 桌面端** | Home、Inbox、Omnibox 与 Markdown 日程；采集和 AI 需要兼容工具。所选日历同步需要 macOS 14+ 和辅助程序。外部 CLI 遵循其文档中的 Homebrew/Python 前置条件；候选版本测试范围见指南。 |
| **Windows 与 Linux 桌面端** | Home、采集、Inbox、Omnibox、Markdown 日程和本地 AI；不含 Apple 日历集成 |
| **移动端** | 插件仅支持桌面端。 |

## 隐私与失败处理边界

- OMD Home 没有遥测、广告、注册账号或付款流程。
- **可选账号与费用：** Ollama Cloud、OpenAI API、Anthropic API 和 DeepSeek API 使用各自的服务商账号，并可能产生用量费用。Capture 会访问所提交的来源；云端回答只向所选服务商发送你明确批准的问题与证据内容。本地采集不需要 AI 账号。
- 不安装辅助程序、不更新可执行文件，也不自动切换模型。Ollama 模型设置展示经过验证的命令；复制不会执行。Whisper Capture 和局部重转录要求事先独立安装完整的本地模型文件；缺失或不完整时显示手动设置指引。
- OMD 设置操作只复制官方文字或打开外部指南，不执行安装器，也不修改 Python 环境。
- **启动与设置。** 启动时可能检查 OMD、通过本机回环地址查询 Ollama、检查所选服务商的本地凭据状态，以及刷新已配置的日历。点击 GitHub 安装指南会在浏览器打开 `github.com`。检查云端模型或加载模型列表时，可能在提问前访问所选服务商的 `api.openai.com`、`api.anthropic.com` 或 `api.deepseek.com`，这些检查不发送笔记片段。Ollama Cloud 通过本机 Ollama 服务访问 `ollama.com`。
- **本地工具。** 插件根据操作系统、主目录、`PATH` 和 Conda/virtualenv 位置查找工具，直接启动程序，不经过 shell。程序拥有你的用户权限，请只选用可信的可执行文件和脚本。0.2.6 会传递父进程的环境变量。0.2.7 只传递列出的设置，只有凭据操作、模型检查和获批的回答才会收到对应服务商的环境变量密钥。依赖其他变量的自定义脚本可能需要调整。
- **笔记库与文件。** Home、Inbox、日历、Omnibox 和建议功能会列出 Markdown 路径并使用元数据。检索和问答可在本地读取正文。0.2.7 的备用检索会跳过隐藏目录，每篇 Markdown 最多读取 100 万个字符。采集会读取提交的文件或网址，将笔记和关联文件写入库中。插件还会检查库外工具，并可能读取 OMD 启动器的文件头。
- **Companion 设置。** 可选的外部安装器写入笔记库以外的 `~/Library/Application Support/OMD Home/Companion/`。插件读取本地清单和可执行文件以自动识别和核对兼容性，不会安装或更新组件。下载使用 GitHub；Calendar-only 下载后离线安装，用户选择的 Capture 安装可能访问 Homebrew 和软件包仓库。见 [Companion 设置](docs/companion-install.zh-CN.md)。
- **剪贴板。** 点击复制会用所选命令、摘要或答案覆盖剪贴板，答案可能包含笔记路径。OMD Home 不读取剪贴板。
- **采集时的网络访问。** OMD 可能访问提交的网站、重定向目标和关联媒体主机。采集 Reddit 帖子时还可能请求 Reddit 的公开嵌入页和讨论内容。打开 **Review transcript** 即会读取笔记配套 `.omd.json` 记录的来源，可能在应用修改前就使用匹配站点已配置的 Cookie 重新下载音频。
- 部分本地处理会在系统临时目录创建 Markdown 或音频副本，正常清理会删除；进程中断可能留下临时文件。此步骤不会上传这些文件。
- **Review transcript** 还会将完整音频副本缓存到 `<vault>/<configDir>/plugins/omd-home/transcript-repair-cache/<session>/source.m4a`。`<configDir>` 是仓库配置目录，通常为 `.obsidian`；自定义配置目录会改变位置。关闭审阅会尝试删除对应会话缓存，崩溃或删除失败可能残留音频，启动时不会自动清扫旧会话。包含此目录的备份或同步工具可能复制音频。清理时先关闭转录审阅并停止音频处理，然后只删除本插件目录中残留的会话文件夹或 `transcript-repair-cache`，保留笔记、`data.json` 和插件文件夹的其他内容。
- 可选社交采集分别保存本地 Cookie 路径。启用前请阅读 [Cookie 访问边界](#douyin-and-xiaohongshu--rednote-access)。
- 可选的 EventKit 辅助程序会申请 **Full Access** 以读取日历事件。OMD Home 列出日历名称和来源供你选择，常规展示和同步使用选中的日历。核对已有链接、已移动的事件或执行经你确认的 **Recreate** 恢复时，[安全检查](docs/architecture.md#operation-boundaries)可能在其他日历中查找事件，以免错改或重复创建。写入还要求目标日历可写。
- 先审阅再应用的笔记建议，只向检测到的本地 OMD 安装发送限定的笔记内容、已排序候选元数据及限定的仓库标签。
- Polish Markdown 仅发送本次本地整理所需的采集笔记内容。
- 检索、内容建议和嵌入处理保留在本地。只有明确获批的云端回答请求才会向服务商发送选定证据。依赖生成的答案、链接和标签前，请先审阅。

<details>
<summary>本地 AI 端点与逐次云端授权</summary>

默认回答路线仍是本地 Ollama。云端服务需要明确启用；每次云端回答发送前，都会预览所选服务商、模型和限定的证据片段。OMD Home 只发送问题和选定的本地证据片段，不发送整个仓库。预览仅用于紧接着获批的那一次请求；不会在服务商之间静默回退，也不会自动切换到其他服务商。

本地端点规则：

- 本地 Ollama 默认地址为 `http://localhost:11434`。手动端点可使用 `localhost`、`127.0.0.1` 或 `[::1]`，并明确填写自定义端口。检查新后台服务前先选择 **Save endpoint**；只有明确保存成功才会使旧的已验证配置失效。拒绝局域网和远程主机、凭证、路径、查询参数、片段、代理和重定向。
- 本地回答模式、笔记建议、Polish Markdown 和基于本地嵌入的检索均使用本机回环 Ollama。云端是否可用不会阻止选择本地模型。

</details>

## 故障排查

**Needs attention** 展示设置和采集失败以及恢复操作。先查看下表对应项，或打开 [Mac 故障排查指南](docs/getting-started-mac.md#常见问题)。

| 问题 | 检查方法 |
|---|---|
| 找不到 OMD，或仍显示 b4 | 更新后端，在 **Capture and processing** 选择 **Check again**，检查 Advanced OMD paths 中选中的可执行文件。 |
| OCR 语言不可用 | 运行 `tesseract --list-langs`，安装所需语言包。 |
| 音频转录失败 | 检查 Whisper 程序、已下载的模型与 ffmpeg，按照 Mac 指南的 Apple Silicon 转录步骤处理。 |
| 本地 AI 无法连接或使用模型 | 启动 Ollama，确认已下载兼容模型，再运行 **Check setup**。 |
| 社交帖子无法采集 | 检查来源访问条件、对应平台的 Cookie 文件和就绪提示。浏览器已登录不保证转换器能访问。 |
| Reddit Capture 失败 | 引擎无法读取 JSON/旧 HTML 时，捆绑的桥接程序会自动尝试 Reddit 公开嵌入中的原帖。所有自动来源均失败时，卡片会显示原因；仍可通过 **Open Reddit → Paste page text** 手动恢复。 |
| Apple 日历缺失 | 按 [Companion 设置](docs/companion-install.zh-CN.md)安装；缺失时选 **Check setup**，就绪后选 **Connect Apple Calendar** 并选择日历。被拒绝时检查 macOS 权限。 |

[报告问题或提出功能建议](https://github.com/omd-local/obsidian-omd-home/issues)时，请附插件/后端版本及相关检查输出，删除私人路径和凭证，不要包含 Cookie 或 API key。私下报告安全漏洞请遵循[安全政策](SECURITY.md)。

<details>
<summary>Reddit 采集与手动恢复</summary>

### 采集 Reddit 帖子

将 Reddit 帖子网址粘贴到 **Capture URL or file** 并执行 Capture。引擎无法读取 Reddit JSON 或旧 HTML 时，捆绑的插件桥接程序会自动从 Reddit 官方公开嵌入读取原帖。生成的笔记位于 **OMD Inbox** 的 `Sources/Reddit/` 下，包含来源网址、作者、正文和你的标签。无需复制粘贴正文、浏览器会话、AI、第三方代理或更新引擎。

嵌入提供原帖内容。桥接程序还会尝试 Reddit 公开讨论端点获取热门评论，获取成功时在笔记的 **Top comments** 下列出；Reddit 拒绝请求时，笔记会注明评论不可用。评分为可选信息，笔记会注明来源。

回退路线使用现有兼容 OMD CLI 的 Python 环境。如配置了自定义 Python bridge，请更新它，或在 **Advanced OMD paths** 的 **OMD Home bridge override** 旁选择 **Use bundled**。

#### 所有自动来源均失败时

即使浏览器能打开帖子，Reddit 也可能拒绝所有自动来源。关闭 **Polish Markdown** 和 **Review links and tags** 不会改变 Reddit 访问限制；浏览器登录状态不会共享给 OMD。

1. 在失败的 Capture 卡片中选择 **Open Reddit**，确认能读取帖子。
2. 复制帖子标题和正文，返回 Home，选择 **Paste page text**。
3. 填写 **Title** 和 **Post text**，选择 **Save to inbox**。保存的 Markdown 笔记会打开，并显示在 **OMD Inbox** 的 `Sources/Reddit/` 下。

此恢复路线只保存明确粘贴的文字，保留原帖网址和标签，并标记 `capture_method: pasted_text`。它不读取浏览器 Cookie 或剪贴板，不抓取缺失评论，不使用 AI，也不需要新引擎版本。已有笔记不会被覆盖。Reddit 返回 HTTP 429 时，请稍后再重试自动 Capture。

</details>

<details>
<summary>查找或重新连接已有 OMD 引擎</summary>

<a id="connect-omd"></a>

### 连接 OMD

启动时，OMD Home 检查 Homebrew、MacPorts、用户安装和本地 Python 环境使用的安全常见可执行文件位置，探测兼容的 OMD 能力声明。遇到缺失或过旧候选后，可以继续查找更新的安装。

Home 首先显示搜索和 Capture。**Needs attention** 位于下方，宽面板时在 **OMD Inbox** 左侧，窄面板时上下排列。找不到兼容安装时，**Needs attention** 提供 **Download OMD engine**，打开安装窗口：先检查已有引擎；连接成功可直接进入采集，否则在 macOS 检查当前安装路线所需的 Homebrew 和工具，按需链接官方安装器，并提供 `brew install omd-local/omd/omd` 供复制到 Terminal。安装后返回窗口底部的 **OMD connection**，选择 **Check OMD connection**；检查成功后启用 **Capture URL or file**。Settings 的 **Capture and processing** 仍提供 **Copy install steps** 与 **Check again**。安装在 Obsidian 外运行，插件只检查就绪状态和复制命令。

多数用户无需打开 **Advanced OMD paths**。只有自动发现找不到正确环境、需要指定 OMD 或 Python 环境时才打开。清除 OMD override 会恢复自动发现。

0.2.7 要求自定义桥接脚本和 EventKit 辅助程序使用绝对路径。OMD 和 Python 可填写绝对路径或 `PATH` 中的命令名。插件会拒绝 `./bridge.py` 这类相对路径。

如果 Terminal 和 OMD Home 看起来使用不同安装，请用 OMD Home 显示的可执行文件路径运行 `omd --version` 和 `omd capabilities --json`。就绪状态由能力检查决定，版本号本身不能验证所有可选工具或模型。

启动捆绑桥接程序时，OMD Home 可能读取检测到的 OMD 启动器文件，检查 shebang 并验证所选解释器。现有可选应用运行时兼容机制使用隔离 Python，关闭字节码写入；此版本不分发应用。Home 只启动你配置的、或通过自动能力检查的本地可执行文件。

</details>

<details>
<summary>命令面板、任务状态与取消</summary>

### 命令与状态

无需打开 Home 视图，也能通过命令面板使用主要工作流：

- **Open home** 与 **Focus omnibox**
- **Open calendar**、**Create event** 与 **Sync linked calendar events**
- **Capture URL or file** 与 **Cancel active OMD action**
- **Check OMD setup** 与 **Open OMD install guide**
- **Open language settings** 与 **Improve note formatting**
- **Suggest links and tags**
- **Refresh local AI models**、**Check local AI connection** 与 **Test local AI embeddings**
- **Start or stop recording**、**Start recording** 与 **Stop recording**
- **Refresh macOS calendars**

Omnibox 的 **Commands** 也会搜索 Obsidian 核心功能和已启用社区插件的命令。录音提供包装命令，转交给 Obsidian 自己的录音切换或 Start/Stop 命令；底层录音机不可用时，OMD Home 应告知如何启用，而不是猜测另一套录音状态。

**Current task** 只显示正在进行的工作。仅在仍可停止时显示 **Cancel**；OMD 已保存采集结果后，短暂的 Inbox/索引收尾仍显示，但不再提供会误导用户的 Cancel 按钮。**Needs attention** 显示尚未解决的失败，附时间、安全的来源名称、详情和对应恢复操作，如重试采集、本地 AI 检查或日历处理。即使后续设置检查发现另一问题，失败采集也保留自己的 Retry。OMD、Ollama、模型、桥接程序和 EventKit 缺失或不兼容时，会在此提示，而不是静默失败。

分享文案提取仅支持抖音和小红书 / Rednote。普通网页请单独粘贴网址。没有 HTTP(S) 网址、包含多个网址或使用非 HTTP(S) 协议的文本会被拒绝，不做猜测。

- 公开网址采集处理一次提交的来源，包括必要重定向和媒体资源；本地文件采集只读取提交的单个文件路径。
- 拖放、`~/` 路径和 shell 转义空格都会规范化，不执行 shell 命令。
- Home 标签页切到后台或关闭后，采集仍会继续。取消、卸载插件或退出 Obsidian 会停止插件管理的子进程任务。macOS 和 Linux 上，取消也会停止 OMD 进程组，包括嵌套的 `yt-dlp`、`ffmpeg` 和 Whisper；必要时会在限定时间后强制停止。

</details>

<a id="guides-and-support"></a>

## 用户指南与支持

<a id="发布与贡献指南"></a>

审阅笔记后，你能找回原网页吗？可以在[读者反馈表](https://docs.google.com/forms/d/e/1FAIpQLSdmmRMsJxRPKWXUISKV53UcUBNYgN2HhYJMgr7zqQE3Vofw9g/viewform)告诉我们哪一步顺利、哪一步卡住了。

| 文档 | 适用场景 |
|---|---|
| [Mac 指南：简体中文](docs/getting-started-mac.md) / [English](docs/getting-started-mac.en.md) | 下载、后端、首次采集、可选功能、升级与恢复 |
| [Web Clipper：简体中文](docs/web-clipper.zh-CN.md) / [English](docs/web-clipper.md) | 使用官方浏览器扩展保存文章与高亮，再到 OMD Inbox 审阅 |
| [测试指南](docs/testing.md) | 使用可丢弃仓库和合成样例复现检查 |
| [贡献指南（英文）](CONTRIBUTING.md) | 报告问题、准备源码检查与小范围 Pull Request |
| [产品变更](docs/update-log.md) | 0.2.9 面向用户的修改 |
| [发布清单](docs/release-checklist.md) | Community Plugins 打包、隐私、兼容性与发布条件 |
| [社区目录提交](docs/community-directory-submission.md) | 已准备的目录文案、官方预检、Release 文件和账号操作交接 |
| [安全政策](SECURITY.md) | 支持版本与私密漏洞报告 |
| [第三方声明](THIRD_PARTY_NOTICES) | 捆绑第三方组件的许可与声明 |

<details>
<summary>开发、检查与 Release 打包</summary>

## 开发与发布

[![CI](https://github.com/omd-local/obsidian-omd-home/actions/workflows/ci.yml/badge.svg)](https://github.com/omd-local/obsidian-omd-home/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/omd-local/obsidian-omd-home?style=flat-square&label=release)](https://github.com/omd-local/obsidian-omd-home/releases/latest)

### 从源码构建

```bash
git clone --branch main --single-branch https://github.com/omd-local/obsidian-omd-home.git
cd obsidian-omd-home
npm ci
npm run build
```

此命令构建会持续变化的当前 `main`。要复现候选构建产物，请在构建前检出其 `build-info.json` 中准确的 `source_commit`；要复现公开 Release，则检出 `0.2.9` tag。

macOS 上如需从源码测试 Apple 日历集成，在安装到仓库测试 vault 前构建辅助程序：

```bash
npm run build:eventkit
npm run install:test-vault
```

`npm run install:test-vault` 始终把 `main.js`、`manifest.json` 和 `styles.css` 复制到此代码仓库可随时丢弃的 `test-vault/`，并保留现有插件 `data.json`。已构建可执行辅助程序时，还会复制 `dist/omd-eventkit`。测试库设置不属于 Release 文件；面向用户的日历组件通过独立 Companion 包提供。

### 检查与契约测试样例

运行类型检查、lint、测试和生产构建：

```bash
npm run check
```

只检查复制的 OMD 内容建议契约样例，不写入：

```bash
node scripts/sync-omd-contract-fixtures.mjs /path/to/omd
```

审阅上游契约和验证器修改后，使用 `--accept` 接受有意的样例更新。

### Release 打包与验收

0.2.9 GitHub Release 提供 `main.js`、`manifest.json` 和 `styles.css`，另有独立的
`OMD-Companion-macOS.zip`、其 `SHA256SUMS` 和 `build-info.json`。Community Plugins
只安装三个插件文件；用户在 Obsidian 外按需安装一次 Companion，已有兼容组件可直接复用。

推送与 manifest 版本一致的 tag 会构建 GitHub 草稿 Release。发布前检查全部六个下载、构建身份与
制品证明，并确认插件安装和可选 Companion 设置。桌面验收不完整的版本应标为 prerelease，并在发布说明中记录待验证项目。

插件 Release tag 必须与 `manifest.json` 完全一致，不加 `v` 前缀。辅助程序、模型和运行时与三个插件文件分开提供。

</details>

## 作者

**Jacquelin Ruan**（[shion92](https://github.com/shion92)）创建了 OMD Home，并与 OMD Local 贡献者共同维护。你可以在自己的 Markdown 仓库中采集资料、审阅笔记，并按需启用其他工具。

[在 LinkedIn 关注开发者](https://www.linkedin.com/in/jacquelin-r-915655123/) · [反馈问题或建议](https://github.com/omd-local/obsidian-omd-home/issues) · [参与贡献](CONTRIBUTING.md)

## 支持开发

如果 OMD Home 对你的工作流有帮助，欢迎分享反馈、报告问题，或[在 GitHub 上为项目点 Star](https://github.com/omd-local/obsidian-omd-home)。

赞助完全自愿，用于维护 OMD Home、修复兼容性问题和改进设置指南。是否赞助都不影响插件功能和许可条件。可选的云端 AI 服务仍可能另行收取使用费。

[通过 GitHub Sponsors 赞助项目](https://github.com/sponsors/shion92)

## 许可

[![License: PolyForm Shield](https://img.shields.io/badge/License-PolyForm%20Shield-202124?style=flat-square)](LICENSE)

OMD Home 以 [PolyForm Shield License 1.0.0](LICENSE) 开放源码供查阅，允许公司内部使用。未经版权持有人另行许可，不得使用 OMD Home 提供或推广与 OMD Home 或 OMD 产品家族竞争的产品或服务。

此摘要与许可正文不一致时，以许可正文为准。第三方组件保留各自许可，详见 [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES)。

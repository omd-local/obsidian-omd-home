# 在 Mac 上安装并完成第一次 Capture

[返回 OMD Home 首页](../README.md) · **简体中文** · [English](getting-started-mac.en.md)

> **从 GitHub 测试候选：** 登录 GitHub，按[第 3 节](#manual-install)下载 Home 0.2.3 main CI 构建产物，后端使用已公开的 OMD 0.3.0b5 CLI，按[第 4 节](#install-backend)在 Obsidian 外安装。[Engine PR #16](https://github.com/omd-local/markdown-everything/pull/16) 已并入引擎 `main`；选装 DeepSeek 使用其已验证的 **0.3.0b6 CLI wheel**，见[候选步骤](#deepseek-candidate)。合并不代表已发布 tag、Release 或 Homebrew 更新；基础 Capture 继续用 b5。Home 0.2.3 尚未发布 Release；当前公开发行版仍是 Home 0.2.2／OMD 0.3.0b5。见[候选状态与验收说明](first-install-beta.md)。

按 **准备 Vault → 安装插件 → 安装 OMD 后端 → 保存第一篇网页** 的顺序操作。**本轮候选测试按第 1 → 3 → 4–6 节操作**；第 2 节留待版本发布后使用。语音转录、AI 和 Apple Calendar 都是之后的选装项。

本指南对应 **OMD Home 0.2.3 候选 + 公开 OMD CLI 0.3.0b5 基础 Capture**；DeepSeek 选用 **0.3.0b6 候选**。插件提供 Obsidian 界面，独立后端负责转换；安装插件不会同时安装后端或模型。OMD 的独立浏览器 UI 暂未发布，也不是使用 Home 的前提。

| 你想做什么 | 安装到哪里为止 |
|---|---|
| 先看看 Home、搜索笔记和 Markdown 日历 | 完成第 1 节，再按第 3 节安装候选插件 |
| 把网页或文件保存为 Markdown | 继续完成第 4–6 节 |
| 转录音频、使用 AI、同步 Apple Calendar | 基础 Capture 成功后，再选相应的第 7–11 节 |

## 1. 检查 Mac 并准备 Vault

1. 点屏幕左上角 **苹果菜单 → 关于本机（About This Mac）**，记录芯片和 macOS 版本。CLI 安装遵循 Homebrew 或已有 Python 环境的要求；Apple Calendar 选装功能要求 **macOS 14+**。本指南不提供独立 app 安装包。
2. 已安装 Obsidian 时直接打开。尚未安装时，从 [Obsidian 官网](https://obsidian.md/download)下载 Mac 版，打开下载文件，把 Obsidian 拖到 **Applications / 应用程序**，再从应用程序打开。需要桌面版 **1.11.4 或以上**。
3. **已有 Vault：** 打开自己打算使用 OMD 的资料库。插件是按 Vault 安装的，要始终在同一个 Vault 中操作。
4. **第一次用 Obsidian：** 在资料库管理窗口找到 **Create new vault → Create**，名称填 `OMD Demo`，点 **Browse** 选择自己的 Documents 文件夹，再点 **Create**。已在笔记界面时，可从左下角资料库菜单进入 **Manage Vaults…**。详见[官方资料库说明](https://obsidian.md/help/manage-vaults)。

Vault 就是保存笔记的普通文件夹。打开它后，Obsidian 会创建隐藏的 `.obsidian` 设置目录；**你不需要自己创建这个隐藏目录**。候选安装可从 Obsidian 的文件夹按钮打开插件目录。

本文保留英文按钮名称，方便对应 OMD 当前界面。**Settings / 设置** 可点 Obsidian 左下角齿轮或按 **⌘,** 打开；**⌘** 是 Command，**⇧** 是 Shift，Return 是回车键。

## 2. 版本发布后可选：用 BRAT 安装插件

<a id="install-plugin"></a>

**本轮 PR 候选测试直接去[第 3 节](#manual-install)。** 以下步骤要等 0.2.3 Release 发布后才能使用；BRAT 当前的公开旧版本不包含本轮首次安装修复。

[BRAT](https://community.obsidian.md/plugins/obsidian42-brat) 是另一个第三方社区插件，作者是 **TfTHacker**。它替你下载并放好 OMD Home 文件。**OMD Home 目前尚未上架社区目录，因此这里先搜索 BRAT，再由 BRAT 安装 OMD Home。** 不想安装 BRAT 时，直接用[第 3 节的手动方法](#manual-install)；两种方式选一种即可。

1. 在目标 Vault 打开 **Settings → Community plugins / 社区插件**。如果看到 **Turn on community plugins / 启用社区插件**，先阅读提示并开启。
2. 点 **Browse / 浏览**，搜索 `BRAT`，确认作者为 **TfTHacker**，点 **Install / 安装**，完成后点 **Enable / 启用**。
3. 回到设置，在左侧找到 **BRAT**。找不到时，在 Community plugins 的已安装列表中找到 BRAT，点它的齿轮按钮。
4. 点 **Add beta plugin / 添加 Beta 插件**，把下面这行粘贴到仓库地址输入框：

   ```text
   https://github.com/omd-local/obsidian-omd-home
   ```

5. 点输入框外，等仓库检查和版本列表加载。在 **Select a version / 选择版本** 中选 **0.2.3**，不加 `v`。这是公开仓库，**GitHub token 可以留空，不需要注册 GitHub 账号**。
6. 勾选 **Enable after installing the plugin / 安装后启用此插件**，点 **Add plugin / 添加插件**，等待完成。若没有自动启用，回 **Community plugins → Installed plugins**，刷新列表并打开 **OMD Home** 的开关。
7. 关闭设置，按 **⌘P**，输入 `OMD Home: Open home`，点该命令。

**完成标志：** 看到 OMD Home 页面。接下来[直接去第 4 节](#install-backend)，不用再做第 3 节。插件此时可以打开，但 Capture 仍要安装后端。

选择 **0.2.3** 会固定这个版本，不会自动升级 OMD Home。BRAT 的 **Latest version** 选项和更新检查属于另一种更新方式；不要在首次安装时误选。BRAT 也不会替你安装后端、模型或 Calendar helper。遇到 GitHub 请求额度限制时，可以稍后重试或改用手动方法，不必为了首次安装创建 token。参考 [BRAT 作者指南](https://tfthacker.com/brat-quick-guide)。

## 3. 从 GitHub 下载并安装候选插件

<a id="manual-install"></a>

**已经通过第 2 节看到 Home？跳过本节。** 如果是在已有 Vault 升级，先按[第 12 节](#12-升级备份与演示前检查)备份并停用插件，保留原来的 `data.json`。

### 3A. 下载当前 main 测试包

1. 在这台 Mac 的浏览器登录 GitHub，打开 [main 的 CI 运行列表](https://github.com/omd-local/obsidian-omd-home/actions/workflows/ci.yml?query=branch%3Amain)。选择本次要测试的 main 提交对应、带绿色成功标记的最新 **push** 运行。
2. 在 **Summary / 运行概览** 底部的 **Artifacts** 点击 **omd-home-main-candidate**。这不是 Release 资产；[GitHub 要求登录后才能下载构建产物](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts)。
3. 解压下载的 ZIP，会得到 **omd-home** 文件夹，以及 `SHA256SUMS`、`build-info.json` 和 `TESTING.md`。打开 `omd-home`，里面直接是 `main.js`、`manifest.json`、`styles.css`，无需再解压另一个插件 ZIP。
4. 打开 `build-info.json`，确认 `source_commit` 和 `tested_commit` 都与该 main 运行显示的提交一致，保留这些值和运行链接供反馈。在 Mac 打开 Terminal，输入 `cd `，把解压后的包目录拖入 Terminal，按 Return，再运行 `shasum -a 256 -c SHA256SUMS`；每项都须显示 **OK**。插件文件不包含引擎或模型，也不要求安装 Git、Node.js 或 npm。接着按 **3B** 安装。

构建产物保留 **14 天**。运行必须包含打包流程且实际有可下载产物；较旧的 main 运行可能没有。包已过期或缺失时，检查较新的成功 main 运行并记录它的提交，或反馈运行链接等待重新构建。不要用已合并 PR #8 的旧包代替后来的 main 改动。只有明确测试某个未合并 PR 时，才用其匹配的成功运行中的 **omd-home-pr-candidate**：`source_commit` 应与 `pull_request_head` 一致；`tested_commit` 是实际受测的 merge commit，可能不同，不要与 main 构建混用。

<details>
<summary><strong>版本发布后：也可从 Release 下载三个文件</strong></summary>

打开 [OMD Home 0.2.3 发布页](https://github.com/omd-local/obsidian-omd-home/releases/tag/0.2.3)，展开页面下方的 **Assets**，分别点击这三个文件；也可以直接用下表链接。文件通常出现在 Finder 的 **Downloads / 下载** 中。

| 必需文件 | 下载 |
|---|---|
| `main.js` | [下载 main.js](https://github.com/omd-local/obsidian-omd-home/releases/download/0.2.3/main.js) |
| `manifest.json` | [下载 manifest.json](https://github.com/omd-local/obsidian-omd-home/releases/download/0.2.3/manifest.json) |
| `styles.css` | [下载 styles.css](https://github.com/omd-local/obsidian-omd-home/releases/download/0.2.3/styles.css) |

**不要选 Source code (zip) 或 Source code (tar.gz)。** 无需解压这三个单独文件，也无需用代码编辑器打开。三个文件必须同版本，名称不能多出 `.txt` 或 `(1)`；Safari 或其他浏览器若给重复下载加了后缀，请先确认并改回上表名称。

</details>

### 3B. 从 Obsidian 直接打开安装位置

1. 回到**目标 Vault**，打开 **Settings → Community plugins**，如有需要先开启社区插件。
2. 在 **Installed plugins / 已安装插件** 一行旁找到**文件夹图标** 并点击。Finder 会打开这个 Vault 的插件目录。图标含义见 [Obsidian 官方说明](https://help.obsidian.md/community-plugins)。
3. 在打开的目录中按 **⌘⇧N**，新建一个普通文件夹，名称填 `omd-home`。它已经存在时直接打开，**不要再在里面新建一层同名文件夹**。
4. 在 Downloads 中选中三个下载文件，按 **⌘C**；回到 `omd-home` 文件夹，按 **⌘V**。最终应是：

   ```text
   <your vault>/
   └── .obsidian/
       └── plugins/
           └── omd-home/
               ├── main.js
               ├── manifest.json
               └── styles.css
   ```

   这是位置示意图，**不要把 `<your vault>` 当作要创建的文件夹名**。已有的 `data.json` 和 `omd-eventkit` 留在原处。
5. 回到 Obsidian 的 Community plugins，点已安装列表旁的**刷新图标**。如仍未出现，按 **⌘Q** 完全退出 Obsidian，再重新打开同一个 Vault。
6. 找到 **OMD Home** 并打开开关。关闭设置，按 **⌘P**，运行 **OMD Home: Open home**。

**完成标志：** Home 页面打开。然后去[第 4 节](#install-backend)。

<details>
<summary><strong>找不到文件夹按钮、plugins 不存在，或 Finder 不显示 .obsidian？</strong></summary>

`.obsidian` 只是默认隐藏，不是不能使用的目录。先让 Obsidian 打开过目标 Vault，再按下面的方法操作：

1. 在 Finder 打开**实际的 Vault 文件夹**；新建示例 Vault 时，就是自己选定的 Documents 中的 `OMD Demo`。
2. 按 **⌘⇧.**（Command、Shift 和英文句号）显示隐藏项目，就能看到 `.obsidian`。打开它。操作完可再按同一快捷键隐藏。
3. 如果没有 `plugins`，在 `.obsidian` **内部** 按 **⌘⇧N** 新建普通文件夹 `plugins`；打开它，再新建普通文件夹 `omd-home`。这两个名字都不以句号开头。
4. 如果已经知道自己的 Vault 路径，也可在 Finder 按 **⌘⇧G**，输入现有设置目录的位置，按 Return。**仅当你确实按示例创建了 Vault** 时，才复制下面这行：

   ```text
   ~/Documents/OMD Demo/.obsidian/
   ```

   `~` 代表你的用户目录；Vault 在别处时要用实际位置。**前往文件夹只打开已存在的目录，不会创建目录。** 找不到 `.obsidian` 时，回 Obsidian 确认打开的是这个 Vault；不要在 Downloads 或另一个资料库里另外创建 `.obsidian`。
5. 回到 **3B 的第 4 步** 复制三个文件。

参考：[Obsidian 设置目录](https://obsidian.md/help/data-storage)、[Apple 的 Finder 快捷键](https://support.apple.com/en-sg/102650)。

</details>

## 4. 安装 OMD 后端

<a id="install-backend"></a>

**Capture 需要单独安装本地 OMD CLI；Home 界面、已有笔记和 Markdown 日历可先使用。**
本轮配套后端是已公开的 **0.3.0b5**，不是新的 app 或 `.pkg`。
公开引擎 Release 和 Homebrew formula 仍为 b5；`brew install` 或 `brew upgrade`
不会获得 b6。DeepSeek 请用[第 9A 节](#deepseek-candidate)。
安装步骤见[后端 macOS CLI 指南](https://github.com/omd-local/markdown-everything/blob/main/docs/macos-engine.md)。
Homebrew 及其 Python／转换依赖可能需要 Command Line Tools；本候选没有免除这些系统前置要求。

### 4A. 在 Obsidian 外安装 CLI

在 Home 点 **Needs attention → Download OMD engine**。窗口自动检查 Homebrew、CLT 的实际编译器与 SDK，
以及 Homebrew 能否使用这些工具。有问题时，先按最上方的编号步骤修复；需要命令时点
**Copy repair command**，在 Terminal 粘贴执行。等系统安装窗口显示完成，再回这里点
**Check tools again**。仅有安装记录或 `install requested` 提示不算完成。
没有 Homebrew 时点 **Open Homebrew website**，完成官方安装和 Next steps，再点 **Check Homebrew**。
工具检查通过后，点 **Copy install command**，到 Terminal 粘贴运行。
安装成功后回窗口点 **Check again**；显示 **OMD ready** 后，按钮会变为
**Capture URL or file**。插件不会替你执行安装命令。

已经有可用的兼容 b5 后端时，可以保留它，不必为了测试插件重装。
首次安装时，先按 [Homebrew 官方说明](https://brew.sh/)准备 Homebrew，再在 Terminal 运行：

```bash
brew install omd-local/omd/omd
```

等待安装成功后，再逐行检查：

```bash
command -v omd
omd --version
omd doctor
omd capabilities --json
```

本轮配套验收应记录 **0.3.0b5** 和 protocol **1**。`doctor` 中可选模型、OCR 或转录工具未就绪，
不等于所有基础功能都不可用；按实际要测试的功能处理。若没有可用 `omd`，先完成安装，不继续 Capture。
已有 Homebrew 安装需要升级时使用：

```bash
brew update
brew upgrade omd-local/omd/omd
```

已有源码或 Python 环境安装的用户，继续使用[公开源码安装路线](https://github.com/omd-local/markdown-everything#quick-start)，
不要把两个环境的 Python 和 `omd` 混用。核心支持 Python 3.10+，当前可选文档转换器需要 Python 3.11+；Homebrew 路线使用其配方管理的 Python。

### 4B. 回 Obsidian 检查连接

打开 **Settings → OMD Home → Capture and processing**，点 **Detect OMD** 或 **Check again**。
插件扫描常用 CLI 位置；后端显示 ready 后继续。这里与 AI answers 的 **Check setup** 是两个独立检查。

如果 Terminal 中能运行、Obsidian 却没找到，先重开 Obsidian；仍失败时运行：

```bash
echo "$(brew --prefix omd-local/omd/omd)/bin/omd"
```

把实际输出的完整可执行文件路径填进 **Advanced OMD paths → OMD executable override**，
再点 **Check again**。源码／Python 环境安装则使用 `command -v omd` 的实际路径。
旧 override 不会被悄悄覆盖；清空它可恢复自动发现。不要填源码文件夹或 Python 程序路径到 OMD 字段。
对照版本／能力时，用这个实际 OMD 路径运行 `--version` 和 `capabilities --json`。

### 4C. Command Line Tools／Tahoe 错误仍表示未安装完成

如果出现 **Your Command Line Tools are outdated**、**Xcode alone is not sufficient on Tahoe**，
或之后的 **zsh: command not found: omd**，本次 OMD 安装尚未完成。下载依赖 bottle 并不等于 OMD 安装成功。
`xcode-select --install` 的 **install requested** 也只表示发出了安装请求，不表示已安装或已更新。

先记录完整错误，以及以下诊断输出：

```bash
sw_vers
xcode-select -p
pkgutil --pkg-info=com.apple.pkg.CLTools_Executables
/Library/Developer/CommandLineTools/usr/bin/clang --version
```

回 **Download OMD engine** 点 **Check tools again**，窗口会区分缺失、安装不完整、版本过旧与工具路径问题。
安装记录存在但编译器不存在时，先等安装完成；仍缺文件时，在 **System Settings → General → Software Update**
安装 CLT 更新，或从 [Apple 官方下载](https://developer.apple.com/download/all/?q=Command%20Line%20Tools)
选择[支持当前 macOS 的版本](https://developer.apple.com/support/xcode/)，打开 `.dmg` 并运行其中的 `.pkg`。
只有检测到 CLT 可运行而选中的 Xcode 报错时，窗口才提供切换到 CLT 的命令。
插件只检测、解释和复制命令，不代为安装、接受许可证或修改系统工具路径。仍失败时可展开
**Technical details → Copy diagnostics**，检查内容后用于反馈；也可先测试不依赖 OMD 的功能。

## 5. 确认语言与首次 Capture 选项

首次用英文网页测试时，保留语言默认值即可。需要中文图片 OCR 时，在 **Settings → OMD Home → Capture and processing** 展开 **Recognition defaults**，把 **Image text language** 选为简体或繁体加英文。**Speech language** 默认 **Auto-detect speech**，也可明确选 English / Chinese。

OCR 只影响支持的图片文字识别，不翻译正文，也不表示普通或扫描 PDF 会自动 OCR。单次 Capture 改语言只作用于该项，Retry 保留该项选择；b5 不需要旧 b4 的清空偏好补丁。

## 6. 完成第一次 Capture

<a id="first-capture"></a>

1. 关闭设置。按 **⌘P**，输入并运行 **OMD Home: Capture URL or file**；也可以在 Home 点击同名按钮。
2. 在 **URL, share text, or file path** 输入框粘贴 `https://example.com/`。先不要用需登录的网页或长视频。
3. 关闭 **Polish Markdown** 和 **Review links and tags** 两个 AI 开关，其他可选项先留空。这样无需先装 Ollama。
4. 点 **Capture**。这时才会开始处理。**Current task** 只在执行时显示，快任务可能一闪而过。
5. 完成后到 Home 的 **OMD Inbox**，打开新生成的 Markdown，核对正文和来源链接。

**完成标志：在 OMD Inbox 能打开并读到生成笔记。到这里，基础安装已经完成；后面全部按需选择。**

再试本地文件时，从 Finder 把**一个小型 HTML 或 PDF 文件** 拖到 Capture 弹窗里的 **Drop a local file here** 区域，确认路径已填入，再点 **Capture**。不需要手写路径，也没有另一个 Choose file 按钮。每次只提交一个来源。

笔记通常在 `Sources/<source type>/`，旁边有 `.omd.json` 元数据；`<source type>` 是程序生成的分类，不要自己创建同名占位目录。Capture 会立即写入新笔记；可选链接标签建议要按 **Apply** 才写入，**Done reviewing** 才标记 Reviewed。提交才保存本次开关选择，取消不保存。失败时读 **Needs attention**，修复原因后点 **Retry capture**。

## 7. 选装：Apple Silicon 本地语音转录

**基础 Capture 成功后再做。** 需要 Apple M 系列芯片；MLX 不是 Intel 路线。CLI 的转录功能还需要 ffmpeg、Whisper 和模型。这条选装路线使用 [Homebrew](https://brew.sh/)；只有需要语音转录时才另行安装，并按它自己的要求准备环境。仅转换文档可跳过本节。

在 Terminal 运行下面整个代码框，等每行完成：

```bash
brew install python@3.12 pipx ffmpeg
pipx install --python "$(brew --prefix python@3.12)/bin/python3.12" mlx-whisper
pipx ensurepath
```

按提示**关闭这个 Terminal 窗口，再新开一个**，运行：

```bash
command -v mlx_whisper
```

应显示程序路径。然后按 **⌘Q** 退出并重开 Obsidian；无需填写 Whisper 的程序路径。视频 URL Capture 还需 `yt-dlp`（`brew install yt-dlp`）；下面的本地音频测试无需它。参考官方 [pipx 安装说明](https://pipx.pypa.io/latest/how-to/install-pipx.html)和 [Homebrew Python 配方](https://formulae.brew.sh/formula/python@3.12)。

在 Capture 弹窗的 **Drop a local file here** 区域放入自己有权使用的 **10–30 秒本地音频**，保留 **Auto-detect speech**，关闭两项 AI 开关，再点 **Capture**。默认模型是 `mlx-community/whisper-large-v3-turbo`，第一次使用要联网下载，需磁盘空间和等待时间。**完成标志是 Inbox 笔记中有可人工核对的转录文字**，不是仅看到程序路径。

演示前先成功做一次真实 OMD Capture；单独跑其他 Whisper 示例可能下载不同模型。原始转录无需 Ollama。见 [mlx-whisper 官方说明](https://pypi.org/project/mlx-whisper/)。Intel 用户应参考[后端的其他安装路线](https://github.com/omd-local/markdown-everything#quick-start)，本指南未验证 Intel 的完整转录安装。

## 8. 选装：本地 AI、格式整理和语义检索

1. 从 [Ollama 官网](https://ollama.com/download)下载 Mac app，打开下载文件，把 Ollama 拖进 **Applications**，再从应用程序打开并完成首次设置。若询问安装命令行工具，按提示完成；保持 Ollama 运行。系统要求见 [Ollama Mac 说明](https://docs.ollama.com/macos)。
2. 打开 **Settings → OMD Home → AI answers**，把 **Answer provider** 设为 **Ollama on this computer**，点 **Check setup**。所选文本模型（如 `qwen3:4b-instruct`）缺失时，在 Home 的 **Needs attention** 或设置提示中点 **Copy install command**，到 Terminal 粘贴，按 Return，等待下载完成。

   插件会验证 Ollama 命令行，找到系统或用户 **Applications** 中的 `Ollama.app` 时直接使用内置程序的完整路径；即使 Terminal 找不到 `ollama` 也能运行复制的命令。检测期间先等待。找不到可用命令时，按提示把 Ollama 放进 Applications 并打开；若询问安装命令行工具，允许安装。需要重新安装时点 **Download Ollama**，完成后回 **Check setup** 重试，无需改 PATH、安装 Xcode/CLT 或更改 OMD 的 Python 路径。
3. 选择适合自己的兼容本地文本模型：`qwen3:4b-instruct` 只是可选默认值，无需一定安装它。在 Home 点 **Use another model**，直接跳到缺失模型对应的 **Answer model** 或 **Local writing model** 设置。选已下载模型；需手填时选 **Custom…**，输入准确的本地模型 ID，点 **Save model**，再 **Check setup** 验证兼容性。列表仍旧时运行命令 **OMD Home: Refresh local AI models**。答案与写作模型分别设置。
4. 需要格式整理或链接标签建议时，展开 **Advanced AI controls → Local writing tools**，在 **Local writing model** 选文本模型，再点 **Check setup**。这些写作功能只用本地 Ollama。

   如果选定的答案或写作模型尚未安装，点设置提示旁的 **Copy install command**，在 Terminal 执行这条精确命令，等下载完成后再点 **Check setup**。插件会刷新模型列表并保留原模型和 provider；复制命令本身不会安装模型。
5. 需要语义检索时，在 **Advanced AI controls → Vault retrieval** 开启 **Keyword + semantic search**、选择独立 embedding 模型（如 `bge-m3`），点 **Test semantic search**。模型缺失时点 **Copy install command**，自行在 Terminal 执行经过同一命令行检查的完整路径命令，等下载完成后再点 **Check setup** 和 **Test semantic search**。插件不会下载模型，复制命令也不会执行它。只需关键词检索时关闭该开关，无需 embedding 模型。
6. 关闭设置，在 Home 的 omnibox 输入 `@` 和能从自己测试笔记回答的问题。**完成标志：答案有引用，点击引用能打开原笔记。** Vault Q&A 只读；格式整理先在测试笔记预览，再决定 Apply。上述检查通过后，才在下一次 Capture 开启所需 AI 开关。

保留 endpoint `http://localhost:11434` 即可，无需填写 Ollama 程序路径。自定义地址只接受本机 loopback 和明确端口，保存时要点 **Save endpoint**。模型下载成功不代表适合所有功能，按每项检查结果处理。

本地模型不要求关闭全部 Ollama cloud 功能。若希望 Ollama 自身只用本地模型，可另看[官方 local-only 说明](https://docs.ollama.com/faq#how-do-i-disable-ollamas-cloud-features)；这个设置会同时禁用 Ollama Cloud，不是本指南的必做项。

## 9. 选装：云端答案

云端答案需要独立账号或开发者 API 权限，可能计费；本地 Capture、原始转录、本地写作不需要它。

| Provider | 操作 |
|---|---|
| **Ollama Cloud** | 按[官方 Cloud 指南](https://docs.ollama.com/cloud)完成 `ollama signin` 和云端模型准备；在 AI answers 选 Ollama Cloud，点 Check setup，再选可用模型。Ollama local-only 不能开启。 |
| **OpenAI API / Anthropic API** | 在 AI answers 选对应 provider，把真正的开发者 API key 粘贴到 **Developer key** 密码框，点 **Save & check** 保存到 macOS Keychain 并检查，再选模型。ChatGPT / Claude 订阅不含 API 额度。 |
| **DeepSeek API** | 公开 b5 仍阻断；先按[下方步骤](#deepseek-candidate)安装 b6 候选，再设置 key、开启 **Allow DeepSeek API answers**、运行 **Check setup**，逐题预览并确认。 |

打开当前 provider 的 **Allow … answers** 后，每次提问仍要核对目的地、模型和有限证据片段，再明确同意发送。取消不发送，也不自动换 provider；只发送问题和批准的片段，检索仍在本地。写作、链接标签建议和 embedding 仍用本地 Ollama。

<a id="deepseek-candidate"></a>

### 9A. 选装：用 b6 候选测试 DeepSeek

已验证的开发版数据处理告知修复已整合到 **0.3.0b6 候选**；公开 b5 仍阻断 DeepSeek。基础 Capture 可以继续使用原 b5。

1. 登录 GitHub，打开[最终已验证 CI run 46249262677](https://github.com/omd-local/markdown-everything/actions/runs/46249262677)，从 **Artifacts** 下载 [**omd-engine-pr-wheel**](https://github.com/omd-local/markdown-everything/actions/runs/46249262677/artifacts/15304603905) 并解压。这是已合并 PR #16 的固定测试包，审核 head 为 `6c115890ff7836c63a1705c8457ae001882e4a65`，到 **2026-12-13** 过期。过期或无法下载时，改用下方[已合并源码备用路线](#deepseek-merged-source)，安装后从第 4 步继续。
2. 在 `build-info.json` 核对上述 PR head、tested commit 和运行 URL；安装后 wheel 的 `build_revision` 必须匹配 `build-info.json` 中的 `tested_commit`；该 CI revision 可以不同于最终 squash merge `8f9a722`。进入解压目录，运行 `shasum -a 256 -c SHA256SUMS`，每项应为 `OK`。这验证文件一致性，不代表签名发行。
3. 运行 `python3 --version`，核心需要 Python 3.10+；如需可选 Pillow 13 转换工具，使用 3.11+。缺少 Python 时，从 [python.org 的 macOS 下载页](https://www.python.org/downloads/macos/) 下载并完成安装，重开 Terminal 后再检查。在解压目录运行：

   ```bash
   python3 -m venv "$HOME/.local/share/omd/b6-test"
   "$HOME/.local/share/omd/b6-test/bin/python" -m pip install ./omd-0.3.0b6-py3-none-any.whl
   "$HOME/.local/share/omd/b6-test/bin/omd" --version
   "$HOME/.local/share/omd/b6-test/bin/omd" capabilities --json
   ```

   必须使用新目录；如 `b6-test` 已存在，选另一个新目录并同步替换全部路径。应显示 **0.3.0b6**、protocol **1**，以及 DeepSeek disclosure **ready**。审核日期为 2026-11-18、到期 2027-02-16；到期仍会阻断请求。
4. 返回 **Settings → OMD Home → Capture and processing → Advanced OMD paths**，将 **OMD executable override** 设为该环境 `bin/omd` 的完整绝对路径，展开 `~` 为实际 home 目录。如需 **Python executable override**，使用同环境的 `bin/python`。点 **Check again**，确认插件实际检查的是 b6。
5. 打开 **AI answers**，选择 **DeepSeek API**，开启 **Allow DeepSeek API answers**，通过 **Developer key → Save & check** 保存并检查 key，然后选择实际返回的模型并运行 **Check setup**。选择可用模型，不保证每个账号可用 `deepseek-flash` 或 `deepseek-v4-pro`。
6. 对一条测试笔记提问，在 **Send selected excerpts?** 核对 provider、model、`api.deepseek.com`、选中片段与 **Data handling**。先点 **Cancel**，重新提问并在新 preview 点 **Send and answer**。结果应保留引用；未批准、告知过期或 key/model 检查失败时不发送 Vault evidence。

<a id="deepseek-merged-source"></a>

#### wheel 过期或无法下载：安装已合并源码

用这条路线代替上方第 1–3 步；它固定下载已合并的 commit `8f9a722f97cdcc9fabfc4961af3761ccf01f51c7`，无需 Git 或 Xcode Command Line Tools。若已经成功安装 wheel，跳过本节，不要重建环境。缺少 Python 时先按第 3 步安装；可选 Pillow 13 工具仍需 Python 3.11+。

下面必须使用新环境目录；若 `b6-test` 已存在，换一个新名字并同步替换所有路径：

```bash
python3 -m venv "$HOME/.local/share/omd/b6-test"
OMD_BUILD_REVISION=8f9a722f97cdcc9fabfc4961af3761ccf01f51c7 "$HOME/.local/share/omd/b6-test/bin/python" -m pip install "https://github.com/omd-local/markdown-everything/archive/8f9a722f97cdcc9fabfc4961af3761ccf01f51c7.zip"
"$HOME/.local/share/omd/b6-test/bin/omd" --version
"$HOME/.local/share/omd/b6-test/bin/omd" capabilities --json
```

应显示 **0.3.0b6**、protocol **1**、DeepSeek disclosure **ready**，且此源码路线的 `build_revision` 必须为 `8f9a722f97cdcc9fabfc4961af3761ccf01f51c7`。回到第 4 步选择这个环境，再完成 key、model、**Check setup** 与逐题 preview。本路线不是 PyPI／Release／Homebrew 更新；与 wheel 相同，它不包含文档转换器、OCR、语音或模型。

b6 告知会说明默认磁盘上下文缓存、未使用缓存通常在数小时至数天清理，以及完整 API 留存/存储地点和可用 cache opt-out 的公开说明仍有限；不承诺零留存。发布负责人已于 [2026-12-03 确认真实账号 DeepSeek 验收通过](deepseek-acceptance.md)。11 月 21 日的开发版记录仍保留原日期；本次负责人确认与离线回归分别记录，不表示发布准备代理重新调用了 API。

两条候选安装路线都只含核心 CLI，不含 Python、文档转换器、OCR、语音或模型。若用此环境 Capture，先运行 `"$HOME/.local/share/omd/b6-test/bin/omd" doctor`。只按[手动安装说明](https://github.com/omd-local/markdown-everything#manual-install)中对应来源的可选工具项补装，跳过 clone 和核心／源码安装步骤，保留当前 b6 安装。每条 Python 转换工具命令中的 `pip install` 都改为 `"$HOME/.local/share/omd/b6-test/bin/python" -m pip install`；若前面改过环境目录名，这里也同步替换。可选 Pillow 13 工具需要 Python 3.11+。也可以在 **Advanced OMD paths** 改回原 b5 路径并 **Check again**；不要卸载已有 b5 或使用 `sudo pip`。完整步骤见[候选安装说明（引擎 main）](https://github.com/omd-local/markdown-everything/blob/main/docs/macos-engine.md#test-the-b6-deepseek-candidate)；wheel artifact 内也有 `TESTING.md`。

## 10. 选装：抖音或小红书来源

b5 支持含**恰好一个 HTTP(S) URL** 的抖音或小红书 / Rednote 分享文字。普通网页只贴 URL；平台可能要求登录或限制抓取，不保证每个帖子可用。视频转录仍需第 7 节的程序和模型。

需要登录时，用自己账号导出的 Netscape 格式 `cookies.txt`。在 Finder 找到实际文件，右键后按住 **Option**，选 **Copy … as Pathname / 拷贝为路径名称**，就能复制绝对路径；粘贴到设置时不加引号。见 [Apple 的路径复制说明](https://support.apple.com/en-mn/guide/terminal/apd3cf6fe02-3ec8-48f1-951f-866e52955fc8/mac)。

打开 **Settings → OMD Home → Capture and processing → Social capture access**，把路径填进匹配平台的字段；也可用 Capture 弹窗的 **Site access**。两个平台分别配置，不互相替代。只保存路径；本地 OMD 把匹配 cookie 用于获准的来源平台 HTTPS 请求，不会发给 AI provider。不要把 cookie 文件放入 Vault、GitHub 或问题报告。先用自己浏览器能打开的短内容测试。

## 11. 选装：Apple Calendar

**这是进阶选装，不影响基础 Capture 或 Vault 内的 Markdown 日历。** 同步 Apple Calendar，以及已加入 macOS Calendar 的 Google / Outlook 账户，需要 **macOS 14+、独立 EventKit helper、Calendar 权限和明确选定的日历**。BRAT 和三个标准插件文件都不包含 helper。

### 11A. 编译 helper

目前需要在这台 Mac 上从匹配插件的源码编译。这个选装 helper 需要 Xcode Command Line Tools；Homebrew 后端安装也可能要求当前 CLT。缺少时用 `xcode-select --install` 发出请求，等系统安装真正完成后，再在 Terminal 检查：

```bash
swift --version
```

需要 **Swift 6 或以上**；更旧时先更新开发工具。下面的 helper 脚本直接使用 Swift，**无需为它安装 Node.js 或执行 npm ci**。

下面默认使用的 **0.2.3 tag 要等发布后才存在**。测试 **main CI 候选**时（`source_commit` 与 `tested_commit` 相同），先把 `OMD_HOME_REF` 换成该插件包 `build-info.json` 中的完整、精确提交，不要用会变化的分支或旧 PR 源码。将整个代码框粘贴进 Terminal 并按 Return。它在任何一步失败时停止，不覆盖已有源码目录。如果 `~/Developer/omd-home-0.2.3` 已存在，把 clone 末尾和 cd 中的目录名一起换成同一个新名字。

```bash
(
set -e
OMD_HOME_REF='0.2.3'
mkdir -p ~/Developer
cd ~/Developer
git clone --no-checkout https://github.com/omd-local/obsidian-omd-home.git omd-home-0.2.3
cd omd-home-0.2.3
git checkout --detach "$OMD_HOME_REF"
sh scripts/build-eventkit.sh
open dist
)
```

成功时 Terminal 会输出 helper 版本信息，Finder 打开 `dist` 并显示 **omd-eventkit** 可执行文件；不要双击这个文件。

### 11B. 用 Finder 复制，不用输入隐藏路径

1. 在 `dist` 选中 **omd-eventkit**，按 **⌘C**。
2. 回 Obsidian 的 **Settings → Community plugins**，点文件夹图标，再在 Finder 打开 **omd-home**。
3. 按 **⌘V** 复制 helper，与 `main.js`、`manifest.json`、`styles.css` 放在同一层；保留可执行权限。更新 helper 时先停用 OMD Home，替换后再启用。
4. 回 **Settings → OMD Home → Calendar**，点 **Refresh calendars**，系统询问时授予日历访问权限。
5. 只打开允许 OMD 访问的日历开关，并把一个可写的测试日历设为 **Default calendar**。
6. 关闭设置，按 **⌘P** 运行 **OMD Home: Create event**。填测试标题、Start 和 End，在 **Destination** 选 **Vault + 你的测试日历名称**，点 **Save**。
7. 在 OMD Home 的 Calendar 和系统 Calendar app 核对这个事件，并打开它的 Vault 笔记。只在系统 Calendar 新建一个普通事件，不会自动生成 Vault 笔记。

**完成标志：选中的日历和测试事件能加载并核对。** 双方都修改时需要选择保留哪边。拒绝权限后可到 **System Settings → Privacy & Security → Calendars** 调整。

如果希望 helper 保存在别处，复制实际可执行文件的路径，在 **Calendar → Advanced Calendar helper → Helper override** 中粘贴；不要选源码或 `dist` 文件夹。源码目录被移动后要更新 override。

## 12. 升级、备份与演示前检查

升级前备份整个 Vault，停止 Capture，在 Community plugins 停用 OMD Home。把原 `.obsidian/plugins/omd-home/` 文件夹另存一份，尤其保留 `data.json`（设置）、笔记和已安装 helper。

- **BRAT 安装：** 第 2 节固定在 0.2.3，后续版本不会自动替换它。准备升级时在 BRAT 的插件列表中修改该插件的版本选择；选择要用的新版本后再更新，不必改成 Latest version。
- **手动安装：** 从目标 release 下载同版本三个文件，只替换 `main.js`、`manifest.json`、`styles.css`，保留 `data.json` 和 `omd-eventkit`。不要删除整个插件文件夹来更新。
- **后端：** 按第 4 节通过原有 Homebrew 或源码／Python 环境路线升级；插件不代为更新。先停止任务，升级后重新检查版本和能力。
- **Calendar helper：** 有更新时按第 11 节从匹配 tag 重新编译并替换。

重新启用插件并重开 Obsidian，检查 OMD 及实际使用的 AI / Calendar。回退时停用插件，恢复备份文件和设置，不删除笔记。不要用演示 Vault 的设置覆盖自己的资料库。

| 演示项目 | 完成标志 |
|---|---|
| 基础 Capture | 简单网页和一个本地 HTML／PDF 都能在 Inbox 打开，来源正确 |
| 转录（若使用） | 实际 OMD Capture 已下载所用模型，短音频文字已人工核对 |
| 本地 AI（若使用） | Check setup 通过，答案引用能打开，修改先预览 |
| Calendar（若使用） | helper 可执行、权限通过、仅选定日历参与，测试事件可核对 |

## 常见问题

| 卡住的位置 | 下一步 |
|---|---|
| 社区目录搜不到 OMD Home | 当前尚未上架；按第 2 节搜 BRAT，再添加 OMD Home 仓库；或第 3 节手动安装。 |
| BRAT 没出现版本列表或请求被限流 | 核对仓库地址，点输入框外并等待；稍后重试，或用手动方法。公开仓库不要求 token。 |
| Finder 看不到 .obsidian，或前往文件夹找不到路径 | 优先点 Obsidian 的插件文件夹图标；再看第 3 节展开的备用步骤，确认是实际 Vault。 |
| Installed plugins 没有 OMD Home | 确认同一个 Vault、三个文件名和一层 omd-home 目录；刷新列表，必要时 ⌘Q 后重开。 |
| Terminal 找不到 omd | 安装可能未完成或当前 PATH 不包含 CLI；按第 4 节核对 Homebrew 安装结果和实际可执行路径，再回 Home 点 Check again。 |
| OMD 没检测到或版本旧 | 看第 4 节诊断，更新后回 Capture and processing 点 Check again；不要用 AI 的检查按钮代替。 |
| OCR 语言包缺失 | 用 tesseract --list-langs 检查并安装所需包；不要靠清空偏好来掩盖缺失依赖。 |
| mlx_whisper 不可用 | 检查 Apple Silicon、pipx 和程序路径，重开 Obsidian，再做短音频 Capture。 |
| Terminal 找不到 ollama | 打开 Ollama app，完成首次 CLI 设置并新开 Terminal；不改 OMD/Python override。 |
| AI 检查失败 | 保持 Ollama 运行，确认模型已下载；在 AI answers 点 Check setup，文本和 embedding 分别检查。 |
| 完成后 Current task 消失 | 卡片只显示执行中工作，到 Inbox 打开结果。 |
| 网页拒绝访问或需登录 | 换无需登录的公开页，或 Capture 自己获准保存的本地副本；特定平台按第 10 节配置。 |
| Calendar 没有结果 | 看 helper 是否放对目录或 override 是否指向文件，检查系统权限，再 Refresh calendars 并选择日历。 |

反馈提供插件和 OMD 版本、Mac 芯片、失败步骤、错误文字；需要时附诊断输出，先移除个人路径。不要附整个 Vault、API key 或 cookie 内容。

## 开发者：固定版本源码构建

普通用户无需构建插件。开发者准备 Git、Node.js/npm 后，可在 **0.2.3 tag 发布后**使用下面代码复现该版本。测试 **main CI 候选**时（`source_commit` 与 `tested_commit` 相同），先把 `OMD_HOME_REF` 换成插件包 `build-info.json` 中的完整、精确提交；会变化的分支或旧 PR #8 源码可能与已安装插件不同。

```bash
(
set -e
OMD_HOME_REF='0.2.3'
git clone --no-checkout https://github.com/omd-local/obsidian-omd-home.git
cd obsidian-omd-home
git checkout --detach "$OMD_HOME_REF"
npm ci
npm run build
)
```

结果仍是三个插件文件，不安装后端或模型。成功的 main CI 包是测试产物，不代表 Release 已发布；复现候选时应保留精确源码 commit。桌面验收见 [manual test plan](manual-test-plan.md)。

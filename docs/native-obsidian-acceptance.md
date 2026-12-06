# 在另一台 Mac 验收原生 Obsidian 界面

这份清单用于在另一台 laptop 上，从 GitHub 下载候选插件，完成安装、第一次 Capture 和界面回归。测试对象是 **Home 0.2.3 候选 + OMD CLI 0.3.0b6**；这里记录的是待执行步骤，不是已经通过的原生界面测试。版本、变更与自动检查见[更新日志](update-log.md)。

先完成第 1–7 节的基础路线，再做第 8–11 节回归；AI、音频和 Calendar 按实际安装情况选测。英文名称与插件界面对应。全程使用独立测试 vault；不需要 Git、Node.js、npm、SSH 或手机配对。

## 本轮首次使用 UX 补充检查

这些是本轮待执行的原生检查；代码／mock 测试通过不代表此表已通过。实际执行记录见 [UX 整改日志](ux-remediation-2026-12-06.md)。

**候选来源：** 2026-12-06 这轮 UX 修改目前只有本地 `omd-home-0.2.3-ux-20261206-local.zip`，尚未推送 GitHub；请按该包内 `TESTING.md` 安装及校验，不要用旧 PR #10／main 产物验收新功能。下面第 2 节的 GitHub 下载流程，要等这轮修改推送并产生成功构建后再使用。

| 场景 | 操作与通过标准 |
| --- | --- |
| 旧欢迎笔记 | 保留自己的编辑，运行 **OMD Home: Open setup guide**，或在 OMD 设置顶部点击 **Open setup guide**。弹窗显示当前安装步骤，原笔记不被改写、不自动重开。旧笔记中的旧标题不会自动删除。 |
| 新欢迎笔记 | 全新 vault 启用插件，阅读视图中只有一个欢迎标题；按四步完成 Capture，AI 保持关闭。 |
| 空模型目录 | 点击 Inbox **Review** 后尝试生成：错误说明具体受影响功能和实际选中模型，提供完整命令或可执行的设置路径。安装后 **Check setup**，再次主动运行原操作；原草稿保留。不要只运行 `ollama pull`。 |
| 安装弹窗 | **Copy install command** 和 **Copy version command** 均复制完整命令，只显示一处局部反馈。按钮上方没有孤立分隔线；**Check tools again** 检查工具，**Check OMD connection** 检查引擎。连接成功后才出现 **Capture URL or file**。 |
| 时间 | Home、设置反馈和采集笔记的 Source 引用块在阅读视图中显示设备本地时间；悬停可查看精确 UTC。原始 Markdown、Properties、源码和 Live Preview 中的时间未改写。 |
| 视觉和键盘 | 默认浅色／深色主题和窄窗口分别检查；命令不撑出弹窗，Tab 可到达按钮与折叠项，复制失败可选中命令手动复制，检查失败可重试。 |

## 1. 记录环境，创建全新 vault

1. 在 **苹果菜单 → 关于本机 / About This Mac** 记录芯片、macOS 版本；在 Obsidian 的 **Settings → General** 记录 Obsidian 版本。桌面版最低为 **1.11.4**。未安装时，从 [Obsidian 官网](https://obsidian.md/download)下载 Mac 版，按下载文件中的说明放入 Applications，再打开。
2. 在 Obsidian 的 vault 菜单选择 **Manage Vaults… → Create new vault → Create**。在 **Vault name** 填 `OMD Native QA`，用 **Browse** 选择本机 Documents 下的独立位置，再点 **Create**。参考[官方 vault 指南](https://obsidian.md/help/Files%20and%20folders/Manage%20vaults)。
3. 保持默认主题，先不安装其他插件、不添加 CSS snippets、不启用同步。这样首次欢迎与拖拽结果容易判断。

**通过标准：** 当前打开的是一个从未启用过 OMD Home 的新 vault。另一台电脑曾经用过的 vault 可以另做升级测试，不能代替首次启动测试。

## 2. 从 GitHub 下载匹配的插件测试包

1. 登录 GitHub，打开 [main 的 CI 运行列表](https://github.com/omd-local/obsidian-omd-home/actions/workflows/ci.yml?query=branch%3Amain)。PR #10 合并后，选择包含本轮更新、绿色成功的 **push** 运行；记录运行网址和完整 commit SHA。
2. 进入运行的 **Summary → Artifacts**，下载 **omd-home-main-candidate**，解压 ZIP。构建产物保留 14 天，下载需要 GitHub 登录；过期时选更新的成功 main 运行。不要选仓库的 **Code → Download ZIP** 或旧 PR #8 的包。
3. 包内应有：

   ```text
   SHA256SUMS
   build-info.json
   TESTING.md
   omd-home/
     main.js
     manifest.json
     styles.css
   ```

4. 打开 `build-info.json`：main 包的 `source_commit`、`tested_commit` 应都等于所选 main 运行的提交；`plugin_version` 应为 `0.2.3`。保留这个文件。
5. 打开 Terminal，输入 `cd `，将解压后的包目录从 Finder 拖入，再按 Return，运行：

   ```bash
   shasum -a 256 -c SHA256SUMS
   ```

   五项都应显示 **OK**。任何一项不同，先停止安装并保留下载链接。

Home 0.2.3 尚未发布 Release 时，不使用未来的 Release 下载链接或 BRAT 的旧公开版本代替本轮候选。只有专门测试未合并 PR 时才使用 **omd-home-pr-candidate**：这时 `source_commit` 应等于 `pull_request_head`，`tested_commit` 可以是另一个受测 merge 提交。两种身份不要混记。

## 3. 安装并检查第一次欢迎

1. 在新 vault 打开 **Settings → Community plugins → Turn on community plugins**，按提示开启社区插件／关闭 **Restricted mode**。插件列表的开关、刷新和文件夹图标见[官方社区插件说明](https://github.com/obsidianmd/obsidian-help/blob/master/en/Extending%20Obsidian/Community%20plugins.md)。
2. 点击 **Installed plugins** 一行旁的文件夹图标。将解压包里的整个 `omd-home` 文件夹复制到这个目录；最终位置应是：

   ```text
   OMD Native QA/.obsidian/plugins/omd-home/main.js
   OMD Native QA/.obsidian/plugins/omd-home/manifest.json
   OMD Native QA/.obsidian/plugins/omd-home/styles.css
   ```

   不要变成 `omd-home/omd-home/main.js`。`SHA256SUMS`、`build-info.json`、`TESTING.md` 留在下载目录。
3. 找不到文件夹按钮时，在 Finder 打开实际 vault 文件夹，按 **⌘⇧.** 显示 `.obsidian`，在其中创建普通文件夹 `plugins`，再放入 `omd-home`。`.obsidian` 应由 Obsidian 打开这个 vault 后生成，别在 Downloads 中另建一个。
4. 回到 Community plugins，刷新已安装列表，启用 **OMD Home**。未出现时，**⌘Q** 退出 Obsidian，再打开同一个 vault。确认列表里的版本为 **0.2.3**。
5. 检查自动打开的 `OMD Home/Welcome to OMD Home.md`。在阅读视图中，Obsidian 显示文件名标题时，只出现一次 **Welcome to OMD Home**；正文从 **Before you begin** 开始。
6. 点击欢迎笔记里的 **Open OMD settings**，应进入 OMD Home 设置。检查主线是检查后端、安装后端、Capture、打开结果；音频、AI、Calendar 在后面标为可选。

**通过标准：** 插件启用成功，无白屏；欢迎笔记标题不重复，设置链接可用。若关闭了 Obsidian 的 inline title，正文不会另补一个同名一级标题。

## 4. 检查缺少后端时的引导

如果这台 Mac 尚未安装 OMD，在安装前先测：

1. **⌘P → OMD Home: Open home**。
2. 在 **Needs attention** 点击 **Download OMD engine**。
3. 窗口应检查 Homebrew 和 Command Line Tools。没有 Homebrew 时应有 **Open Homebrew website**；工具有问题时应给出修复步骤、**Copy repair command**、**Check tools again**。
4. 点 **Copy install command**。确认只是复制，未自动运行 Terminal、安装器或权限提示；稍后由你粘贴执行。

**通过标准：** 用户能看到下一步；检测中与失败状态明确；关闭窗口后，不应再出现属于已关闭窗口的迟到更新。已有正常后端时可以将本项记为 **NOT RUN**，不必卸载它。若专门模拟缺失，先记下原 override，临时填一个不存在的路径，测试结束立即恢复。

## 5. 在这台 Mac 安装／升级 b6 引擎

首次安装，按 [Homebrew 官网](https://brew.sh/)准备 Homebrew，完成其 **Next steps**，再运行：

```bash
brew install omd-local/omd/omd
```

已经通过 Homebrew 安装 OMD 时，改为：

```bash
brew update
brew upgrade omd-local/omd/omd
```

等待成功，然后逐行执行并保存输出：

```bash
command -v omd
omd --version
omd capabilities --json
omd doctor
```

**通过标准：** 版本为 **0.3.0b6**，protocol 为 **1**，`build_revision` 为：

```text
36a489057aff4c99dcc919178014aaa7879f29f3
```

如果出现 **Your Command Line Tools are outdated**、**Xcode alone is not sufficient on Tahoe** 或 `omd` 无法运行，安装仍未完成。`install requested`、下载完 bottles 都不等于安装成功。回 **Download OMD engine** 查看修复步骤；完成系统安装后再 **Check tools again**。不要反复接受许可证或安装完整 Xcode 来代替确认问题。

Homebrew 路线受阻时，可以改用[公开 b6 Release wheel 备用路线](getting-started-mac.md#python-wheel)，无需两条都做。该指南包含校验、独立 Python 环境与连接方法；网页/PDF/Office 转换还需按[引擎 wheel 指南](https://github.com/omd-local/markdown-everything/blob/main/docs/macos-engine.md#install-the-release-wheel-in-an-isolated-environment)安装实际需要的转换器。只装核心 wheel 不代表文档转换工具已经齐备。保留实际使用的环境，不用 `sudo pip`。

若机器装有多个 OMD，后面的版本检查都使用最终选中的**绝对可执行路径**，不能只凭 Terminal 中另一个环境的 `omd` 判断。

## 6. 回 Obsidian 检查连接

1. **Settings → OMD Home → Capture and processing → Detect OMD** 或 **Check again**。
2. 检查中应有 **Detecting...**；成功后应显示 ready，并出现 **OMD is ready.**。
3. 找不到时，展开 **Advanced OMD paths**，将这台 laptop 上确认过的绝对路径填入 **OMD executable override**。Homebrew 可运行下方命令查路径；wheel 路线使用该环境的 `bin/omd`：

   ```bash
   echo "$(brew --prefix omd-local/omd/omd)/bin/omd"
   ```

4. **Python executable override** 留空。离开输入框后重新检查，再用这个实际 OMD 路径运行 `--version` 和 `capabilities --json`，确认与第 5 节一致。

**通过标准：** 插件连接到同一个 b6。可选 OCR、转录或模型未安装时，提示应说明受影响功能；基础 Capture 不要求先安装 Ollama。这里的 **Check again** 与 AI 的 **Check setup** 是不同检查。

## 7. 完成第一篇网页 Capture

1. **⌘P → OMD Home: Open home**，点击首页的 **Capture**。应打开标题为 **Capture URL or file** 的弹窗。
2. 在 **URL, share text, or file path** 输入：

   ```text
   https://example.com/
   ```

3. 明确关闭 **Polish Markdown** 和 **Review links and tags**。第二项当前默认开启，所以两项都要亲自确认。
4. 点击 **Capture**。回 Home 查看 **Current task → Active now**；任务很快时可能来不及截图，不应因此判失败。
5. 等待完成通知 **Capture saved to OMD Inbox: …**。通知是文本，不是打开笔记的按钮。
6. **⌘P → OMD Home: Open home → OMD Inbox**，点击新笔记的**标题**。

**通过标准：** 打开真实 Markdown，包含 Example Domain 的正文和 `https://example.com/` 来源链接；文件位于 `Sources/Web/` 下。Home 的任务不再保持运行，完成记录进入 **Recent activity**。没有要求下载模型或输入 API key，也没有生成空的“成功”笔记。保存结果截图与实际文件路径。

## 8. 验证重启、Review 与失败恢复

| 用例 | 操作 | 通过标准 |
|---|---|---|
| 欢迎只出现一次 | 在欢迎笔记中加一句 `QA edited`；停用再启用插件，再退出并重开 Obsidian | 不再次自动弹出欢迎；已有文字不被覆盖。仅在测试 vault 中可另测删除欢迎笔记后重启，它不应被重新创建 |
| 设置与结果保留 | 重开同一 vault，再打开 OMD Home | executable 设置和已 Capture 的笔记保留 |
| Review 入口 | 在 OMD Inbox 对刚才的笔记点击 **Review** | 打开该笔记和右侧 OMD review pane；不直接生成 AI、不直接标成已审阅 |
| 非法输入 | 打开 Capture，输入 `hello` 并提交，再测空输入 | 原输入保留；就地显示错误，不开始后台任务。普通非法内容提示 **Enter one HTTP(S) URL or an absolute local file path.**；修正后能继续 |
| 多个链接 | 在输入中放两个 HTTP 链接并提交 | 提示只保留一个链接，不悄悄只处理其中一个 |
| 真实处理失败 | 提交一个确认不存在的绝对文件路径，例如 `/tmp/omd-qa-file-that-does-not-exist.pdf` | **Needs attention** 有时间、来源和具体错误；Inbox 没有虚假成功记录 |
| Retry | 点击上述失败卡的 **Retry capture** | 重开弹窗并保留原请求，而非立刻自动执行；改成有效网页后再 **Capture** 能成功，并清除对应失败卡 |
| Cancel | 用一个足够慢、受支持的测试来源开始 Capture，出现 **Cancel** 时点击 | 运行结束，**Recent activity** 显示 `cancelled`，不新增失败重试卡；最终不可取消写入阶段不再显示 Cancel。若没有合适慢任务，记 **NOT RUN**，不要只凭按钮存在判通过 |

## 9. 回归两个拖拽问题

### 9A. Finder 文件 → Capture／首页 Omnibox

1. 准备一个小 HTML 文件，并准备 PNG 与 PDF，文件名至少包含一个空格或中文，例如 `截图 测试.png`、`文档 测试.pdf`。
2. 打开 **Capture URL or file**，从 Finder 把文件拖到 **Drop a local file here**。
3. 应填入完整绝对路径，空格／中文保留，且不会自动开始 Capture。逐个测试，别一次拖入多个文件。
4. 关闭弹窗，把同一个文件拖到 Home 的 Omnibox。应打开已填好路径的 Capture 弹窗；仍需点击 **Capture** 才开始。
5. 对 HTML 关闭两个 AI 开关并 Capture，检查生成笔记正文与来源。PNG/PDF 在这里先验证路径交接；图片 OCR 或具体 PDF 转换依赖另按实际工具选测，不因未装 OCR 就把拖拽路径判为失败。

**通过标准：** 两个入口都能接收本地文件，路径没有变空、截断、乱码或变成普通网页文字；没有意外自动处理。

### 9B. cookies.txt → 设置与 Capture 弹窗

1. 只为界面测试准备两个不含登录凭据的普通文本文件，例如 `qa-cookies.txt`、`qa-cookies-2.txt`。不要为此导出真实账号 cookies，也不需要访问社交网站。
2. **Settings → OMD Home → Capture and processing → Social capture access**，分别对 **Douyin cookies** 和 **Xiaohongshu / Rednote cookies** 拖入一个文件。
3. 应显示绝对路径和 **Clear**。离开设置再回来，路径应保留；这里只保存路径。
4. 同时拖入两个文件，应提示 **Drop one local cookies.txt file.**，并保留原路径。
5. 在 **Capture URL or file → Site access** 的同名两项重复单文件和双文件测试；弹窗内应保留原草稿路径，拒绝双文件。用 **Clear** 清空后关闭弹窗，不提交虚假 cookies 去采集网站。
6. 回设置将测试路径 **Clear**，避免影响之后的真实使用。

**通过标准：** 单文件可填入、双文件明确拒绝、旧值不会误清空，Clear 生效。此项验证路径拖拽，不证明网站登录或 cookies 内容有效。

## 10. 检查视觉、键盘和操作反馈

在 **Settings → Appearance** 分别使用浅色／深色模式，再将窗口缩窄，检查以下各项；每个主题至少保留一张 Home 与 Capture 弹窗截图。

- Home 的 **Capture**、搜索、**OMD Inbox** 容易找到；宽窗下 **Needs attention** 在 Inbox 左侧，窄窗下按顺序堆叠，按钮不被遮挡。
- **Current task** 区分 **Active now** 与 **Recent activity**；错误在 **Needs attention** 有恢复动作，不会一直被误认为正在运行。
- 弹窗、设置描述与下拉项不溢出；长路径、中文和较长标题仍可辨认；窄窗能滚动到末尾。
- 用 **Tab / Shift+Tab** 移动焦点，焦点可见；输入与主要按钮可用键盘操作，**Escape** 能关闭空闲 Capture 弹窗。
- 搜索不存在的笔记时有明确空结果提示；搜索已有笔记能打开结果。页面不因可选 AI 缺失阻止普通笔记操作。
- 同一个动作在 Home、弹窗和设置中的名字与含义一致；复制、检测、运行、完成、失败、取消有可辨认反馈。

## 11. 可选功能，按已准备的环境选测

**本地 AI／缺失模型引导。** 按[本地 AI 指南](getting-started-mac.en.md#8-optional-local-ai-formatting-and-semantic-search)安装 Ollama。**AI answers → Answer provider → Ollama on this computer → Check setup**。选中模型缺失时，应有 **Copy install command**、**Use another model** 和 **Check setup**；复制只给出命令，由你在 Terminal 执行下载，完成后再回 **Check setup**。模型名必须与选中项一致。语义搜索还要 **Test semantic search**。不需要为了基础 Capture 下载 `qwen3:4b-instruct`；没有环境时记 NOT RUN。

**DeepSeek。** release owner 已于 **2026-12-03** 确认真实账号验收通过，见[验收记录](deepseek-acceptance.md)。本轮可另测新候选的设置、opt-in、key/model 检查和证据预览取消；无需为了重复旧清单再发付费请求。若主动测试真实请求，应单独记录当前引擎路径、版本和结果；每次发送前仍应有数据预览与明确同意。截图不要含 key。

**音频转录／缓存。** 只有具备[转录工具与模型](getting-started-mac.en.md#7-optional-local-transcription-on-apple-silicon)时才测。打开 **Review transcript**，核对[音频披露](../README.md#privacy-and-failure-boundaries)：系统临时目录可能产生处理副本；完整音频还可能缓存于 `<vault>/<configDir>/plugins/omd-home/transcript-repair-cache/<session>/source.m4a`，默认 configDir 是 `.obsidian`。关闭 review 会尝试清理；崩溃或删除失败可能残留，启动不自动清扫，包含该目录的备份／同步可能复制音频。停止处理、关闭 review 后才能删旧 session／cache；保留笔记、`data.json` 和其他插件文件。未配置转录时可只核对披露，将处理验证记 NOT RUN。

**Calendar。** Markdown 事件与 Apple Calendar 同步分开验；[Apple Calendar helper](getting-started-mac.en.md#11-optional-apple-calendar)要求 macOS 14+，权限由用户明确授予。macOS 14+ 不是所有核心 Home 功能的统一最低要求。不准备同步时不用安装 helper。

## 12. 填写验收结果

把下面模板复制到测试 vault 的普通笔记，逐项填实际结果。**PASS** 表示亲自操作且符合标准；**FAIL** 写复现步骤；没有执行的项目一律 **NOT RUN**。某台 Mac 的通过结果不代表最低 Obsidian 版本、Intel 或所有 macOS 都已通过。

```text
日期／测试人：
Mac 芯片／macOS：
Obsidian 版本：
新建 vault 名称／本地位置：
Home 版本：0.2.3
GitHub CI run URL／artifact 名称：
source_commit：
tested_commit：
SHA256SUMS：
OMD 绝对路径：
OMD 版本／protocol／build_revision：
安装路线：Homebrew / wheel / 已有环境

新 vault 安装与欢迎标题：PASS / FAIL / NOT RUN
欢迎只出现一次、内容保留：PASS / FAIL / NOT RUN
缺少 OMD／CLT 修复引导：PASS / FAIL / NOT RUN
b6 连接与版本一致：PASS / FAIL / NOT RUN
example.com 首次 Capture／实际笔记路径：
Review 打开笔记与侧栏：PASS / FAIL / NOT RUN
非法输入／多个 URL：PASS / FAIL / NOT RUN
真实失败／Retry 草稿恢复：PASS / FAIL / NOT RUN
Cancel：PASS / FAIL / NOT RUN
PNG／PDF／HTML 拖拽两个入口：PASS / FAIL / NOT RUN
cookies 路径拖拽、双文件拒绝、Clear：PASS / FAIL / NOT RUN
浅色／深色／窄窗／键盘：PASS / FAIL / NOT RUN
重启后的设置与笔记：PASS / FAIL / NOT RUN
可选 AI／DeepSeek／音频／Calendar：分别填写

失败项目：操作 → 预期 → 实际
截图／脱敏日志：
```

基础路线与两个拖拽回归有 FAIL 时，先记录并修复，不把候选标为原生验收完成。分享日志前移除 API key、真实 cookies、私人笔记正文和无关用户路径。通过后保留原始结果，供最终 Release 与社区目录提交核对；合并到 main 本身不等于已上架目录。

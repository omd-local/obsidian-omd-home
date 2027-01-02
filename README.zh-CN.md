[English](README.md) · **简体中文**

<img src="docs/assets/omd-home-icon.png" alt="OMD Home 图标" width="48" align="right">

# OMD Home

**把收藏的资料变成自己的知识。**

把文章、PDF 和其他资料保存为自己 Obsidian 库里的 Markdown。按自己的节奏审阅，联系自己的想法，需要时回到原始出处。

**本地优先 · AI 可选 · 出处可追溯 · 人工审阅**

[**获取 OMD Home**](https://community.obsidian.md/plugins/omd-home) · [Mac 安装](https://omd-docs.shionshine.workers.dev/zh/install/) · [看看怎么用（两分钟视频）](https://www.youtube.com/watch?v=6Nz8RxuUlZI)

OMD Home 0.2.9 · Obsidian 桌面版 1.11.4+ · Capture 需要独立安装的 [OMD Engine](https://github.com/omd-local/markdown-everything)。基础采集和审阅无需 AI 账号。

### 一次真实采集，留下一条证据

采集自 [美国地质调查局 Gold, 2026](https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-gold.pdf)。

| 原始 PDF | 保存后的 Markdown |
|---|---|
| In 2025, domestic gold mine production was estimated to be 160 tons… | In 2025, domestic gold mine production was estimated to be 160 tons… |
| Gold, Mineral Commodity Summaries 2026 | `usgs-gold-2026.md` · `source_type: pdf` · `omd_home_status: inbox` |

<sub>真实采集摘录，Home 0.2.9 + Engine 0.3.0b7，2027-01-01。完整笔记保留本地来源路径。引用前请核对提取的排版。</sub>

<a href="docs/assets/omd-home-preview.png"><img src="docs/assets/omd-home-preview.png" alt="Obsidian 中的 OMD Home，展示近期日程、采集操作与 Inbox 中待审阅的 Markdown 笔记" width="960"></a>

<sub>采用示例内容的 Home 编辑预览，私人标题已替换。</sub>

<a id="关于"></a>

## 为什么做 OMD

一周前收藏了一篇文章，还记得那个观点，却找不到原文。OMD 给收藏的资料一个暂存的地方，让你有空时慢慢审阅，需要时还能回到原始出处。

你的笔记以普通 Markdown 的形式保存在自己的 Obsidian 库里。什么时候审阅完成、添加哪些链接和标签、是否使用 AI，都由你决定。OMD Home 是处理笔记的工作空间，OMD Engine 负责资料转换。

<a id="从网页到-markdown-笔记"></a>
<a id="从-capture-到-inbox"></a>

## 从一份收藏，到自己的笔记

[在官网观看可控制播放的短演示](https://omd-docs.shionshine.workers.dev/zh/#workflow)。

### 保存资料

在 Home 打开 **Capture**，粘贴公开网址或拖入本地文件。OMD Engine 把资料转换为 Markdown，并保留原网址或文件路径。生成的笔记会出现在 OMD Inbox，等待阅读。

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/brand-demos/capture.png">
  <img src="docs/assets/brand-demos/capture.webp" alt="通过 Capture 保存资料，并在 OMD Inbox 中找到生成的 Markdown 笔记" width="960">
</picture>

<sub>2027-01-01 · Home 0.2.9 + Engine 0.3.0b7 · 真实采集公开 USGS Gold PDF 到 Inbox。</sub>

### 审阅 Inbox

点击 **Review** 打开笔记，读完材料，再决定如何整理。配置本地 AI 后，可以通过 **Generate suggestions** 查看标签及链接建议。需要写入所选修改时点击 **Apply suggestions**。处理完成后点击 **Done reviewing**。

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/brand-demos/review.png">
  <img src="docs/assets/brand-demos/review.webp" alt="在 OMD Inbox 中阅读笔记、查看可选建议并决定审阅状态" width="960">
</picture>

<sub>2027-01-01 · Home 0.2.9 + Engine 0.3.0b7 · 本地 qwen3:4b-instruct，等待时间剪短。仅应用一个选中的标签，Done reviewing 改变审阅状态。面板显示建议可能不完整。</sub>

### 找回原始出处

写作时在 **Recent notes** 找到这篇已审阅的笔记。通过 **Source** 链接或记录的文件路径回到原始材料，核对需要引用的内容。Inbox 是待审阅视图，Markdown 笔记仍在原保存位置。

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/brand-demos/revisit.png">
  <img src="docs/assets/brand-demos/revisit.webp" alt="再次找到已审阅的笔记，并借助来源信息回到原始资料" width="960">
</picture>

<sub>2027-01-01 · Home 0.2.9 + Engine 0.3.0b7 · 从 Recent notes 打开已审阅笔记，通过 Source 链接在 Obsidian Web viewer 找回芝加哥联储原文。自动提取的文件名仍为 `464`，导航文字和缺图提示仍需审阅。</sub>

[跟着完整教程操作](https://omd-docs.shionshine.workers.dev/zh/#web-guide) · [采集与审阅参考](docs/home-reference.zh-CN.md#采集来源决定要应用的修改)

<a id="核心工作流"></a>
<a id="一个入口四个空间"></a>
<a id="四个空间共用你的-markdown-内容"></a>
<a id="采集来源决定要应用的修改"></a>
<a id="改善笔记保留来源"></a>
<a id="向仓库提问查看依据"></a>

## 需要时，探索更多功能

### 向笔记库提问，核对来源

在 Omnibox 输入 `@`，针对笔记提出问题。只读回答面板会展示引用笔记和检索模式。使用答案前，打开引用笔记，进一步核对原始材料。

可以通过本机 Ollama 使用本地 AI，也可以选择云端提供商，预览本次将发送的问题及选定证据后逐次授权。

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/brand-demos/ask.png">
  <img src="docs/assets/brand-demos/ask.webp" alt="向笔记库提问，并在回答面板中核对引用的笔记" width="960">
</picture>

<sub>2027-01-01 · Home 0.2.9 + Engine 0.3.0b7 · 本地 qwen3:4b-instruct，关键词检索。本次问题从一篇检索到的 USGS 笔记得到 160 公吨的答案，打开引用笔记即可核对。</sub>

[查看 Ask 实测例子与适用边界](https://omd-docs.shionshine.workers.dev/zh/ask-tests/#example) · [模型、检索和云端回答设置](docs/home-reference.zh-CN.md#local-ai-and-cloud-answers)

### 让笔记更容易回查

在 Home 查看 Inbox、近期笔记、置顶笔记、标签和日程。Omnibox 还集合了仓库搜索、快速笔记、命令、Capture 和录音。需要整理笔记结构时，可以按需使用本地格式整理或转录修复工具，审阅建议后再应用修改。

<a id="日历同步冲突由你决定"></a>

### 安排研究时间

在自己的库中创建 Markdown 日程。Mac 用户可以按需通过日历组件连接明确选中的 Apple Calendar 日历。两份关联日程都发生修改时，由你决定保留哪一份。

[Home、Omnibox 和 Calendar 完整功能](docs/home-reference.zh-CN.md#核心工作流) · [Apple 日历设置](docs/home-reference.zh-CN.md#apple-日历设置)

<a id="install"></a>

## 安装

### 1. 安装 Obsidian 插件

在 Obsidian 桌面版打开 **Settings > Community plugins > Browse**，搜索 **OMD Home**，选择仓库为 `omd-local/obsidian-omd-home` 的条目，然后点击 **Install** 和 **Enable**。打开命令面板，运行 **OMD Home: Open home**。

如果目录没有匹配项，请[手动安装已发布的 0.2.9 Release](docs/home-reference.zh-CN.md#from-a-github-release)。公开的两种安装路线均无需 GitHub 账号、Git 或 Node.js。

<a id="2-为采集安装本地-omd-后端"></a>
<a id="2-按需安装一次-companion"></a>

### 2. 需要采集时，连接 OMD Engine

Mac 用户请按 [OMD Companion](docs/companion-install.zh-CN.md) 指南安装。使用采集功能时选择 **Capture + Calendar**，仅用 Apple 日历时选择 **Calendar only**。已有兼容引擎可以直接复用。

Companion 是独立的下载包。安装器未签名，日历组件采用 ad hoc 签名，两者均未经过 Apple 公证。按照指南核对下载、完成设置与恢复操作；采集路线可能需要 Homebrew 和 Command Line Tools。

其他安装方式请参考 [Mac 指南](docs/getting-started-mac.md#install-backend)或 [Engine CLI 指南](https://github.com/omd-local/markdown-everything/blob/main/docs/macos-engine.md)。

返回 **Settings > OMD Home > Capture and processing**，选择 **Detect OMD** 或 **Check again**，等待后端显示就绪。[当前 Engine 指南](https://github.com/omd-local/markdown-everything/blob/main/docs/macos-engine.md) 推荐 Home 0.2.9 与 [Engine 0.3.0b7 beta](https://github.com/omd-local/markdown-everything/releases/tag/v0.3.0b7) 配套使用。Companion 会复用已有兼容引擎；如需升级，请参阅 CLI 指南。核对 Home 实际检查的可执行文件及其声明的能力。

### 3. 保存第一篇 Markdown 笔记

打开 **Capture URL or file**，粘贴 `https://example.com/` 或选择一个小型本地 HTML、PDF 文件。首次测试先关闭 **Polish Markdown** 和 **Review links and tags**。查看 **Current task**，完成后在 **OMD Inbox** 打开笔记，核对正文及来源。

**完成标志**是能够打开笔记、完成审阅并回到原始出处。未应用建议时，根据提示确认 **Mark reviewed anyway**。

[完整 Mac 指南](docs/getting-started-mac.md) · [其他平台、手动安装、BRAT 和 CI 候选包](docs/home-reference.zh-CN.md#安装)

<a id="from-a-github-release"></a>
<a id="安装指定-github-release"></a>
<a id="用-brat-安装"></a>
<a id="测试尚未发布的-ci-候选包"></a>
<a id="支持的来源"></a>
<a id="choose-your-setup"></a>
<a id="按需配置"></a>
<a id="ocr-与音频转录"></a>
<a id="local-ai-and-cloud-answers"></a>
<a id="本地-ai-与云端回答"></a>
<a id="ollama-cloud"></a>
<a id="apple-日历设置"></a>
<a id="douyin-and-xiaohongshu--rednote-access"></a>
<a id="抖音与小红书--rednote-访问设置"></a>

## 选择适合你的配置

先用需要的功能，其余按需设置。

| 我想做什么 | 需要什么 |
|---|---|
| 整理和查找笔记、使用 Markdown 日程 | Obsidian 桌面版 |
| 采集网页、PDF 和其他受支持的文件 | 兼容的 OMD Engine |
| 识别图片文字或转录音频 | Tesseract 或本地 Whisper、ffmpeg，以及相应语言包或模型 |
| 获取本地链接和标签建议，向笔记库提问 | 兼容的本地 OMD 与 Ollama；可选语义检索另需嵌入模型 |
| 使用云端回答 | 明确设置的提供商、独立账号、可能的费用以及逐次授权 |
| 同步选中的 Apple 日历 | macOS 14+、本地日历组件及日历权限 |

[格式和可选工具](https://omd-docs.shionshine.workers.dev/zh/media-to-markdown/) · [完整配置参考](docs/home-reference.zh-CN.md#choose-your-setup) · [Web Clipper 指南](docs/web-clipper.zh-CN.md) · [社交采集访问与 Cookie 设置](docs/social-capture-cookies.zh-CN.md)

<a id="平台支持"></a>

**平台支持** OMD Home 仅支持 Obsidian 1.11.4 或以上桌面版。Apple 日历集成仅限 macOS。Windows 和 Linux 使用各自兼容的采集及 AI 工具，并保留 Markdown 日历功能。Home 的每次 Capture 处理一个来源；文件夹和列表的批量转换通过 Engine CLI 完成。

## 隐私与失败处理边界

**你的笔记保存在自己的库中。** OMD Home 没有遥测、广告、账号注册或支付流程。基础本地转换与人工审阅无需 AI 账号。采集网址会访问原网站及所需资源，公开资料的采集遵守来源访问权限。

**需要时再使用 AI。** 本地 Ollama 与检索在自己电脑上进行。云端回答会在你检查披露内容并授权后，向所选提供商发送本次问题与有限的证据。提供商设置检查可能访问所选服务。OMD Home 不会在未经明确选择的情况下切换模型或服务。

**审阅后再写入。** 链接和标签建议要经过 **Apply suggestions**，完成审阅由你点击 **Done reviewing** 决定。转换、OCR、转录和 AI 均可能出错，可以通过来源链接和路径核对原文。

[完整隐私与失败处理边界](docs/home-reference.zh-CN.md#隐私与失败处理边界)包括工具发现、提供商凭据、临时和缓存文件、Cookie、日历权限及本地 AI 端点。[隐私 FAQ](https://omd-docs.shionshine.workers.dev/zh/privacy/)也说明了产品与网站的数据流。

<a id="采集-reddit-帖子"></a>
<a id="所有自动来源均失败时"></a>
<a id="connect-omd"></a>
<a id="连接-omd"></a>
<a id="命令与状态"></a>

## 故障排查

| 我卡在哪里 | 怎么处理 |
|---|---|
| Capture 提示找不到 OMD | 检查 **Capture and processing**，参阅[连接 OMD](docs/home-reference.zh-CN.md#connect-omd)。 |
| 采集或提取失败 | 打开 **Needs attention** 查看来源相关的原因与恢复操作。针对相应来源查看 [Reddit 手动恢复](docs/home-reference.zh-CN.md#采集-reddit-帖子)和[社交采集指南](docs/social-capture-cookies.zh-CN.md)。 |
| 找不到已审阅的笔记 | 打开 **Recent notes** 或搜索仓库，查看原保存路径及 Source。 |
| 模型、OCR、音频或日历设置有问题 | 查看[完整故障排查参考](docs/home-reference.zh-CN.md#故障排查)。 |

[报告问题或建议功能](https://github.com/omd-local/obsidian-omd-home/issues)。如果是 Capture 问题，请提供相关且可公开分享的 URL、说明完全不能提取还是提取结果有误，以及出现问题的字段。请附上插件与后端版本、相关检查结果，移除私人路径和凭据。私密漏洞请使用[安全政策](SECURITY.md)中的渠道。

<a id="guides-and-support"></a>
<a id="发布与贡献指南"></a>

## 用户指南与支持

审阅笔记后，你能找回原始资料吗？欢迎通过 [Reader feedback / 读者反馈表](https://docs.google.com/forms/d/e/1FAIpQLSdmmRMsJxRPKWXUISKV53UcUBNYgN2HhYJMgr7zqQE3Vofw9g/viewform)告诉我们哪一步顺利、哪一步卡住了。

- [官方使用指南（简体中文）](https://omd-docs.shionshine.workers.dev/zh/) · [English field guide](https://omd-docs.shionshine.workers.dev/)
- [详细功能与配置参考（简体中文）](docs/home-reference.zh-CN.md) · [English reference](docs/home-reference.md)
- [Mac 指南](docs/getting-started-mac.md) · [Web Clipper](docs/web-clipper.zh-CN.md) · [产品变更](docs/update-log.md) · [最新 Release](https://github.com/omd-local/obsidian-omd-home/releases/latest)

<a id="开发与发布"></a>
<a id="从源码构建"></a>
<a id="检查与契约测试样例"></a>
<a id="release-打包与验收"></a>

### 开发与发布

[![CI](https://github.com/omd-local/obsidian-omd-home/actions/workflows/ci.yml/badge.svg)](https://github.com/omd-local/obsidian-omd-home/actions/workflows/ci.yml) [![Release](https://img.shields.io/github/v/release/omd-local/obsidian-omd-home?style=flat-square&label=release)](https://github.com/omd-local/obsidian-omd-home/releases/latest)

[贡献指南](CONTRIBUTING.md) · [测试指南](docs/testing.md) · [构建和发布参考](docs/home-reference.zh-CN.md#开发与发布) · [发布清单](docs/release-checklist.md) · [社区目录提交](docs/community-directory-submission.md)

## 作者

**Jacquelin Ruan**（[shion92](https://github.com/shion92)）创建了 OMD Home，并与 OMD Local 贡献者共同维护。你可以在自己的 Markdown 仓库中采集资料、审阅笔记，并按需启用其他工具。

[在 LinkedIn 关注开发者](https://www.linkedin.com/in/jacquelin-r-915655123/)

## 支持开发

如果 OMD Home 对你的工作流有帮助，欢迎分享反馈、报告问题，或[为项目点 Star](https://github.com/omd-local/obsidian-omd-home)。

[通过 GitHub Sponsors 赞助项目](https://github.com/sponsors/shion92)。赞助完全自愿，用于维护、修复兼容性问题和改进设置指南。是否赞助都不影响插件功能和许可条件。可选的云端 AI 服务仍可能另行收费。

## 许可

[![License: PolyForm Shield](https://img.shields.io/badge/License-PolyForm%20Shield-202124?style=flat-square)](LICENSE)

OMD Home 以 [PolyForm Shield License 1.0.0](LICENSE) 开放源码供查阅，允许公司内部使用。未经版权持有人另行许可，不得使用 OMD Home 提供或推广与 OMD Home 或 OMD 产品家族竞争的产品或服务。

此摘要与许可正文不一致时，以许可正文为准。第三方组件保留各自许可，详见 [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES)。

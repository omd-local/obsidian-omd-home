# 在 Mac 安装 OMD Companion

[OMD Home](../README.zh-CN.md) · [English](companion-install.md) · **简体中文**

OMD Companion 将本地日历组件和可选的 Capture 安装入口放在同一个下载包里。
同一 Mac 用户只需安装一次，兼容的多个 OMD Home 笔记库可以共用。无需另找 helper、
编译 Swift 或填写路径。

**适用于已发布的 [OMD Home 0.2.8](https://github.com/omd-local/obsidian-omd-home/releases/tag/0.2.8)。**
插件和 Companion 使用同一 Release 的下载。社区目录尚未提供 0.2.8 时，
按[手动插件安装说明](getting-started-mac.md#manual-install)操作。旧版 **OMD Home 0.2.7** 尚不支持 Companion 自动识别。

## 1. 先检查已有安装

打开 **Settings → OMD Home → Calendar**。组件已经可用时，跳过下载，直接选择
**Connect Apple Calendar**。如果只想 Capture，而 OMD 已显示就绪，也不必重新安装。

仅保存在笔记库内的 Markdown 日程和 Inbox 审阅无需 Companion。Apple Calendar
需要 **macOS 14 或更新版本**；此包同时支持 Apple Silicon 和 Intel。

## 2. 下载并打开一个包

1. 从 [0.2.8 Release](https://github.com/omd-local/obsidian-omd-home/releases/tag/0.2.8)下载
   [**OMD-Companion-macOS.zip**](https://github.com/omd-local/obsidian-omd-home/releases/download/0.2.8/OMD-Companion-macOS.zip)。
   公开下载无需 GitHub 账号；不要下载 **Source code** 或 Calendar QA 工具包来代替。
2. 在 Finder 中解压下载包（若尚未解压），双击 **Install OMD Companion.command**。
   保留包内文件的相对位置，然后选择：

   | 选项 | 执行内容 |
   |---|---|
   | **Calendar only** — 默认 | 离线安装随包提供的日历组件。不安装 Python、Homebrew、Swift、Capture 工具或模型。 |
   | **Capture + Calendar** | 安装同一日历组件；找到兼容的 OMD 引擎就复用，否则通过已有 Homebrew 提供安装。 |

安装器先校验包内文件与兼容性，再安装；已有兼容组件时保留原安装。
出现错误时按消息处理，不要自行移动或修补包内文件。

**macOS 安全状态：**原生组件采用 ad hoc 签名，命令文件安装器未签名，
两者均**尚未经过 Apple 公证**。macOS 可能分别拦截安装器和组件的首次运行。若你选择信任已核对的下载，使用系统提供的
允许流程；否则停止。校验值不代表 Apple 审核，不要关闭 Gatekeeper 或移除 quarantine 来运行下载包。

**Capture 的前置条件：**新安装 Capture 仍可能需要联网、Homebrew 的 Python 和转换依赖，
以及当前 Command Line Tools。缺少 Homebrew 时，按[官方安装说明](https://brew.sh/)完成，
再以 **Capture + Calendar** 重开安装器。安装器不会静默安装 Homebrew；此包还不是独立的
Capture 引擎安装包。只用日历的用户无需安装这些依赖。

<details>
<summary>可选：校验下载或测试指定 CI 候选</summary>

Release 同时提供 [SHA256SUMS](https://github.com/omd-local/obsidian-omd-home/releases/download/0.2.8/SHA256SUMS)
和 [build-info.json](https://github.com/omd-local/obsidian-omd-home/releases/download/0.2.8/build-info.json)。
把它们与 ZIP 放在同一下载目录，在 Terminal 进入该目录后执行
`shasum -a 256 -c SHA256SUMS`，Companion ZIP 对应项必须显示 **OK**。
安装器还会在安装前独立校验随包组件与清单。

仅测试明确指定的未发布候选时，在 [CI](https://github.com/omd-local/obsidian-omd-home/actions/workflows/ci.yml)
打开维护者指定的运行，登录 GitHub，下载匹配的插件和 Companion artifact。
核对完整源码身份与校验值；版本号相同不足以确认匹配。Artifact 会到期，
找不到时请索取重建包，不要混用旧 helper。先解压 artifact，再解压 **OMD-Companion-macOS.zip**。

</details>

## 3. 回到 Obsidian

1. 打开 **Settings → OMD Home → Calendar**。若仍显示组件缺失，选择 **Check setup** 重新检测；
   若已显示 **Connect Apple Calendar**，直接继续。组件检测不读取日历、不申请日历权限。
   正常自动设置时，**Helper override** 留空。
2. 就绪后选择 **Connect Apple Calendar**。macOS 可能要求 **Full Access** 才能读取事件。
   OMD 会列出日历名称和来源供你选择；选择限制常规展示和同步，是 OMD 内部规则，
   不是 macOS 对单个日历的授权。
3. 选择要使用的日历；需要保存关联日程时，再选择可写的 **Default calendar**。
   在 OMD Calendar 中确认所选事件已显示。安装 Companion 不会代选日历、执行 Sync 或创建事件。

使用 Capture 时，回到 **Capture and processing**，选择 **Detect OMD** 或 **Check again**，
确认 OMD 就绪后再采集。AI 和语音模型仍为独立选装，Companion 不会下载模型权重。

## 没有完成设置时

- **组件缺失或不兼容：**完成或重新运行已校验的 Companion 安装器；若仍显示缺失，选择
  **Check setup**，就绪后选择 **Connect Apple Calendar**。无需为了外部组件重装 Obsidian 插件。高级 override 优先；若是有意设置的测试 override，
  按该测试的恢复说明操作，不要直接清空。
- **日历权限被拒绝：**在 **System Settings → Privacy & Security → Calendars** 允许对应条目，
  返回 OMD 再连接或刷新。Terminal 获得权限，不代表 Obsidian 已有日历访问权限。
- **保存结果未知：**保留笔记，按界面的恢复提示处理。不要重复 Save、重置 QA wrapper，
  或靠重新安装组件来清除这个状态。
- **更新或移除 Companion：**先停止日历操作并退出 Obsidian，再使用安装器更新。
  如需移除用户级组件，仅移除 `~/Library/Application Support/OMD Home/Companion/`，
  保留笔记库和插件设置。高级自定义路径或旧的插件目录内 helper 是独立安装。

## 本地文件与网络

外部安装器把组件及其清单写在笔记库以外的
`~/Library/Application Support/OMD Home/Companion/`。插件读取清单和可执行文件以检查兼容性，
不会安装或更新组件。下载使用 GitHub；下载完成后，**Calendar only** 不需要联网。
用户选择安装 Capture 后，**Capture + Calendar** 可能访问 Homebrew、GitHub 和软件包仓库。
两个设置选项都不读取笔记或日历事件；连接后，日历账户自身的同步由 macOS 管理。

# OMD Home 更新与验证日志

按日期追加已完成的更新、证据和仍待执行的验收。代码合并、引擎发布、插件发布与原生界面验收分别记录。

## 2026-12-07 — 格式整理失败页的模型安装恢复

- 将 **Formatting couldn’t be generated** 中缺模型时的一整段错误说明改成简短原因和两个恢复步骤；保留原笔记安全提示，移除大块红色安装说明。
- 复用安装引导的命令行样式、Obsidian 原生按钮与主题变量。**Copy install command** 独立复制完整命令，不执行安装；成功／失败只显示一处局部反馈，失败时可手动选择命令。**Use another model** 与 Home 使用相同名称，**Try again** 保留为次操作。
- 命令来自既有的校验函数，仅对真实缺模型错误展示，并绑定本次格式整理最初使用的模型和本地端点；普通错误保留全文，应用阶段不会显示安装操作。复制、重试与打开设置均不写入原笔记。
- 验证：新增 **17** 项行为回归（旧实现 **15 FAIL／2 PASS**，修复后全通过）；完整 `npm run check` 的 typecheck、零警告 lint、production build 通过，**1129 passed／0 failed／1 条既有环境 skip**。独立代码 review 未发现问题，相关新旧测试 **40/40** 通过。
- 在独立临时 vault 的 **Obsidian 1.15.1 + 实际 OMD 0.3.0b6** 完成四种明暗／宽窄布局、360×600 短窗口、真实系统剪贴板精确复制、连续键盘导航、手动选择、注入的剪贴板失败、真实重试和设置入口检查；命令无截断，笔记内容未变。补查时修复继承的吸底按钮遮住说明的问题，按钮随内容滚动；使用只读本地空模型服务，没有下载模型、进行推理或新增付费请求。最终独立视觉 review **96/100 PASS**。
- 这是新的运行代码与样式修改，**需要下载包含本次修改的最新 PR #11 成功构建包并重新加载插件**，旧包不会自动更新。既有用户 PASS 保留其原提交范围；模型下载完成后的真实生成与另一台电脑上的新界面不追记为已验收。
- 详见[实现方案、截图与验证记录](verification/2026-12-07/formatting-recovery-review.md)。本轮不改变 Marketplace 发布状态。

## 2026-12-07 — 用户界面验收补齐与 Marketplace 发布状态

发布负责人在本聊天中确认以下项目通过，并在补充询问中明确确认第 6、9、10 组也全部通过。沿用上一节已记录的另一台 M1 Mac、Obsidian 1.15.1、Home 0.2.3 下载包及 b6 环境身份；本轮未更改插件运行代码，不要求因文档更新重跑这些项目。

| 用户验收组 | 当前结果 |
| --- | --- |
| 第 6 组：当前 setup guide、全新 vault 欢迎页 | **PASS — 用户原生实测**；关闭先前找不到 Check OMD connection 的待确认项 |
| 第 7 组：Finder 文件拖入 Capture 和 Omnibox | **PASS — 用户原生实测** |
| 第 8 组：两处 Cookie 文件拖拽、保存、双文件拒绝与 Clear | **PASS — 用户原生实测** |
| 第 9 组：明暗主题、宽窄窗口、键盘操作与重启 | **PASS — 用户原生实测** |
| 第 10 组：两处中英文 Cookie 帮助链接 | **PASS — 用户原生实测**；包含实际系统浏览器打开 |
| 第 11 组：缺引擎／Command Line Tools 异常的安装引导 | **NOT RUN — 用户当前为已安装且正常的环境**；不要求卸载 OMD 或破坏开发工具，也不写成真实首次安装通过 |

- 前轮完整 Cancel、欢迎笔记保留、Review、非法输入、真实失败和 Retry 的 PASS 继续有效。Cookie 控件与帮助链接通过不等于已完成真实抖音／小红书账号采集；Intel、最低支持 Obsidian 1.11.4、Windows/Linux 及未报告的可选功能仍保留原有未覆盖范围。
- 2026-12-07 对候选 `2dee8f1e997d169f4a890c8743c2a8404d32b7be` 进行实时 registry 审计：完整 `npm audit --json` 与生产依赖 `npm audit --omit=dev --json` 均为 **0 项漏洞**，无审计请求错误；不是沿用前一天的审计结果。
- 本轮 `npm run check` 的 typecheck、lint、production build 均通过，**1112 tests passed／0 failed／1 条既有环境 skip**；三个插件资产的 SHA-256 与用户现有 `d2a0c0c` 测试包相同。正式 Release 生成后仍需校验实际下载的三个文件并做一次干净 vault 启用／网页 Capture 冒烟，不要求重跑整套已通过界面用例。
- GitHub 核对时 [PR #11](https://github.com/omd-local/obsidian-omd-home/pull/11) 仍为 open／未合并，候选 CI [47640282206](https://github.com/omd-local/obsidian-omd-home/actions/runs/47640282206) 已成功；main 为 `b3b6f1ceca4a51fc345519a825414aa4580e1d68`，公开插件 Release 仍为 **0.2.2**，尚无公开 **0.2.3** 插件资产。
- 当前可进入官方 **Review branch → Run preview scan** 与发布准备；正式目录安装仍需最终提交合并、版本一致的 `0.2.3` GitHub Release、三个资产的下载／校验／干净 vault 冒烟，以及官方审核无安装阻塞错误。目录文案已准备，最终列表截图、账户绑定、政策承诺和实际扫描结果仍须按[提审步骤](community-directory-submission.md)完成。
- 本轮仅同步验收记录与发布状态，没有合并 PR、创建标签、发布 GitHub Release 或提交／发布目录条目；不将记录中没有的官方扫描或审批写成通过。

## 2026-12-06 — 另一台 Mac 完整取消通过与安装说明校正

- 发布负责人在本聊天中明确确认：**完整 Cancel 验收通过**。按所给完整用例记为 **PASS — 用户原生实测**：显示 **Capture cancelled**、终态 `cancelled`、没有本次新增的 Inbox 笔记，也没有新增的 Needs attention 失败卡／Retry。此前仅有取消截图的 **PARTIAL** 状态由这次确认关闭；其他未反馈项目不随之判通过。
- 本轮用户提供的下载包为 Home **0.2.3**，来源 `d2a0c0c3e4d740edeb71bb843f8cffbf1091929c`，tested merge `21147d1804760075e5dec5498a29eb0d1b9706b2`，[CI 47635317197](https://github.com/omd-local/obsidian-omd-home/actions/runs/47635317197)，五项 SHA-256 校验均为 **OK**。后续文档提交不更改三个插件资产，本轮无需重新下载包。
- 用户截图确认另一台 MacBook Air 为 **M1（2020）、8 GB、macOS Tahoe 26.6.2、Obsidian 1.15.1（Installer 1.15.1）**；不记录设备序列号。
- 用户 Terminal 输出确认引擎路径 `/opt/homebrew/bin/omd`、版本 **0.3.0b6**、protocol **1**、`build_revision` 为 `36a489057aff4c99dcc919178014aaa7879f29f3`。插件实际选中路径仍以 Obsidian 内的连接检查为准；不将 Terminal 输出单独当作该项通过。
- 用户反馈找不到 **Check OMD connection**。源码中的当前欢迎／setup guide 和安装弹窗已使用该名称；中文版安装指南、两种 README、候选包 TESTING 来源及手动测试计划仍残留安装弹窗的旧名称，现统一修正。设置页的 **Detect OMD／Check again** 保留，因为它们仍是实际按钮名称。
- 原生清单新增准确查找路径：**Open setup guide → Set up your first capture → Before you begin → 第 2 步 macOS 第一条说明**。实际按钮在 **Download OMD engine → After installation**，旧欢迎笔记不会自动改写，PR 合并前的 `main` 指南也可能仍旧；本轮引导查找问题仍待用户按新路径确认，不提前写为 PASS。
- 本轮只修改文档及验收记录，不修改插件运行代码，也不扩展历史原生证据的来源范围。
- 验证：`npm run check` 的 typecheck、lint、production build 通过；**1112 tests passed／0 failed／1 条既有环境 skip**。三个插件资产的 SHA-256 与 `d2a0c0c` 测试包及前一候选一致。

## 2026-12-06 — PR #11 合并审查与另一台电脑补测清单

- 独立代码与架构复核未发现代码合并阻塞；原生验收清单另有过期下载入口／默认值，以及早期证据范围说明需要校正。
- 清单现按 PR #11 合并前／main 合并后区分下载入口与构建身份；新 vault 的两项可选 AI 默认关闭，已有偏好保留。
- 保留原生测试的 149 项历史来源哈希；核对 `d579f75` 全部匹配，而后续 `d2a0c0c` 为 141 项匹配、8 项已变更。汇总明确历史范围，不把后续修复写成全套原生复验已完成。
- 新增另一台电脑的优先补测表：完整取消、当前引导与外链、安装引导、两类拖拽、最新界面／重载与 Cookie 帮助；用户之前明确确认的 PASS 保留。
- 欢迎模板已有 **Check OMD connection** 与 **Open setup guide**；已有欢迎笔记保持原样，使用新入口查看当前指引。
- 验证：typecheck、lint、production build 通过，1112 tests passed／0 failed／1 条既有环境 skip；32 项本地文档路径和历史哈希核对通过；文档复核为代码 APPROVE／架构 CLEAR。
- 本轮仅修正文档及证据元数据，不更改插件运行代码、不补写未执行的原生 PASS；合并 main、正式 Release 和官方目录审核仍是不同状态。

## 2026-12-06 — Cookie 安装指引与完整中英文主页

- 设置页 **Social capture access** 和 Capture **Site access** 增加中英文 GitHub Cookie 操作指引，固定到已发布文档提交，候选包无需等待 main 合并。
- 重写 README 的抖音／小红书段落，提供导出、原生拖入／填写路径、访问检查和失败重试的连续步骤。
- 新增完整中文主页及两份 Cookie 指南，顶部可切换 **English | 简体中文**；覆盖 Chrome 扩展、Firefox、进阶无扩展 CLI，并明确当前网站与全配置文件导出的区别。
- 修复窄设置窗口中 Cookie 路径行的大留白，保留平台分离、路径验证、Clear 和预检行为。
- 中英文 Mac 安装指南统一指向当前 PR #11；保留并行的取消采集修复。检查：1112 passed／0 failed／1 既有环境 skip，audit 0，167 个本地跳转通过；原生 Obsidian 1.15.1／实际 b6 的八种布局和虚拟路径控件验收通过。
- 独立代码与架构 review 通过。没有真实账号 Cookie 导出或平台采集验收，也未改动用户原有 vault。
- 详见 [本轮验证记录](cookie-setup-verification-2026-12-06.md)。历史原生验收记录保留其原有提交身份与范围。

## 2026-12-06 — 用户原生验收反馈与取消提示修复

### 用户已确认通过

证据来源是发布负责人在本聊天中反馈的**另一台 laptop 原生 Obsidian 实测**，不是代理自动化结果。
该轮按 Home 0.2.3 候选／OMD b6 指南进行；反馈未附实际插件构建 SHA、引擎路径／修订、
Obsidian 版本、macOS 版本和芯片，环境身份仍待补录，不能推定最低版本或 Intel 验收通过。

| 验收项 | 结果 | 用户确认的范围 |
| --- | --- | --- |
| 欢迎只展示一次 | **PASS — 用户实测** | 编辑欢迎笔记并关闭标签页，再停用／启用插件及重启 Obsidian；不自动重开，编辑内容保留 |
| 重开 Home | **PASS — 用户实测** | 引擎设置与已采集笔记保留 |
| Inbox Review | **PASS — 用户实测** | 点击 Review 打开对应笔记和右侧审阅面板，不自动生成 AI |
| 非法输入与多个 URL | **PASS — 用户实测** | `hello`、空输入、两个 URL 显示明确错误，保留草稿，不启动后台任务 |
| 不存在的本地路径 | **PASS — 用户实测** | Needs attention 显示具体错误，没有虚假成功记录 |
| Retry capture | **PASS — 用户实测** | 重开保留原请求的弹窗，修改后可再次提交 |

### Cancel 截图与待补确认

用户随后用本机慢网页测试 Cancel，截图显示 **Current task → Recent activity**，状态为 **cancelled**，
没有 Active now 行。**取消终态显示为 PASS — 用户截图**；Active now 是 Current task 内仅在运行时
显示的标题，不是独立面板，取消后不再显示是预期行为。

截图不能证明是否生成笔记或新增错误。**本次 Inbox 没有新笔记、Needs attention 没有新增失败卡／Retry**
尚未由用户明确确认，因此整个 Cancel 用例保持 **PARTIAL**，不将这两项补写为 PASS。
这是当时的证据状态；后续用户已明确确认完整用例通过，见本页上方“另一台 Mac 完整取消通过与安装说明校正”。
其他未反馈的首次安装、拖拽、视觉、平台和可选功能验收继续保留原状态。

### 本轮代码修复

- 用户截图中的 `signal is aborted without reason` 是底层 AbortError 文案。Capture 的取消通知与
  Recent activity 描述现统一为 **Capture cancelled**，状态仍为 `cancelled`。
- 普通失败继续显示原始错误详情并保留 Retry；取消不新增失败记录。
- 回归测试执行实际的 capture／cancel 方法，覆盖截图中的 AbortError、其他 AbortError、
  已有 cancelled 异常及普通失败，检查通知、历史、空闲状态和失败记录。
- PR #11 独立工作副本验证：`npm ci` 成功；取消反馈的 4 个场景全部通过；`npm run check` 的
  typecheck、lint、production build 均通过，1,110 tests passed、0 failed、1 条条件跳过；
  全量 `npm audit --audit-level=low` 为 0 项漏洞。此结果不代替新文案的原生界面验收。
- 本轮同步至 [PR #11](https://github.com/omd-local/obsidian-omd-home/pull/11)；请使用本次提交成功 CI 的 **omd-home-pr-candidate**。之前下载到另一台 laptop 的测试包不会自动更新，新文案尚需更新包后的原生复验。

## 2026-12-06 — 首次使用修复、b6 原生复验与主页搜索清理

- PR #10 已合并至 main（`b3b6f1ceca4a51fc345519a825414aa4580e1d68`）。本轮为之后的更新，使用独立分支 `fix/first-use-ux-b6-20261206`。
- 首次 Capture 默认关闭可选 AI；缺模型提示提供完整命令或明确设置入口。当前欢迎模板与独立 setup guide、可读本地时间、安装弹窗复制反馈和窄布局均已整理。
- 修复 Home 重载／重启后的遗留占位与重复标签，以及窄 Review 面板的长命令截断和精确复制；移除搜索框右侧三个常驻日历来源标识及占位列。
- 实际 b6 复验使用公开构建 `36a489057aff4c99dcc919178014aaa7879f29f3`，Obsidian UI 1.15.1。原生 b6 的 16 组场景通过；随后日历标识移除又完成明／暗 × 宽／窄四组目标检查、真实搜索与键盘 Capture 入口检查。两轮范围分别保留。
- `npm run check`：1105 passed、0 failed、1 条既有 Python bridge 环境跳过；typecheck、lint、production build 通过。独立代码、架构、原生证据与包完整性审查通过。
- 独立干净副本的 `npm ci`、全量依赖审计（0 项漏洞）与重新构建通过，三个插件文件与原生验收包逐字节一致。
- 使用新建专用 QA vault/profile，保留原用户实例并关闭测试进程。没有把默认 Homebrew b4 路径冒充 b6，也没有重复执行 DeepSeek 付费账号或模型生成验收。
- [公开验证汇总与 GitHub 下载步骤](ux-verification-summary-2026-12-06.md)保留可移植结果和 149 项来源哈希。以下旧节的“待执行”属于历史状态；另一台实体电脑、Intel／最低版本和官方目录门禁仍按实际结果记录。
- 本轮推送不等于合并 main、插件 Release 或 Marketplace 发布。测试时使用本更新成功 CI 的 **omd-home-pr-candidate**，保留 `build-info.json` 和校验结果。

## 2026-12-06 — PR #10 合并准备与另一台 Mac 验收

### 本轮更新

- [PR #10](https://github.com/omd-local/obsidian-omd-home/pull/10) 的代码候选为 Home **0.2.3**，审查提交为 `88481cfe0ba3287cd5c194172ac6af463f6b7b14`。
- Home 首页突出 **Capture**；Inbox 增加 **Review** 入口，打开已有笔记的审阅面板，不自动生成 AI。
- **Current task** 区分 **Active now** 与 **Recent activity**；完成、取消和 **Needs attention** 失败恢复有对应反馈。
- Capture 的输入／网络预检保留草稿，并提供错误信息和重新提交路径；搜索空状态解释下一步操作。
- 安装与下载说明统一到公开的 **OMD 0.3.0b6**，基础 Capture 与可选 DeepSeek 使用同一后端。保留 Homebrew、CLT 修复及独立 Python wheel 备用路线。
- 开发构建链锁文件升级：`cross-spawn 7.0.6 → 7.1.2`、嵌套 `minimatch 11.0.9 → 11.0.10`；没有增加依赖或扩大运行依赖。
- 官方目录提审说明与材料整理在 [community-directory-submission.md](community-directory-submission.md)。目录提审和插件正式发布仍须完成各自门禁。
- 新增[另一台 Mac 的原生 Obsidian 验收步骤与记录模板](native-obsidian-acceptance.md)，覆盖全新 vault、GitHub 测试包、b6 连接、首次 Capture、失败恢复、拖拽、视觉一致性及可选功能。
- 修正发布清单对 **Current task** 的旧表述，使其包含本轮新增的 **Recent activity**。

### 验证记录

| 检查 | 结果与边界 |
| --- | --- |
| 审查提交 GitHub CI | [47507617207](https://github.com/omd-local/obsidian-omd-home/actions/runs/47507617207) 成功；`verify` 为 success；无未解决 review thread |
| 2026-12-06 本地 `npm run check` | typecheck、lint、测试和 production build 通过；1,061 passed、0 failed、1 条有条件的原生 app bridge 测试跳过 |
| 2026-12-06 全量／生产 npm audit | 均为 0 项漏洞，包含开发／构建依赖；实时 registry 检查成功 |
| 本轮文档回归 | 发布／分发文档测试 13 passed、0 failed；本地链接与锚点另行核对 |
| 独立代码审查 | APPROVE，无阻止合并的问题 |
| 独立架构审查 | CLEAR；仅一处清单措辞建议，已修正 |
| 先前包校验（2026-12-05） | PR 测试包 5 项文件校验通过，3 项插件资产与本地重建一致；源提交 `88481cfe…`、tested merge `a77f8e98f9f121f81378eb6f34afed1ae35763cb` |
| 先前真实 Home bridge 检查 | 使用公开 b6 的能力探测、隔离 Python／MarkItDown 路径与合成 vault 搜索通过；此项不等同于原生 Obsidian GUI 验收 |
| 原生 Obsidian 界面 | 当时**待执行**；后续用户确认通过的项目见本页上方“用户原生验收反馈”，其余项目不能由源码、fixture 或 bridge 测试推断通过 |

本节文档提交后的最终 CI 与实际合并结果见 GitHub [PR #10 时间线](https://github.com/omd-local/obsidian-omd-home/pull/10)；本节不提前声明合并完成。合并后，选择目标 main 提交的成功 **push** CI，下载 **omd-home-main-candidate**，保留 `build-info.json` 与校验结果。测试包不是正式插件 Release。

### 尚未关闭的发布门禁

- 另一台 Mac 的首次安装、原生界面和首次 Capture；最低 Obsidian 1.11.4、Intel 或其他平台分别记录，未测试项保持 **NOT RUN**。
- 可选 Calendar/helper、OCR、语音和 AI 按实际发布范围分别验收；缺少这些组件不应阻塞关闭两项 AI 开关后的基础网页 Capture。
- 最终候选完成发布清单与官方目录预检后，再提交目录审核；合并 main 不会自动发布到 Marketplace。

## 2026-12-05 — 公开 b6 与安装路线统一

- [引擎 v0.3.0b6](https://github.com/omd-local/markdown-everything/releases/tag/v0.3.0b6) 已作为公开 beta 发布；`b6` 表示引擎的第六个 beta，不是 Home 插件版本。
- 发行源码／期望 `build_revision`：`36a489057aff4c99dcc919178014aaa7879f29f3`；protocol **1**。
- wheel SHA-256：`58f75b599142f5ed3f7151fed33e241727ccd9dd3f37d45d2d938742a8073a14`。完整来源与源码包校验见[发行来源记录](first-install-beta.md#engine-release-provenance)。
- [Homebrew PR #4](https://github.com/omd-local/homebrew-omd/pull/4) 已合并，配方提交 `5ba4b21840ca78feb1f8fbe460c2b5c583c1dacc`。
- 发布负责人的本机隔离 b6 环境与测试 vault 插件已升级，保留旧环境和设置备份；这一台机器的准备工作不能证明另一台 laptop 安装成功。
- 此前“公开 b5／候选 b6”的安装分流已由同一个公开 b6 路线取代。Home 0.2.3 仍为候选；公开插件版本仍为 0.2.2。

## 2026-12-03 — DeepSeek 验收确认与 UI 收尾

- 发布负责人确认 DeepSeek 真实账号验收已通过，关闭旧的待验条件；[确认范围](deepseek-acceptance.md)保留时间和边界。代理没有因整理文档重新执行付费 API 请求。
- Home 的安装说明保留 **Developer key → Save & check**、显式启用、**Check setup** 与逐次预览审批。安装 b6 不会自动配置或授权请求。
- 最新构建依赖修复、Capture 主入口、Review 导航、任务反馈与提审材料在 PR #10 持续整合；按本页最新日期的证据判断当前状态。

## 先前首次安装修复 — 本轮继续回归

以下为候选继承的首次安装修复与披露，本轮不把它们重复记为新功能，也不追溯补写未经确认的完成日期：

- 欢迎笔记只自动展示一次；文件名提供标题，正文从 **Before you begin** 开始，避免重复一级标题。
- 缺失 OMD 提供安装／下载入口、Homebrew 与实际 CLT 检查、可复制命令和重新检查；下载 bottles 或 `install requested` 不等于安装完成。
- 缺失本地模型提供 **Copy install command → Terminal → Check setup**；模型由用户在插件外安装，基础 Capture 不要求先安装 Ollama 或模型。
- 拖拽修复覆盖本地文件的 Electron 路径解析，以及社交 Capture cookies 路径输入；[新验收单](native-obsidian-acceptance.md)分别给出回归步骤。
- [音频缓存披露](../README.md#privacy-and-failure-boundaries)说明修复审阅的 vault 内缓存、尽力清理及崩溃后的残留；具体路径与清理方式以 README 中的当前说明为准。
- [中](getting-started-mac.md)／[英](getting-started-mac.en.md)安装说明与[first-install beta](first-install-beta.md)统一下载入口。iPhone pairing／实验性证据验证不纳入本轮公开 Home 测试范围。

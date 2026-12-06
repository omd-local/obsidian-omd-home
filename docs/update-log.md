# OMD Home 更新与验证日志

按日期追加已完成的更新、证据和仍待执行的验收。代码合并、引擎发布、插件发布与原生界面验收分别记录。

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
| 原生 Obsidian 界面 | **待执行**；用新的验收单在另一台 laptop 记录实际结果，不能由源码、fixture 或 bridge 测试推断通过 |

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

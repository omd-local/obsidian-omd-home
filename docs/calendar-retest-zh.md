# PR #44：另一台 Mac 的最小 Calendar 补测

适用于基于当前 main 选择性整合后的新插件/helper 配套候选。不要使用旧 #44 或上次 N09 的插件、helper、wrapper。版本号可能仍为 0.2.5，完整 `source_commit` 才能识别候选。本文只规定受影响项目；原生结果在实际操作前均为 **NOT RUN**。

基本 Capture、Web Clipper、已通过的首次授权、完整 N03 时区矩阵无需重复。生产日期函数与 setter 顺序没有改变。本轮需要：正常关联 Save/冲突提示、只读恢复、N05A/B，以及改过弹窗后的 N09B。N09A 的恢复逻辑没有变；若后续审阅又修改它，维护者需明确追加该项。

## 1. 下载、校验和替换

1. 登录 GitHub，打开维护者给出的本轮 Actions run，下载指定插件 artifact 和 `omd-calendar-helper-macos-universal`。Artifact 保留 14 天；404、到期或缺包时停止并要求重建，不混用旧包。
2. 分别解压外层 ZIP。插件目录应含 `omd-home`、`build-info.json`、`SHA256SUMS`、`TESTING.md`。helper 外层应含 tar.gz 和 `SHA256SUMS`。
3. 在 Terminal 输入 `cd `，把插件解压目录拖入后回车，运行：

   ```sh
   shasum -a 256 -c SHA256SUMS
   cat build-info.json
   ```

   **5 项全部 OK**。再用相同方法进入 helper 外层目录，运行：

   ```sh
   (
   set -e
   shasum -a 256 -c SHA256SUMS
   tar -xzf omd-calendar-helper-macos-universal.tar.gz
   cd omd-calendar-helper
   shasum -a 256 -c SHA256SUMS
   cat build-info.json
   )
   ```

   **外层 1 项、内层 19 项全部 OK**（新增本轮独立只读订阅服务）。两包 `source_commit` 必须等于维护者指定的完整提交；本轮 helper 的 `workflow_source_commit`、`qa_kit_source_commit` 也应为该提交。PR 构建的 `tested_commit` 可以是 GitHub 临时合并提交。任何校验或身份不符就停止。
4. 保留之前的测试 vault、日历和原始证据。在独立测试账户的新隔离 vault 安装，或只在上一测试 vault 的副本中操作。停用 OMD Home，把三个新插件文件复制到 `.obsidian/plugins/omd-home/`；保留 `data.json` 与笔记，不删除整个插件目录。启用后确认版本。
5. 将解压后的整个 `omd-calendar-helper` 文件夹放在稳定位置。打开 **Settings → OMD Home → Calendar → Advanced Calendar helper**，把 **Helper override** 指向这次 `omd-eventkit` 的绝对路径，点击 **Check helper**。校验后可在该目录运行 `./omd-eventkit version`；应返回 `ok: true`、`version: 3`，该命令不读日历。
6. 只授权独立测试账户中的日历。先将旧同名测试日历改成归档名并保留事件，再新建唯一的空可写 `OMD QA A`；不要删除旧证据或保留两个同名日历。按需在系统设置恢复之前主动撤回的 Calendar 权限，再 **Refresh calendars**；仅选本轮的测试日历，默认日历为新的 `OMD QA A`。系统 Full Access 大于插件中的日历筛选。
7. 在 `calendar-qa` 中双击 **Start Calendar QA.command**，先选 **1** 确认真实 helper 路径。退出前记下恢复路径。N05/N09 需要已有的 Python 3.7+；脚本不安装它。没有可用 Python 时记 BLOCKED，不为了 QA 安装开发工具。
8. 在首次工具写入之前，从 Finder 双击该入口并选 **6**，输入 `OMD QA A`，做当前 Terminal/工具宿主的日历只读授权预检。Obsidian 内检查成功不代表 Terminal 或 Skydive 内置终端获授权；不要改在另一宿主运行来替代本项。预检不写事件，但可能请求系统权限；失败时先停在这里，不执行菜单 2。先完成用户授权、完全退出并重开相应宿主，再做只读预检。该预检不会解决旧未决写入。

helper 仍为临时签名、未 Apple 公证。macOS 阻止运行时先停止并记录提示；只有你选择信任已校验包后，才使用系统提供的允许运行流程。不要移除 quarantine 或关闭 Gatekeeper。只回报脱敏结果，不上传原始弹窗截图。

## 2. R1：正常关联笔记、保存与真实冲突提示

1. 在 OMD 新建一条唯一标题 `OMD QA retained Save`，选择 **Vault + OMD QA A**，保存一次。在关联笔记的 `## Notes` 下加入 `OMD-R1-BODY-KEEP`，不要修改关联身份字段。
2. 从 OMD 打开关联事件，修改标题一次并 Save，Sync。两端一致、笔记 clean、标记保留；每端仍只有一份。这里也覆盖新笔记进入索引的正常路径，不必制造索引延迟。
3. 再打开 OMD 编辑器并保持不关闭；到 Apple Calendar 改同一事件标题为 `OMD QA R1 Calendar edited`，保存。回到旧 OMD 编辑器输入另一个标题，点 Save 一次。
4. 应看到清楚的冲突/恢复提示，不应显示已成功同步或直接覆盖 Calendar。通过冲突比较选择 **Use calendar version**，Sync 后两端保留 Calendar 新标题，笔记正文标记不变。
5. 若自然出现只有版本/链接元数据待核对、可见字段完全相同的状态，弹窗标题应为 **Verify Calendar link**，操作按钮为 **Retry sync**；真实内容变化不能称为只有链接待核对。不必手改请求 ID 或时间戳来制造它；两类文案已有自动测试。

**通过：** 正常新建和更新成功；冲突提示明确且不重复；Calendar 外部修改受保护；正文与数量不变。

**恢复：** 只采纳 Calendar 或取消比较，保留笔记与测试事件；发生失败不连续 Save，不删除未确认结果。

## 3. R2 / N08：只读订阅与关联笔记恢复

1. 双击测试菜单选择 **4**，保留服务窗口。复制本次输出的 **Subscription URL** 和 **Subscription name**；端口由系统动态分配，每次 URL 路径、名称和合成 UID 均独立。Apple Calendar → **File → New Calendar Subscription**，粘贴实际新地址并使用对应名称，选择本机订阅。不要照抄旧的 `127.0.0.1:8765/read-only.ics`，不删除或借用旧订阅；新地址仍提示存在时停止核对。服务只在 loopback 提供本次合成 ICS，无目录列表。
2. 在 OMD **Refresh calendars**，选中该专用订阅。打开其中事件，确认只读状态；编辑、删除或选择它作默认可写日历均应被阻止。
3. 打开只读事件，选择 **Create linked vault note**／**Create note**，创建一篇关联笔记；如已有专用关联笔记可复用。先添加正文标记 `OMD-R2-BODY-KEEP`。只在该一次性测试笔记中改变 `title` 属性，Sync，检查冲突比较。
4. 只读冲突应清楚说明不能写回 Calendar；有 **Cancel**、**Use calendar version** 和 **Detach**，不出现 **Use note version**。先 Cancel，确认两端未改变，再打开比较采纳 Calendar，笔记回 clean，正文标记保留。
5. 在同一篇已恢复 clean 的笔记中再次修改普通 `title` 属性，Sync，再打开同类只读冲突并选择 **Detach**。笔记及正文保留，解除链接；订阅事件未改变。不要用 N09 的未知写入笔记测试 Detach。

**通过：** 系统只读事件无写入或删除；冲突可通过采纳来源或解除链接恢复；普通可写路径 R1 仍正常。未知写入的特殊保护以 R4 为准。

**恢复：** Ctrl+C 停止服务；在 Apple Calendar 移除本轮本机测试订阅，在 OMD 取消其选择。保留失败笔记/证据，不删除个人日历。

## 4. R3 / N05：后续重复事件与独立外部拆分

### N05A：一次协议写入

1. 向本轮可写 `OMD QA A` 只导入一次 `calendar-qa/fixtures/recurrence.ics`。该文件有 `OMD QA recurrence this` 与 `OMD QA recurrence future` 两个系列，每个各六次；本项只统计并修改 **future** 系列。已有旧 future 系列时先停止，换一个干净的本轮测试日历，不重复导入补齐。R1 的独立事件不计入这六次。
2. 双击菜单选 **2**，按提示输入 `OMD QA A`。此项会真实修改第三次起的未来事件，**仅执行一次**。
3. 在 Apple Calendar 和 OMD 中只核对 **future** 系列共六次：前两次为 `OMD QA recurrence future`，后四次为 `OMD QA future 3 onward`。另一个 **this** 系列六次应保持不变；不要把全部十二次误判为重复。Sync 后不丢失、不重复；任何失败先保留私有输出，不重跑写入。

新工具会区分写入前阻塞与写入后未知结果：只有本次新证据目录产生 **blocked-before-write**（退出 78）且未跨过写入边界，才说明本次没有发送 upsert；从 **write-attempted** 开始的任何失败都按可能已写入处理。旧包的一句笼统警告、空响应或十二次看起来没变，均不能单独证明旧测试没有写入。已存在的 N05 目录不会覆盖或重跑；保留原始 stdout/stderr/阶段记录，由维护者在本机确认旧边界后再给出下一轮安排。

### N05B：另一个 UID 的外部修改

1. 在 Apple Calendar 新建空可写日历 **OMD QA Future External**。只向它导入一次 `fixtures/future-external.ics`；不要使用 N05A 的 `recurrence.ics`。在 OMD 只启用该日历，Sync，确认六次 `OMD QA recurrence external`。
2. 测试菜单选 **5 → 1**，按提示输入 `OMD QA Future External`，完成修改前只读快照。应显示本阶段六次 occurrence 匹配。
3. 到 Apple Calendar 打开**第三次**，只把标题改成 **OMD QA external 3 onward**，选择对本次及未来事件生效。fixture 的 UTC 开始为 2027-01-05 23:00，之后每周一次；第三次 UTC 为 1 月 19 日 23:00。在 NZDT 对应 1 月 20 日 12:00；以实际时区显示为准。
4. **先不要 OMD Sync。** 测试菜单选 **5 → 2**，完成 Calendar 修改后快照。必须仍有六次：2 个原标题 + 4 个新标题。失败时停止，不重新导入、不重复修改、不手动补事件。
5. 只有第二阶段通过后再 OMD Sync，然后菜单 **5 → 3**。核对 Calendar 与 OMD 都为同样六次，无额外事件；再次 Sync 仍稳定。

**通过：** 三份独立快照按顺序成功、不可覆盖，Calendar 原始结果与 OMD 结果一致。快照成功只是该阶段的数据核对，还需要两端视觉检查。

**恢复：** 保留本机私有会话目录及三个阶段；失败先暂停，只在确认无未决写入后归档本轮专用日历。不要向个人日历导入 fixture。

## 5. R4 / N09B：保留现有未知写入保护

1. 恢复真实 helper，完成前一项目对账。只选可写 `OMD QA A`；不要沿用任何旧 wrapper。双击这次包中的 **Prepare N09B.command**，确认专用测试账户，按提示准备新私有会话。
2. 准备阶段不会写事件。保留输出的 `NEXT-STEPS.txt`。明确选择复制本次 wrapper，再填入 **Helper override**；不要重新运行准备来复制路径。
3. 按该文件给出的时间创建一条新的 `OMD QA unknown result`，**Save 只点一次**。应提示写入结果无法确认；Apple Calendar 中应真实存在一条。立即恢复本次真实 helper 的路径。
4. 在关联笔记的 `## Notes` 加 `OMD-N09-B-BODY-KEEP`，本机保留一份恢复前副本。**首次显式 Sync 前先完全退出并重开 Obsidian**。未知状态仍存在，字段禁用，没有普通 Save/Recreate。
5. **仍在首次显式 Sync 前**，到 Apple Calendar 只改该事件标题为 `OMD QA N09-B Calendar edited`。再在 OMD Sync，打开 **Review Calendar write**。只能 Cancel 或 **Use calendar version**，不得出现 **Use note version**，也不得用 Detach 绕过未知结果保护。
6. 采纳 Calendar 后为 clean；笔记 YAML title 和首个 H1 为新标题，正文标记保留。再 Sync 两次，完全退出重开；始终一事件、一关联笔记，Calendar 新标题不被覆盖。文件名仍用旧名可以接受。
7. 在本机核对真实成功回执、请求、目标日历与笔记身份一致。只回报是否匹配，完整 ID 和原始 JSON 不外传。

**通过：** 准备失败不消耗写入会话；只写一次；重启前后保护持续；B 冲突只允许采纳来源；恢复后稳定无重复。权限或 JSON 预检失败的细分场景已自动验证，不必主动破坏系统环境重做。

**恢复：** 立即恢复真实 helper 并完成对账，保留 fault、claim 和私有结果；不要删除故障目录、重置 wrapper 或再次 Save/Recreate。失败就停在当前状态并脱敏报告。

## 6. 结果与收尾

| 编号 | 必测范围 | 结果 PASS / FAIL / BLOCKED | 脱敏观察 |
| --- | --- | --- | --- |
| ENV | 新配套身份、5 + 1 + 19 校验、真实 helper 及工具宿主只读预检 | NOT RUN | |
| R1 | 正常关联创建/更新、外部冲突提示、正文保留 | NOT RUN | |
| R2 | 只读订阅禁止写入、Cancel/采纳/Detach | NOT RUN | |
| R3-A | 六次重复事件未来范围的一次协议写入 | NOT RUN | |
| R3-B | 独立 UID 三快照、2 旧 + 4 新、Sync 稳定 | NOT RUN | |
| R4 | 新候选 N09B：重启保护、Calendar-only、稳定无重复 | NOT RUN | |
| RESTORE | 恢复真实 helper/测试选择/权限，停止本机服务 | NOT RUN | |

恢复之前记录的 helper 路径、日历选择、默认日历和权限。清空 Helper override 会回退插件目录 helper，**不代表关闭同步**。如果按上次测试状态撤回 Calendar 权限，另行记录；macOS 手动允许运行例外不自动随撤权删除。删除测试数据前确认无未知结果，原始证据继续保留私有。

恢复权限时先停止读取、退出相关宿主，再在系统设置按原记录撤权。**不要在撤权后点击 Refresh calendars 或菜单 6 来证明撤权**：它们会再次请求访问。OMD 的 Full Access 说明文字、helper ready 或先前加载的列表都不是实时系统授权证明。灰色开关、设置与实际访问矛盾时记 BLOCKED，保留脱敏观察；不自动 reset TCC、重签或改系统数据库。

回传：完整 source_commit、两个 run、校验计数、macOS/芯片/Obsidian 版本和上表。无需公开用户名、完整路径、原始请求/日历 ID、JSON、截图或笔记。全部适用自动检查和本表必测项通过后，才能合并。

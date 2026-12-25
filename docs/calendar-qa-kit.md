# Calendar QA kit / 日历测试工具包

在另一台 Mac 上用合成资料验收 Calendar，不需要复制长脚本、生成 ICS 或编译 Swift。
包内工具只供隔离测试，**不会自动导入日历、安装 helper、授权或运行整套验收**。

This offline kit supplies synthetic fixtures and explicit test actions. It does not
install dependencies, import calendars or grant access. All nine native cases
start as **NOT RUN**.

## 1. 下载、校验和首次授权 / Verify before granting access

1. 从负责人提供的 GitHub Actions 地址下载**修复后的配对候选**：插件包
   **omd-home-pr-candidate**（手动或 main 运行中可能名为
   **omd-home-main-candidate**）和 **omd-calendar-helper-macos-universal**。
   新候选尚未发布时先停止，不用旧包冒充修复版。GitHub 下载需要登录，
   artifact 有效期 14 天；过期后需要从明确的源码提交重建。
   两个 artifact 可以来自不同运行，不能仅凭同一次运行或相同版本号判断匹配。
   保留旧候选与原始结果，把本次修复候选安装到独立空 vault。
2. 解压外层 ZIP，在 Terminal 输入 `cd ` 后拖入解压目录、按 Return。
   运行以下一段，只有校验成功才会继续解压和检查内部文件：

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

3. 插件包也在其解压目录运行 `shasum -a 256 -c SHA256SUMS`，五项必须全部
   **OK**。分别保留两个包的 `build-info.json`；按以下关系核对负责人公布的
   修复候选身份，不手填或修改文件来使它们“匹配”：

   | 字段 | 期望值 |
   | --- | --- |
   | 插件版本 | 两份 `plugin_version` 均与插件包的 `omd-home/manifest.json` 一致 |
   | 插件 / helper `source_commit` | 两者完整的 40 位提交号相同，且与指定的修复提交一致 |
   | 插件 `pull_request_head` | 若存在，应与插件 `source_commit` 相同 |
   | 插件 `tested_commit` | 保存实际测试树身份；PR 合并测试树可能不同于 `source_commit` |
   | helper `workflow_source_commit` / `qa_kit_source_commit` | 本轮配对复测要求两者均与插件的 `source_commit` 一致 |
   | 两个包的 `workflow_run_url` | 分别保存实际运行地址，确认来自官方仓库的预期运行 |
   | helper `protocol_version` | `3` |

   独立打包的 helper 可能使用其他版本的打包脚本和测试工具包。本轮复测只用上表指定的配对包。
   校验值、二进制 hash、完整提交和运行地址共同保留，不能只记 `0.2.5`。
   本包应含 `fixtures/future-external.ics` 和菜单 **5**。身份不符、缺文件或
   校验失败时停止，不混用或手动修包。
4. 在专用 macOS 测试账户中使用空 Obsidian vault，不连接个人或公司日历账户。
   单独的 vault **不能隔离系统日历和授权**。把解压目录保留在固定位置；
   将插件的 `main.js`、`manifest.json`、`styles.css` 放入空 vault 的
   `.obsidian/plugins/omd-home/`，启用 **OMD Home**。打开 helper 包顶层的
   `INSTALL.md`，手动连接其中的 `omd-eventkit`。
   运行 helper 不需要 Xcode、Swift、Command Line Tools 或 npm。
5. **先完成首次拒绝，再允许访问：** 在 Obsidian 的 **Settings → OMD Home →
   Calendar** 阅读权限说明，点击 **Check helper**（已检查过时为
   **Refresh calendars**），在首次系统弹窗选择拒绝。记录明确恢复提示、无日历写入，
   并确认 **Destination → Vault note only** 仍能创建笔记。若账户早已授权，
   该子项记 **NOT RUN**，换未授权测试账户；不要重置已有权限。
6. 保存拒绝结果后，才在测试账户的 **System Settings → Privacy & Security →
   Calendars** 允许实际显示的应用/helper 条目。记录真实名称，回 Obsidian
   点 **Check helper**（已检查后为 **Refresh calendars**）。系统 **Full Access** 范围大于 OMD 的日历筛选，
   选中日历不是系统级只读授权。然后才运行菜单中的 N05/N09 等日历读取操作。

**Verify both checksum layers and source identity before running anything.**
The helper is ad hoc signed, **not Apple notarized**. If macOS blocks launch,
record **BLOCKED** and the message; do not remove quarantine or disable security.
The launcher's safe `version` check does not read calendars. **Check helper**
also attempts Calendar discovery and may request access.

## 2. 导入现成资料 / Import the supplied synthetic files

在测试账户 Calendar 中创建可写的 **OMD QA A** 和 **OMD QA B**。只导入一次，
每次在 **File → Import** 中确认目标：

| 包内文件 | 用途 / 导入目标 |
| --- | --- |
| `fixtures/boundaries.ics` | 夏令时资料 → **OMD QA A** |
| `fixtures/recurrence.ics` | 两串各六次的重复事件 → **OMD QA A** |
| `fixtures/future-external.ics` | N05-B 独立 UID 的六次重复事件 → **OMD QA Future External**；到 N05-B 才创建并导入 |
| `fixtures/scope-b.ics` | 未选中范围资料 → **OMD QA B** |
| `fixtures/read-only.ics` | N08 订阅源；**不要导入到可写日历** |

回 Obsidian **Refresh calendars**，只启用 A，B 保持关闭，
**Default calendar → OMD QA A**。通过 **⌘P → OMD Home: Open calendar**
打开日历，再 **Sync**。

资料日期固定为 **2027 年**；正常事件查询窗口是当前日期之前三个月至之后一年。
翻月份不会扩大查询范围。超出窗口时联系负责人更新合成资料，不要重复导入。
不同设备时区可能显示不同的当地日期/时刻，应比较相同 UTC 瞬间。

## 3. 双击菜单 / Run a selected test action

在 Finder 双击本目录的 **Start Calendar QA.command**，选择菜单数字：

| 菜单 | 实际行为 |
| --- | --- |
| **1 — Verify / 查看已校验包** | 显示身份、合成资料与真实 helper 路径；不读取日历 |
| **2 — N05 — Future-series protocol write** | 检查专用 A 和六次未修改的 future 序列，再执行一次协议写入 |
| **3 — N09 — Prepare one response-drop** | 选择 N09A 或 N09B，在新目录准备单次故障 wrapper；此时尚未写入事件 |
| **4 — N08 — Serve read-only fixture** | 输出本次唯一的 loopback 地址、名称与合成 UID；只服务该 ICS，以 **Ctrl+C** 停止 |
| **5 — N05-B — Read-only snapshots** | 选择修改前、Calendar 修改后或 OMD Sync 后；只读保存源数据，不修复事件 |
| **6 — Check this Terminal Calendar access** | 从当前工具宿主只读列出日历，记录私有结果，不写事件；可能请求系统权限 |
| **q — Quit** | 退出菜单 |

N09 也可以直接双击 **Prepare N09A.command** 或 **Prepare N09B.command**，
无需复制准备命令。两个入口复用菜单的包校验、协议检查及 Python 探测。
菜单 **2 / 3 / 6** 需要确认隔离测试账户并输入 **OMD QA A**；菜单 **5** 使用
**OMD QA Future External** 的独立确认。按屏幕提示输入，确认后才读取日历。
本地读取也可能产生系统授权提示；首次拒绝必须先在 Obsidian 完成。
在写入测试前先用 **6** 单独核对工具宿主授权。Obsidian 内成功不代表 Terminal 获权；
Skydive 应通过 Finder 双击入口，不在自己的内置终端替代运行。失败时停在只读预检，
请用户为实际系统显示的宿主授权，必要时完全退出并重开它，再检查。不自动重置 TCC。
撤权恢复后不要再点 **Refresh calendars** 或菜单 **6** 验证，它们可能重新请求权限；
旧列表、静态 Full Access 说明或 helper ready 都不能证明当前系统授权状态。

N05/N09 与本地订阅服务需要**已经独立安装且可用的 Python 3.7+**。
工具会尝试现有 Homebrew Python，也可输入已知解释器的绝对路径。
不会调用可能触发开发工具安装的 `/usr/bin/python3`，不会下载运行时。
缺少可用解释器时将对应子项记 **BLOCKED**；现成 ICS 导入和 helper 本身不依赖 Python。

Private results are created outside the downloaded bundle:

`~/Library/Application Support/OMD Home Calendar QA/<helper SHA-256>/`

保留菜单打印的实际绝对路径。N05-A 的 `evidence/n05/`、N05-B 的
`evidence/n05-external/<stage>/` 存在时拒绝覆盖；不要删除证据来重试。
新 N09 入口每次创建独立的 N09A/N09B 私有目录，内含 `fault/` 和
`NEXT-STEPS.txt`；不覆盖此前结果。**不要删除旧目录来重试未知结果。**
重新打开工具不会重置同一 helper 的 N05 目录。更新候选也不能代替对旧未决写入的核对；
旧目录已存在时停止，由维护者在本机确认原尝试的阶段，不能通过改名、删目录或重打包绕过保护。

### N05：协议写入与外部改动导入是两项

**N05-A — OMD helper 协议写入：**

1. 先用菜单 **2**。A 中 `OMD QA recurrence future` 必须恰有六次未改动的
   每周事件；有重复日历名、缺身份/版本或序列不符会在写入前停止。
   工具只向 A 的第三次事件发送一次 `--span future`，不自动重试。
2. 通过标准：前两次仍为原题，第三次至第六次变为
   `OMD QA future 3 onward`，六次时间和总数不变；脚本结果与 Calendar、
   OMD 的 Sync 后显示均一致。私有 JSON 不是完整原生验收的替代。
3. 新的 `outcome.txt` 会明确写入前阻塞或写入后的未知结果。只有新尝试的
   **blocked-before-write** / 退出 78 才表示没有发出 upsert；写入边界前先保存
   `write-attempted`，之后任何失败都不允许重试。stdout、stderr 和退出码留本机。
   旧包的模糊警告不能据此追认安全；旧证据先由维护者本机核对，不删目录重新运行。

**N05-B — Apple Calendar 外部修改后由 OMD 读取：**

1. 新建唯一命名的可写日历 **OMD QA Future External**，只向它导入一次
   `fixtures/future-external.ics`。这份资料使用独立 UID，初始标题为
   **OMD QA recurrence external**；不要再次导入 A 的 `recurrence.ics`。
   OMD **Refresh calendars** 后暂时只选择 External，Sync 并记录六次。
2. 打开菜单 **5**，选择 **1 — Before editing**（`before-edit`）。必须确认源快照恰有六次未修改事件。
   六次开始时间为 `2027-01-05、12、19、26、02-02、02-09` 的 `23:00Z`，
   每次一小时；Auckland 对应次日中午。比较 UTC 瞬间，不改变事件钟点。
3. 在 Apple Calendar 打开第三次，将标题改为
   **OMD QA external 3 onward**，选择 Apple 的“这次及以后”
   （**All Future Events**，具体文案随系统变化）。只做一次标题修改。
4. **先不要在 OMD Sync。** 回菜单 **5 → 2 — After editing in Calendar**（`after-edit`）；应为前两次原题、
   后四次新题，共六次，时间和时长不变。在 Calendar 直接导航到前两次确认，
   不仅依赖标题搜索。快照失败、缺事件或 Calendar 显示异常时停止并保留现场；
   此时还不能把问题归因于 OMD Sync。
5. 上一步通过后，回 OMD 点 **Sync**，检查同样的六次及标题分布，再用菜单
   **5 → 3 — After OMD Sync**（`after-sync`）保存第三份源快照。OMD List、Calendar 和三阶段源证据
   应一致。原始 JSON 与 `summary.json` 仅留在私有证据目录。
6. 完成后恢复仅选择 A，**Default calendar → OMD QA A**。N05-A、N05-B 都通过
   才标 N05 **PASS**。OMD 编辑器目前没有 **This and future** 选项；A 测协议，
   B 测外部修改后的读取，不能互相替代。

**恢复：** 任一错误先检查已保存 JSON 和 Calendar 实际状态；写入可能已经发生，
不要重复运行写入、重复导入或猜测重建缺失事件。独立 UID 是隔离测试资料的改进，
不证明先前问题由 UID 冲突造成。保留三阶段证据后交负责人确认；如需重做，
由负责人准备新尝试和新合成身份，不覆盖本次记录。

### N09A / N09B：分别双击准备、只保存一次、恢复真实 helper 后先重启再同步

两个入口只准备故障，不创建事件、不改 Obsidian 设置，也不安装 Python。
首次使用前按第 1 节校验两层 checksum 和两份包的 source_commit，连接真实
helper，确认权限及唯一可写的 **OMD QA A**。不需要为这两项导入 ICS 或改时区。
准备会先读取并校验目标日历；权限、返回数据或目标日历不符合时，不会预留
`fault/` 或 armed 标记。修复准备问题后可重新准备；已有 `fault/` 的尝试必须保留，
不能删除后重新 armed。准备失败不是一次真实丢响应验收。

1. **开始前先恢复真实 helper，并确认上一项已核对、恢复。** 双击本目录的
   **Prepare N09A.command**。确认隔离账户并输入 **OMD QA A**；若找不到现成
   Python，输入已有解释器的绝对路径，或停止并记 **BLOCKED**。
2. 准备成功会打印用例、新会话目录、**QA helper override**、真实 helper
   恢复路径和证据路径。`NEXT-STEPS.txt` 保存同样的信息和本用例操作顺序。
   可明确选择把当前 wrapper 路径复制到剪贴板；复制失败时从输出/文件手动复制。
   脚本不自动改变设置。不要为重新查看路径而再次双击准备入口，应查看本次文件。
3. 在 **Settings → OMD Home → Calendar → Advanced Calendar helper →
   Helper override** 粘贴本次 wrapper 的绝对路径，等待设置保存。随后
   **⌘P → OMD Home: Create event**，Title 必须完全为
   **OMD QA unknown result**，All day 关闭，Start/End 使用有效当地时间
   （A 可用 `2027-01-06 14:00–15:00`），
   **Destination → Vault + OMD QA A**，**只点一次 Save**。
4. 应显示 **OMD Home could not confirm this save. Check Apple Calendar, then
   sync before saving again.** 真实 helper 成功一次后，wrapper 保存响应并返回
   非法 JSON，以测试实际“已提交但丢响应”。立即把 **Helper override** 恢复为
   本次打印的真实 helper 路径。尚不点击 **Sync / Retry full sync**。
5. 在 Apple Calendar 确认该用例的实际事件一个，在 vault 的 **Calendar/Events**
   确认关联笔记一篇。在笔记 `## Notes` 下追加 `OMD-N09-A-BODY-KEEP`，
   保存 vault 外私有副本；不改 YAML。用 **⌘Q** 完全退出并重开 Obsidian。
6. 打开 Calendar，仍不点 Sync。应保留 **Calendar write not confirmed**；
   事件普通字段不可编辑，没有普通 **Save** 或 **Recreate…**，有
   **Retry full sync**。重启或被动刷新就清除未知状态时记 **FAIL**。
7. **N09A：** 保持 Apple Calendar 事件原样，首次点击 **Retry full sync**。
   应恢复 `sync-state: clean`，清除 `calendar-unavailable-reason`，正文标记保留。
   再 Sync 两次、重启：本用例事件/笔记各一、身份和时间不变。
8. 保存 A 的结果后，可在 Apple Calendar 将已恢复事件改名
   **OMD QA N09-A completed**，正常 Sync 后再开始 B，避免混淆。
   双击 **Prepare N09B.command**，使用打印的新路径重做第 2–6 步：
   初始标题仍必须为 **OMD QA unknown result**，可用 `2027-01-07 14:00–15:00`，
   正文标记改为 `OMD-N09-B-BODY-KEEP`。两份目录和证据都保留。
9. **N09B：** 恢复真实 helper并重启、检查保护状态后，在第一次 Sync 前，
   仅在 Apple Calendar 把 B 标题改成 **OMD QA N09-B Calendar edited**。
   保留时间、备注和所属日历。回 OMD 首次 Sync，再点击关联事件，应打开
   **Review Calendar write**，比较 **Note version / Calendar version**。
   只允许 **Cancel / Use calendar version**，不能提供 **Use note version**。
10. 点击 **Use calendar version**。只采纳 Calendar 版本更新关联笔记，
    YAML 标题和首个 H1 更新，正文标记保留；文件名可以不变。
    Calendar 标题、时间和日历不被旧笔记覆盖。再 Sync 两次并重启，
    B 的系统事件/关联笔记仍各一且 clean。

每项的实际提交证据在本次目录
`fault/calendar-native-private-results/request.*` 和 `response.*`。
成功响应须含 `ok: true`、事件身份、正确 `appleCalendarId`，且其
`clientRequestId` 与请求及关联笔记的 `calendar-request-id` 一致。
真实写入失败不是“成功提交后丢响应”的 PASS。原始 JSON、笔记和截图只留私有存储。

新入口生成的 wrapper 只允许一次明确 armed 的创建；之后拒绝再次写入，
始终拒绝删除。成功准备另一会话后，上一新式 wrapper 也拒绝写入；读取仍可转交。
**这不能撤销早期测试包已生成的旧 wrapper。** 在开始本轮前先恢复真实 helper，
不要再使用早期手动准备的路径。会话保护也不代表上一项已经恢复成功。
逐项运行，不要同时打开两个准备窗口；会话保护不能取消已经执行中的写入。
先恢复真实 helper 并核对上一项的实际结果，再准备下一项。

**恢复：** 无论提示什么，先恢复真实 helper，核对 Calendar 和对应笔记，
保留证据；不再次 Save、不点 **Recreate…**，不重新 armed 或删除 claim/fault。
未知结果未处理完时停止下一项；必要时停用测试 vault 的插件。
若 macOS 阻止 `.command`，记录提示并停止，不绕过系统安全检查。

### N08：真正的只读订阅

菜单 **4** 启动后保持窗口打开，在 Calendar **File → New Calendar Subscription**
复制本次输出的 **Subscription URL** 和 **Subscription name**，每次会话地址与名称不同，
不复用旧固定地址，不删除或借用旧订阅；合成事件 UID 也独立。
只保留在测试账户。若该系统不支持 loopback 订阅则记 **BLOCKED**；
把 ICS 导入可写日历不能替代此项。

OMD **Refresh calendars** 后启用该订阅：应标记 **Read only**，不可成为
**Default calendar**。打开事件，在 **Create linked vault note** 中点
**Create note**，确认只有 vault note 新建，源事件不变。
修改笔记 YAML 的 `title` 再 Sync，打开比较界面应显示 **Read-only Calendar event**：
可选 **Use calendar version** 导入 Calendar 字段，或 **Detach** 保留笔记修改；
不应提供 **Use note version**，也不能把笔记内容写回订阅。正文应保留。
先验证 **Use calendar version** 后字段与源一致且正文保留；再修改同一笔记的 YAML
`title`、Sync，重开只读比较后验证 **Detach**。不要为同一源事件建立重复关联笔记。
比较界面的 **Detach** 或事件页 **Detach link → Detach** 会直接解除关联、
保留 vault-only note，没有确认弹窗。
此后两条 UI 表示可能分别对应源事件和本地笔记，不等于系统产生两个事件。

**恢复：** **Ctrl+C** 停止服务，删除仅用于本次测试的订阅。不要修改源数据库。

## 4. 九组结果表 / Native acceptance record

此工具包减少准备与命令复制，不能自动证明系统 UI、授权和重启后的行为。
以通过校验的本包手册为本候选操作依据，旧候选结果保留原身份，不自动转为新候选 PASS。
本轮只补实际受影响的项目；详细最小补测范围见[候选补测说明](calendar-retest-zh.md)。
下表供完整验收使用，未重测项目保留旧候选记录或标 **NOT RUN**，不要预填 PASS。

### 其余六组的界面操作 / Remaining UI cases

**N01 — 范围、创建、重启**

1. 先观察 A 的事件出现、B 的测试事件不出现。设置中启用 B，确认其出现；再关闭 B。
2. **⌘P → OMD Home: Create event**，Title 填 `OMD QA linked baseline`，
   Start/End 填当地时间 `2027-01-06 14:00 / 15:00`，
   **Destination → Vault + OMD QA A → Save** 一次。
3. 确认 Calendar 中事件一个，vault 的 **Calendar/Events** 中笔记一篇。
   在笔记 `## Notes` 下添加 `OMD QA BODY KEEP`；保存私有副本供 N07 对照。
   **Sync** 两次再重启，数量、身份、时间和正文标记应保留。

**N02 — LA 夏令时的时刻**

1. 在明确管理的专用 Mac 使用 `America/Los_Angeles`；先记录原时区/自动设置。
   找到春季 timed：`2027-03-14 01:30 -08:00 → 03:30 -07:00`；
   秋季 repeated hour：`2027-11-07 01:30 -07:00 → 01:30 -08:00`，都经过一小时。
2. 先 **Destination → Create linked vault note → Save**，再只修改 Title，
   Save、Sync、重启。通过笔记 YAML 比较原 UTC 瞬间，不能把秋季同钟点当成零时长。
3. 在另一条可丢弃关联事件中把 End 改成不晚于 Start，Save 应报明确范围错误、
   保留草稿且不写入。结束后恢复原时区。

**N03 — 全天的排他日期边界**

1. 分别在 LA 与 `Pacific/Auckland` 的受控专用 Mac 会话检查四条 all-day：
   LA `03-14→03-15`、`11-07→11-08`；NZ `04-04→04-05`、`09-26→09-27`（均为 2027 年）。
2. **All day** 开启，每条只占一天，End 为下一天；建立 linked vault note，
   只改标题，Save、Sync、重启，YAML 应保留日期字符串和 `all-day: true`。
   23/25 小时的实际跨度合法，不要求固定 24 小时。
3. 另用可丢弃事件测试 timed → All day → timed；切换后检查日期，再主动把
   End 设成 Start 测拒绝。All day 切换本身会修正无效 End，不能代替无效输入测试。
   关闭 All day 不保证恢复原钟点；应显示本地时间与时区说明。结束后恢复原时区。

**N04 — 单次重复事件与移动**

1. `OMD QA recurrence this` 在 `2027-01-05、12、19、26、02-02、02-09`
   的 `21:00Z` 各一次。OMD 打开第三次，只改 Title 为 `OMD QA this 3`，Save。
   其余五次保持原题和时间，六次总数不变；没有主动关联时不要求生成笔记。
2. 在 Calendar 把第三次移后 30 分钟，仅选择这一次；OMD Sync 后打开移动后的
   事件再次改 Title、Save。应仍定位同一次，不改相邻事件，也不另建替代事件。

**N06 — 撤回与恢复**

1. 保留准备阶段“首次拒绝”和后续授权的独立结果。建立 N01 baseline 后保存私有
   笔记副本，在 OMD 打开其编辑窗口，再到系统设置撤回实际请求应用/helper 的权限。
2. 如果系统不要求重启，回同一个编辑窗口改 Title 并 Save，再 Sync。应显示明确的
   权限/恢复指引，笔记和原系统事件保留，不覆盖源事件，不报告确定成功。
3. 如果 macOS 要求退出或重启应用，先记录提示再执行；旧编辑窗口会关闭，
   **“撤权后旧窗口 Save”子项记 NOT RUN**，不能重开窗口冒充同一个过期编辑器。
   可另做恢复路径：在无权限期间用 Source mode 仅改 baseline 笔记 YAML 的 `title`，
   保留其余身份、时间和正文，保存私有副本，再 Sync。应出现 **Calendar sync paused**
   或同义设置/读取失败说明，指向检查权限后 **Retry sync**，不能把事件当作确定缺失
   或直接引导 Recreate。笔记中尚未同步的标题修改应保留；这不是要求手工添加
   `sync-state` 或 `pending-direction`。
4. 重新允许权限，按系统提示重启实际请求应用。回 OMD 点 **Check helper**（已检查后为 **Refresh calendars**），
   必要时重新选择 A，点 **Sync** 或 **Retry sync**。确认待同步修改按正常同步/冲突
   路径处理、正文保留、事件/笔记各一。分别记录首次拒绝、撤回后旧窗口、替代 YAML
   路径和恢复结果；替代路径通过不等于旧窗口子项通过，N06 整组仍可能未完成。

**恢复：** 恢复测试前的权限设置，不重置主账户。权限尚未恢复时保留笔记和身份，
不要重复 Save、删除日历或重建事件。

**N07 — 过期冲突与再次冲突**

1. baseline 笔记 Source mode 仅改 YAML `title` 为 `OMD QA note v1`；
   Calendar 改为 `OMD QA calendar v1`。Sync 后打开事件，确认比较两份版本。
2. 保持比较窗口，在 Calendar 再改为 `OMD QA calendar v2`，回旧窗口选
   **Use note version**：应拒绝过期选择、不覆盖 v2。**Cancel → Sync → 重新打开**，
   再选最新版本，双方一致且事件/笔记各一。
3. 再分别改 `OMD QA note v3 / OMD QA calendar v3`，Sync，应产生新冲突，
   这次选相反版本。另测正常编辑期间源被修改后 Save 应被拒绝。
   对一次冲突 **Cancel** 后重启，两份版本和 `OMD QA BODY KEEP` 都保留。

| ID | 操作与通过标准摘要 | 初始结果 | 私有证据 / 实际提示 |
| --- | --- | --- | --- |
| N01 | 切换 B 显示范围；创建 linked baseline；两次 Sync 与重启后事件/笔记各一 | NOT RUN | |
| N02 | LA 春/秋 timed 只改标题；UTC 瞬间与 1 小时时长不变；无效范围不写入 | NOT RUN | |
| N03 | LA/NZ 全天 round trip；End 为下一日排他边界；23/25 小时日期不漂移 | NOT RUN | |
| N04 | this 序列仅改第三次，再在 Calendar 移动 30 分钟后于 OMD 修改；始终六次 | NOT RUN | |
| N05 | A：一次 future 协议写入；B：独立 UID、三阶段只读快照与外部改动；两项均前二/后四、共六次 | NOT RUN | A：；B before-edit / after-edit / after-sync： |
| N06 | 首次拒绝、授权、撤回时编辑、再恢复；提示明确，无覆盖、丢笔记或重复 | NOT RUN | |
| N07 | 双方冲突、旧比较期间再次修改、第二次冲突和 Cancel；无过期覆盖 | NOT RUN | |
| N08 | 真只读订阅、只读比较仅提供 Calendar/Detach；正文保留、源不变 | NOT RUN | |
| N09 | 一次真实提交后丢响应；恢复真实 helper 并 Sync；事件/笔记各一，有成功响应证据 | NOT RUN | |

- 记录 macOS/芯片/Obsidian 版本、时区、候选源码与 helper hash，不记录序列号。
- N02/N03 需在明确管理的专用测试 Mac 上验证目标时区。**时区属于整台机器**，
  切换 macOS 用户不能隔离；先记录原时区和自动设置，结束后恢复。
  缺某时区条件记 **NOT RUN**，不靠其他时区显示或 CI 推断通过。
  秋季两个 `01:30` 是不同瞬间，从 linked note YAML 比较 UTC 时刻，
  不为检查而重新输入模糊钟点。
- N07 旧冲突比较被拒绝后先 **Cancel → Sync → 重新打开**，再选择最新版本。
  原笔记正文和两份版本都应保留。
- 只使用 **PASS / FAIL / BLOCKED / NOT RUN**。记录 N05 两项、N06 各阶段和
  N03 两个时区的子结果，部分完成不等于整组 PASS。

## 5. 恢复与隐私 / Restore and keep evidence private

先按上方 **N09A / N09B** 恢复真实 helper，再停止 **N08** 本机服务。停用测试插件后恢复原 helper/设置；
删除只属于本次测试的日历、订阅和资料。恢复原机器时区及测试账户权限设置，
不要重置主账户权限、删除真实事件或直接读写 Calendar SQLite 文件。

原始 JSON、截图、Calendar 标识、账户信息和实际结果只留在本机私有记录或私有 QA
仓库，**不要上传公开 issue/PR**。打包内容只有合成资料与通用工具；下载包内不会包含
个人测试证据。缺少运行时、被系统拦截或结果不明时保存现场，联系负责人后再处理。

Restore the verified real helper before reconciliation. Keep raw evidence private.
Never retry an uncertain create or treat a build/checksum result as native PASS.

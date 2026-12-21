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
| **3 — N09 — Prepare one response-drop** | 检查 A，准备单次故障 wrapper；此时尚未写入事件 |
| **4 — N08 — Serve read-only fixture** | 只在 `127.0.0.1:8765` 服务合成资料；以 **Ctrl+C** 停止 |
| **5 — N05-B — External-series snapshot** | 选择 `before-edit`、`after-edit` 或 `after-sync`；只读保存 External 日历源数据，不修复事件 |
| **q — Quit** | 退出菜单 |

菜单 **2 / 3** 需要确认隔离测试账户并输入 **OMD QA A**；菜单 **5** 使用
**OMD QA Future External** 的独立确认。按屏幕提示输入，确认后才读取日历。
本地读取也可能产生系统授权提示；首次拒绝必须先在 Obsidian 完成。

N05/N09 与本地订阅服务需要**已经独立安装且可用的 Python 3.7+**。
工具会尝试现有 Homebrew Python，也可输入已知解释器的绝对路径。
不会调用可能触发开发工具安装的 `/usr/bin/python3`，不会下载运行时。
缺少可用解释器时将对应子项记 **BLOCKED**；现成 ICS 导入和 helper 本身不依赖 Python。

Private results are created outside the downloaded bundle:

`~/Library/Application Support/OMD Home Calendar QA/<helper SHA-256>/`

保留菜单打印的实际绝对路径。N05-A 的 `evidence/n05/`、N05-B 的
`evidence/n05-external/<stage>/` 和 N09 的 `fault/` 存在时拒绝覆盖。
**不要删除证据、重置标记或重新 armed 来重试。**

### N05：协议写入与外部改动导入是两项

**N05-A — OMD helper 协议写入：**

1. 先用菜单 **2**。A 中 `OMD QA recurrence future` 必须恰有六次未改动的
   每周事件；有重复日历名、缺身份/版本或序列不符会在写入前停止。
   工具只向 A 的第三次事件发送一次 `--span future`，不自动重试。
2. 通过标准：前两次仍为原题，第三次至第六次变为
   `OMD QA future 3 onward`，六次时间和总数不变；脚本结果与 Calendar、
   OMD 的 Sync 后显示均一致。私有 JSON 不是完整原生验收的替代。

**N05-B — Apple Calendar 外部修改后由 OMD 读取：**

1. 新建唯一命名的可写日历 **OMD QA Future External**，只向它导入一次
   `fixtures/future-external.ics`。这份资料使用独立 UID，初始标题为
   **OMD QA recurrence external**；不要再次导入 A 的 `recurrence.ics`。
   OMD **Refresh calendars** 后暂时只选择 External，Sync 并记录六次。
2. 打开菜单 **5**，选择 **before-edit**。必须确认源快照恰有六次未修改事件。
   六次开始时间为 `2027-01-05、12、19、26、02-02、02-09` 的 `23:00Z`，
   每次一小时；Auckland 对应次日中午。比较 UTC 瞬间，不改变事件钟点。
3. 在 Apple Calendar 打开第三次，将标题改为
   **OMD QA external 3 onward**，选择 Apple 的“这次及以后”
   （**All Future Events**，具体文案随系统变化）。只做一次标题修改。
4. **先不要在 OMD Sync。** 回菜单 **5** 运行 **after-edit**；应为前两次原题、
   后四次新题，共六次，时间和时长不变。在 Calendar 直接导航到前两次确认，
   不仅依赖标题搜索。快照失败、缺事件或 Calendar 显示异常时停止并保留现场；
   此时还不能把问题归因于 OMD Sync。
5. 上一步通过后，回 OMD 点 **Sync**，检查同样的六次及标题分布，再用菜单
   **5 → after-sync** 保存第三份源快照。OMD List、Calendar 和三阶段源证据
   应一致。原始 JSON 与 `summary.json` 仅留在私有证据目录。
6. 完成后恢复仅选择 A，**Default calendar → OMD QA A**。N05-A、N05-B 都通过
   才标 N05 **PASS**。OMD 编辑器目前没有 **This and future** 选项；A 测协议，
   B 测外部修改后的读取，不能互相替代。

**恢复：** 任一错误先检查已保存 JSON 和 Calendar 实际状态；写入可能已经发生，
不要重复运行写入、重复导入或猜测重建缺失事件。独立 UID 是隔离测试资料的改进，
不证明先前问题由 UID 冲突造成。保留三阶段证据后交负责人确认；如需重做，
由负责人准备新尝试和新合成身份，不覆盖本次记录。

### N09：准备 wrapper、只保存一次、立即恢复 helper

1. 确认 OMD 使用匹配的真实 helper，选择菜单 **3**。工具先只读检查 Calendar
   访问及唯一可写的 A，成功后才创建 `fault/`。若访问检查失败、**尚未产生
   `fault/`**，先恢复系统授权，必要时重启请求访问的应用，再运行准备；这是重试
   只读预检。若 `fault/` 已存在则停止，保留它，不删除、重新 armed 或重复准备。
   准备成功会打印 **QA helper override**、真实 helper
   **restore path** 和私有证据路径。复制打印的 wrapper 绝对路径，在
   **Settings → OMD Home → Calendar → Advanced Calendar helper →
   Helper override** 粘贴。读取和协议检查会转交真实 helper。
2. **⌘P → OMD Home: Create event**，新建标题必须完全为
   **OMD QA unknown result**，填写有效 Start/End，
   **Destination → Vault + OMD QA A**，只点一次 **Save**。
   wrapper 只允许这个日历中带请求标记的新测试事件；真实 helper 成功一次后，
   它保存响应并故意返回非法 JSON。预期 OMD 提示 **Calendar write not confirmed**
   或相同含义的结果未知说明，指引打开恢复笔记并 **Retry Sync**，不显示确定成功、
   不自动创建第二次，也不提供 **Recreate…** 作为此时的恢复动作。
3. **马上恢复真实 helper**：将 **Helper override** 改回菜单打印的
   restore path。若原本使用插件目录的 helper，可恢复空覆盖路径；
   清空是回退到插件目录，并非关闭 Calendar。先确认恢复路径存在且版本匹配。
4. 在第一次恢复 Sync **之前**重启 Obsidian，确认恢复笔记保留原请求身份。
   若源事件尚未核实，应继续说明结果未知并提供 **Retry Sync**；若启动时只读查询
   已按请求身份找到源事件，允许显示待验证关联的 **Verify Calendar link** 与
   **Retry sync**。两种状态都应要求先同步，不允许普通编辑、Save 或 **Recreate…**，
   不要求只读查询已经匹配后仍显示未知结果标题。磁盘中的
   `calendar-unavailable-reason: write-result-unknown` 可能保留到显式同步完成，
   不能单凭该字段判断当前 UI 必须是哪一种状态。
   在 Calendar 查看最新源事件，再 **Sync**、**Retry sync** 或 **Retry full sync**
   完成验证；成功后未知结果或待验证关联提示应清除。不要再点 Save、Create 或
   Recreate；再 Sync 两次并重启，系统事件和关联笔记应各一个、身份一致。
5. 私有成功响应应包含 `ok: true`、事件身份、正确日历和请求标记。
   实际写入失败不等于“已提交但丢响应”通过；保留实际错误。

**恢复：** wrapper 未 armed 后会正常转交命令，不能靠它阻止误点第二次 Save。
所以必须立即恢复真实 helper，并先核对/同步现有事件。
不要重新 armed、清除 claim 标记或删除 `fault/` 来重试；结果不明时停止写入、
保留笔记和证据并联系负责人。需要另一轮故障测试时，请负责人准备新的隔离尝试，
不能在本次未知结果上重试。

### N08：真正的只读订阅

菜单 **4** 启动后保持窗口打开，在 Calendar **File → New Calendar Subscription**
输入 `http://127.0.0.1:8765/read-only.ics`，命名为 **OMD QA Read Only**，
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
以通过校验的本包手册为本候选操作依据，不沿用旧包的提交身份和未修正步骤。
以下记录表不要预填 PASS；旧候选的结果单独保留，不能自动转为修复候选 PASS。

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
2. **All day** 开启，每条只占一天，End 为下一天且为**排他边界**，不是最后一个
   仍占用的日期。例如 `03-14 → 03-15` 只显示 14 日；不要把 End 改回 14 日。
   建立 linked vault note，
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
   或同义设置/读取失败说明，指向检查权限后 **Retry Sync**，不能把事件当作确定缺失
   或直接引导 Recreate。笔记中尚未同步的标题修改应保留；这不是要求手工添加
   `sync-state` 或 `pending-direction`。
4. 重新允许权限，按系统提示重启实际请求应用。回 OMD 点 **Check helper**（已检查后为 **Refresh calendars**），
   必要时重新选择 A，Sync 或 **Retry full sync**。确认待同步修改按正常同步/冲突
   路径处理、正文保留、事件/笔记各一。分别记录首次拒绝、撤回后旧窗口、替代 YAML
   路径和恢复结果；替代路径通过不等于旧窗口子项通过，N06 整组仍可能未完成。

**恢复：** 恢复测试前的权限设置，不重置主账户。权限尚未恢复时保留笔记和身份，
不要重复 Save、删除日历或重建事件。

**N07 — 过期冲突与再次冲突**

1. baseline 笔记 Source mode 仅改 YAML `title` 为 `OMD QA note v1`；
   Calendar 改为 `OMD QA calendar v1`。Sync 后打开事件，确认比较两份版本。
2. 保持比较窗口，在 Calendar 再改为 `OMD QA calendar v2`，回旧窗口选
   **Use note version**：应提示源事件已改变、未覆盖，并告诉用户回 Calendar 查看
   最新版本；v2 应保留。**Cancel → Sync → 重新打开**，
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
| N06 | 分别记录首次拒绝、授权、旧窗口撤回后 Save、替代 YAML 路径、恢复；提示明确，无覆盖或重复 | NOT RUN | 首次拒绝：；旧窗口：；替代路径：；恢复： |
| N07 | 双方冲突、旧比较期间再次修改、第二次冲突和 Cancel；无过期覆盖 | NOT RUN | |
| N08 | 真只读订阅、创建 note、只读比较仅提供 Calendar/Detach；正文保留，源不变 | NOT RUN | |
| N09 | 预检后只丢一次成功响应；明确未知结果；先恢复 helper 再 Sync，无 Save/Recreate 重试；各一份 | NOT RUN | |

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

先 [恢复 N09 真实 helper](#n09准备-wrapper只保存一次立即恢复-helper)，再停止
[N08 本机服务](#n08真正的只读订阅)。停用测试插件后恢复原 helper/设置；
删除只属于本次测试的日历、订阅和资料。恢复原机器时区及测试账户权限设置，
不要重置主账户权限、删除真实事件或直接读写 Calendar SQLite 文件。

原始 JSON、截图、Calendar 标识、账户信息和实际结果只留在本机私有记录或私有 QA
仓库，**不要上传公开 issue/PR**。打包内容只有合成资料与通用工具；下载包内不会包含
个人测试证据。缺少运行时、被系统拦截或结果不明时保存现场，联系负责人后再处理。

Restore the verified real helper before reconciliation. Keep raw evidence private.
Never retry an uncertain create or treat a build/checksum result as native PASS.

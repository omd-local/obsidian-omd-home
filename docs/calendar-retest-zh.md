# Skydive 复测 OMD Home 的全天事件与保存提示

在专用测试 Mac 的隔离账户运行。关闭旧测试库的 Obsidian 窗口，保留上次的笔记、事件和回执。准备 Git、Node.js 24、Swift 6 工具链和可运行的 Python 3.7+。先记下原系统时区、自动时区开关和日历权限。以下操作只使用本机的测试日历。

## 从指定提交安装

把委托人发来的 `export OMD_TEST_REV=...` 一行粘贴到终端，然后在同一个窗口运行下面整段。它会创建一个新测试库，同时安装新版插件和本机构建的 helper。保留这个终端窗口供 N09 使用。

```sh
omd_retest_install() (
  set -eu
  umask 077
  : "${OMD_TEST_REV:?请先设置这次复测的完整 Git 提交号}"
  qa_base="$HOME/Developer/OMD-Calendar-QA"
  mkdir -p "$qa_base"
  run_dir=$(mktemp -d "$qa_base/retest.XXXXXX")
  git init -q "$run_dir/source"
  cd "$run_dir/source"
  git fetch -q --depth=1 https://github.com/omd-local/obsidian-omd-home.git "$OMD_TEST_REV"
  git checkout -q --detach FETCH_HEAD
  test "$(git rev-parse HEAD)" = "$OMD_TEST_REV"
  npm ci
  npm run build
  npm run build:eventkit
  npm run install:test-vault
  plugin="$PWD/test-vault/.obsidian/plugins/omd-home"
  for file in main.js manifest.json styles.css; do cmp "$file" "$plugin/$file"; done
  cmp dist/omd-eventkit "$plugin/omd-eventkit"
  "$plugin/omd-eventkit" version
  shasum -a 256 "$plugin/main.js" "$plugin/omd-eventkit"
  printf '\n提交 %s\n请在 Obsidian 打开这个库：%s/test-vault\n本终端下一条命令：\ncd "%s"\n' "$OMD_TEST_REV" "$PWD" "$PWD"
)
omd_retest_install
```

看到 helper 返回 `ok: true`、`version: 3` 和新库路径后，执行输出的 `cd` 命令。用 Obsidian 的 **Open folder as vault** 打开该库，启用 OMD Home。在 **Settings → OMD Home → Calendar → Advanced Calendar helper** 选 **Use bundled**，检查 helper，刷新日历，在测试账户中按需允许完整日历访问。

## N03 · 全天事件

**复测从 Apple 日历创建关联笔记。** 若已在 `e64ec28` 完成其余验收，本轮只需第 1、2 步。
使用本次提交构建的新测试库。上次的 LA、NZ 测试日历已有这些事件时，直接复用，跳过导入；每轮只勾选对应的测试日历。
先跑 LA spring。第一次点 **Save** 后，记录是否直接重开编辑器，以及笔记是否为 `clean`。此时 Apple 日历应保留原始标题。再只改标题，完成两次 Sync 和重启，核对两端标题、起止日期和数量。LA spring 通过后，用同样的步骤完成另外三条。
如需核对上次遗留的 `error` 或 `pending` 笔记，请保留原库。在其副本中装入本次构建，切到相应时区并只选择对应的测试日历，然后跑一次 Sync。若 Apple 事件仍与笔记内容一致，应恢复为 `clean`，打开时应直接进入编辑器。
若出现错误，请记录失败发生在首次 Save、重开、改标题还是 Sync，并抄下提示原文。只回传 `sync-state`、`pending-direction` 和 `sync-hash`、`calendar-modified-at` 是否存在。内部 ID、字段值和原始日志留在测试机。

1. 在 Apple 日历新建两个可写的本机测试日历，例如 `OMD QA LA Retest` 和 `OMD QA NZ Retest`。先将系统时区设为 `America/Los_Angeles`，重开 Apple 日历和 Obsidian，在 LA 测试日历中导入一次 `scripts/calendar-qa-kit/fixtures/boundaries.ics`。在 OMD 刷新并只勾选该测试日历。完成 LA 两行后切换到 `Pacific/Auckland`，重开两款应用，向 NZ 测试日历导入一次相同文件，仅选 NZ 测试日历。各轮将该测试日历也设为默认日历；第 3 步可在 LA 这一轮顺手完成。每个时区只检查下表中属于它的两条，按目标日历核对数量。

   | Apple 日历中的原始标题 | OMD 开始 | OMD 排他结束 |
   | --- | --- | --- |
   | OMD QA LA spring all-day | 2027-03-14 | 2027-03-15 |
   | OMD QA LA fall all-day | 2027-11-07 | 2027-11-08 |
   | OMD QA NZ fall all-day | 2027-04-04 | 2027-04-05 |
   | OMD QA NZ spring all-day | 2027-09-26 | 2027-09-27 |

2. 每条先在 Apple 日历确认原始事件是全天、占哪一天。然后在 OMD 打开它，确认 **All day** 开启、两个日期与表相符。在 **Destination** 选 **Create linked vault note**，原样点 **Save**，重新打开，只把标题加上 `retest` 并保存。Sync 两次，重启 Obsidian。**通过标准**为目标日历中只有一条事件，库中只有一篇 `clean` 的关联笔记，两端标题一致。Apple 事件仍占原本的一天，笔记仍有 `all-day: true`，起止日期均为表中的纯日期。记录每条的结果。若 Apple 导入后的原始日期已不符，单独记录它及导入时区。
3. 在 LA 时区另建一条独立的关联定时事件，例如 12 月 22 日 23:45 到 23 日 00:15。在 OMD 切到 **All day**，核对界面为 22 日开始、23 日排他结束，保存、Sync、重启。**通过标准**为 Apple 日历在 22 日的全天栏只显示一条，笔记保持 `all-day: true` 和这两个纯日期。再尝试让全天结束等于开始，应出现校验提示，两端原值都保留。用一条一次性副本切回定时，验证本地时间控件、Apple 定时显示与笔记中的定时值。
4. 用已同步的一条关联笔记复测冲突提示。没有外部编辑时，同步并重开两次，应直接进入编辑。再保持 OMD 编辑器打开，在 Apple 日历给同一条改标题并保存，回到 OMD 提交另一个标题，应提示真实冲突，Apple 的新标题得到保留。把这项和 N03 日期分别记录。

## N09 · 一次保存后丢失响应

1. 在测试账户中准备**唯一一个**名为 `OMD QA A` 的可写日历。若复用原测试账户，先给上次的专用 A 日历改一个归档名（保留其中的事件和回执），再建空的 A；也可以使用新的隔离测试账户。在 OMD 刷新日历，先勾选新 A，再在 **Default calendar** 选择新 A。在新 A 和本次测试库中确认 `OMD QA unknown result` 数量都为零。
2. 在刚才切到新源码目录的终端运行一次下面这段。如果 Terminal 请求日历读取权限，只在测试账户授权。记下输出的 QA helper 路径、真实 helper 路径和私有证据目录。

   ```sh
   (
     set -eu
     umask 077
     test "$(git rev-parse HEAD)" = "$OMD_TEST_REV"
     export OMD_QA_KIT="$PWD/scripts/calendar-qa-kit"
     export OMD_CALENDAR_HELPER="$PWD/test-vault/.obsidian/plugins/omd-home/omd-eventkit"
     OMD_QA_WORK=$(mktemp -d "$PWD/../n09.XXXXXX")
     OMD_QA_PYTHON=$(command -v python3)
     export OMD_QA_WORK OMD_QA_PYTHON
     sh "$OMD_QA_KIT/tools/n09-prepare.sh"
   )
   ```

3. 将输出的 **QA helper override** 设为 **Advanced Calendar helper → Helper override**。先开始私下录屏或观察提示区域。打开 **Create event**，新建 `OMD QA unknown result`，目的地选 **Vault + OMD QA A**。**Save 只点一次**。立即记录提示原文，并单独记录日历视图内的恢复状态。**提示通过标准**为用户能看到写入结果尚未确认、下一步用 Sync 恢复、不要再次普通保存的指引；预期提示为「OMD Home could not confirm this save. Check Apple Calendar, then sync before saving again.」，显示约 12 秒。只有通用恢复计数或后台日志时，请按实际情况记录。
4. 立即选 **Use bundled** 恢复真实 helper。在再次同步前先确认 Apple 的新 A 中已经有一条该事件，再 Sync 对账，追加两次 Sync 并重启。**恢复通过标准**为新 A 中仍是一条事件、库中一篇关联笔记且状态为 `clean`；私有证据目录 `calendar-native-private-results/` 中的成功回执为 `ok: true`，请求和响应的 `clientRequestId` 相同。不要再次点 Save、选择 Recreate 或重新触发丢包。

最后恢复真实 helper、原系统时区和自动时区选项，并把测试账户的权限恢复原状。请回传完整提交号、macOS/Obsidian 版本和本轮实际运行的项目。若只做 N03 的关联笔记复测，回传四条全天事件的结果即可。逐项填 PASS / FAIL / BLOCKED，未看到的提示标明「未观察到」。原始 JSON、内部 ID、截图和录屏保存在测试机。

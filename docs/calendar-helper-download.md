# Calendar helper downloads (optional macOS testing)

Apple Calendar sync uses a separate local EventKit executable. Basic Capture,
Inbox review and Markdown-only events do not need it. A precompiled helper needs
**macOS 14 or later**, but no Swift, Xcode or Command Line Tools on the test Mac.
The universal test package contains both **Apple Silicon and Intel** code.

## Choose the matching test package

The current download route is a **CI test artifact**, not a signed public helper
release. The published plugin **0.2.5** Release and the Obsidian directory install
contain only the three plugin files. The plugin does not download, install or
update the helper.

Use the **paired plugin and helper artifacts identified by the maintainer**.
A version such as `0.2.5` can identify several unreleased candidates. Replacing
only the plugin leaves Calendar behavior in the older helper unchanged.

1. Unzip the supplied plugin candidate. Run `shasum -a 256 -c SHA256SUMS`
   in its folder and check that all five entries pass. Open `build-info.json`
   and compare the full 40-character `source_commit` with the one supplied
   for the candidate. For a PR, `pull_request_head` must match that value.
   Keep `tested_commit` separately because it may identify a test merge.
2. Open the maintainer-provided [CI run](https://github.com/omd-local/obsidian-omd-home/actions/workflows/ci.yml).
   Download **omd-calendar-helper-macos-universal** from that run's **Artifacts**
   section while signed in to GitHub. Artifacts expire after 14 days; if absent
   or expired, ask for a rebuild from the same full source commit.
3. Unzip the artifact. It contains `omd-calendar-helper-macos-universal.tar.gz`
   and `SHA256SUMS`. Keep both together. **Do not** use GitHub's Source code ZIP.
4. In Terminal, type `cd `, drag the unzipped artifact folder from Finder into
   Terminal, then press Return. Run:

   ```sh
   (
   set -e
   shasum -a 256 -c SHA256SUMS
   tar -xzf omd-calendar-helper-macos-universal.tar.gz
   cd omd-calendar-helper
   shasum -a 256 -c SHA256SUMS
   cat build-info.json
   test -x omd-eventkit && echo "Executable permission: OK"
   )
   ```

5. Both checksum checks must report **OK** for every listed file. The metadata's
   **source_commit** must equal the plugin package's **source_commit**. The safe
   version command below, run **only after matching the identity**, returns JSON
   with `ok: true` and `version: 3`; it does not read
   calendars or request Calendar permission. If checks or identity fail, stop
   and download the correct package; do not repair the archive or mix versions.

   Open Terminal in the extracted `omd-calendar-helper` folder, then run:

   ```sh
   ./omd-eventkit version
   ```

Keep both packages' `build-info.json` files. Verify each `workflow_run_url`
against the supplied run and both `plugin_version` values against the plugin's
`omd-home/manifest.json`. For this paired repair, the helper's `source_commit`,
`workflow_source_commit` and `qa_kit_source_commit` must all equal the plugin's
`source_commit`. Separate helper builds can use different tooling revisions.
Use only the specified pair for this retest.

**macOS security:** this test helper is ad hoc signed and **not Apple notarized**.
Checksums and GitHub build metadata are not Apple approval or a security review.
A fresh Mac may block launch. If macOS blocks it, stop and record the exact
message; use only a macOS-provided approval flow if you choose to trust the
verified package. Do not disable Gatekeeper or remove quarantine. Successful CI
launch is not a fresh-machine Gatekeeper acceptance result.

## Included Calendar QA kit

The same helper archive includes `calendar-qa/README.md`, five synthetic `.ics`
files, and `calendar-qa/Start Calendar QA.command`. After checking package identity
and both checksum layers, double-click the command for a menu: verify, guarded
**N05-A**, take the **N05-B** read-only snapshots, prepare **N09**, or serve the
**N08** read-only fixture on loopback.
See the [offline QA guide](calendar-qa-kit.md) for the nine-case result table.
No commands need copying for N05/N09. The ICS files are already generated;
importing them needs no Python. Advanced scripts and the optional local server
use an existing Python 3.7+ runtime and never install anything. Missing runtime or
blocked macOS launch is **BLOCKED / NOT RUN**, not a reason to install Xcode.

First finish initial-denial/grant testing in Obsidian: N05/N09 Calendar discovery
can request access. N05 makes a confirmed test-series write; N09 preparation
makes no event write, then requires one explicit Save in Obsidian and immediate
restoration of the real helper before recovery. Private results stay outside the
published kit. QA tooling records the workflow commit separately from the
helper source; use the paired candidate rather than mixing earlier runs.

同包附带合成日历资料、双击测试菜单及离线说明；完成校验后按 README 操作，
无需复制 N05/N09 的大段命令。所有实际验收结果仍从 **NOT RUN** 开始。

## Install manually into the isolated test vault

1. In Obsidian, open the intended test vault. In **Settings → Community plugins**,
   disable **OMD Home** before replacing a helper. Back up any existing
   `omd-eventkit` separately and preserve `data.json` and all notes.
2. Select the folder icon in **Community plugins**, then open **omd-home** in
   Finder. Copy **omd-eventkit** from the extracted `omd-calendar-helper` folder
   beside `main.js`, `manifest.json` and `styles.css`. Use Finder to preserve its
   executable permission. Copy the file, not its parent directory or the archive.
3. Re-enable OMD Home. In **Settings → OMD Home → Calendar**, confirm
   **Advanced Calendar helper → Helper override** is empty when using this
   default location. For a helper stored elsewhere, enter the executable's full
   path there instead; moving it requires updating the path.
4. Select **Check helper** (or **Refresh calendars** if already checked).
   Calendar discovery may request macOS permission. For the nine-case acceptance,
   complete the first-denial step before allowing access. Read the permission
   disclosure before granting it; use only dedicated test calendars. Full Access
   is the system permission; OMD's selected-calendar switches limit its normal
   operations inside that broader permission.
5. Enable only the dedicated test calendars and choose a writable **Default
   calendar**. Continue the Calendar native-acceptance plan; the binary download
   and version check alone do not prove authorization, conflicts or writes work.

If unavailable, check the exact file location, override, executable permission
and protocol result first. For denied permission, check **System Settings →
Privacy & Security → Calendars**, return to Obsidian and refresh. Preserve any
uncertain write result and inspect both copies before retrying; do not blindly
repeat an uncertain event write.

To restore, disable OMD Home, clear test selections/override or restore backed-up
settings, replace/remove only the manually installed helper, then re-enable.
Delete only uniquely named test events/calendars after inspecting them; leave
personal calendars and notes alone. Never delete the plugin directory to update
one executable.

## Maintainers: generate a matching artifact

Open **Actions → CI → Run workflow**. For this paired repair, select the branch
at the plugin candidate's exact commit. Set **calendar_helper_source** to that
full 40-character **source_commit**. Check the resulting metadata before sharing
both downloads in case the branch advanced. The ordinary build and required
**verify** must pass before the macOS job runs. An empty input leaves ordinary
plugin CI unchanged.

This repair workflow requires the new Calendar date-boundary source and Swift
regression tests. Rebuild historical candidates using their matching historical
workflow and tooling; an older source SHA is not compatible with this test job.

The job checks out that immutable source separately, builds with SwiftPM for
`arm64` and `x86_64`, embeds that source's permission descriptions, combines and
ad hoc signs the executable, and packages it in a tar archive to preserve
executable permissions. It uploads the archive and downloads it again by artifact
ID to verify hashes, architecture, signature, protocol and source identity.
No EventKit calendar-read or write command is executed by packaging CI.
`build-info.json` includes source and workflow commits, run URL, protocol,
architectures, minimum OS, signing status and source/executable hashes. This is
build metadata, not a cryptographic provenance attestation or notarization.

For a general-user release, provide a stable precompiled download matching the
released plugin, complete Developer ID signing/notarization and clean-Mac launch
acceptance, and link it from the setup guide. This is separate from the Obsidian
plugin Release. Marketplace installation still installs only the plugin assets;
users manually install the optional helper. Source builds remain a developer
fallback in the [English](getting-started-mac.en.md#11-optional-apple-calendar)
and [中文](getting-started-mac.md#11-选装apple-calendar) guides.

## 中文速查

这是独立的 **Calendar 测试 helper 包**，适用于 macOS 14+ 的 Apple Silicon 和
Intel；测试电脑无需安装 Swift、Xcode 或 Command Line Tools。基本 Capture、Inbox
审阅和纯 Markdown 日程都不需要它。

下载指定的插件和 **omd-calendar-helper-macos-universal** 两个包。校验插件包的五项文件，
再按上方命令校验 helper 外层压缩包和解压后的内部文件。核对两份 `build-info.json`
的完整 `source_commit`。本轮配对复测还要求 helper 的 `workflow_source_commit`
和 `qa_kit_source_commit` 与该提交一致。保留各自的运行地址和插件的 `tested_commit`。
`version` 应返回 `ok: true`、`version: 3`，不会读取日历。

在隔离测试库先停用 OMD Home，用 Finder 将可执行文件 `omd-eventkit` 复制到插件
目录，与三个插件文件同层，再启用。默认路径安装时清空 **Helper override**；放在其他
位置时填实际文件的完整路径。回 **Calendar** 点击 **Check helper**／**Refresh
calendars**。按[验收手册](calendar-qa-kit.md)在专用 macOS 测试账户先验证首次拒绝，
再授权并仅选中专门的测试日历。

测试 helper 仅做临时签名，**未经过 Apple 公证**；如系统阻止运行，保留错误并停止，
不要关闭系统安全检查。哈希与 CI 成功不能代替另一台电脑上的启动／授权验收。
当前公开 0.2.5 Release 和 Marketplace 都不会附带或自动安装 helper。正式用户应有
单独的预编译下载和引导，无需自行找源码编译；稳定下载、签名公证和全新 Mac 验收仍需
在正式推广 Calendar 安装前完成。

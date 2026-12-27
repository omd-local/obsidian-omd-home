# Calendar helper downloads (optional macOS testing)

**Normal setup for OMD Home 0.2.9:** use [OMD Companion](companion-install.md)
([简体中文](companion-install.zh-CN.md)). One bundled installer provides the precompiled
Calendar component and automatic discovery; **Calendar only** does not install
Capture dependencies. Download the public package from the
[0.2.9 Release](https://github.com/omd-local/obsidian-omd-home/releases/tag/0.2.9);
no GitHub sign-in, separate helper search, Swift build or path entry is needed.
Older 0.2.7 does not support this automatic route.
The rest of this page preserves the matching-helper and manual setup route for
0.2.7, advanced QA and recovery; these are not the normal Companion installation steps.

Apple Calendar sync uses a separate local EventKit executable. Basic Capture,
Inbox review and Markdown-only events do not need it. A precompiled helper needs
**macOS 14 or later**, but no Swift, Xcode or Command Line Tools on the test Mac.
The universal test package contains both **Apple Silicon and Intel** code.

## Choose the matching test package

The legacy/QA download route below is a **CI test artifact**, separate from the
public 0.2.9 Companion. The older plugin **0.2.7** Release and a directory install
contain only the three plugin files. The plugin does not download, install or
update the helper.

For the published **0.2.7** plugin, open the
[0.2.7 Release](https://github.com/omd-local/obsidian-omd-home/releases/tag/0.2.7).
Its **Final source** link identifies the full release commit; its
**matching main workflow run** link leads to the matching helper download.
The helper uses protocol **3** and
contains `arm64` and `x86_64` code. Expect **1** outer and **19** inner checksum
entries; the separate plugin CI package has **5** entries. CI downloads require
GitHub sign-in and expire after 14 days. If a download has expired, request a
rebuild from the same release source; keep a working installation until the
replacement has been verified.

**Use the maintainer-specified matching pair.** For a new runtime candidate,
download both its plugin and helper packages and compare their full
`source_commit` values. For a tools-only rebuild targeting an already accepted
plugin, keep that plugin and download only the matching helper. A helper run can
build its plugin from another workflow revision; equal version numbers alone do
not establish a match.

1. For the published 0.2.7 plugin, follow **Final source** on its Release page
   and copy the full source commit. For a specified CI plugin package, open its
   `build-info.json` and copy
   **source_commit**. A version such as `0.2.5` is insufficient to identify
   an unreleased candidate.
2. For 0.2.7, follow **matching main workflow run** on the Release page.
   For another CI candidate, open the maintainer-specified matching run from
   [the CI workflow](https://github.com/omd-local/obsidian-omd-home/actions/workflows/ci.yml).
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
   **source_commit** must equal the published plugin's release source or the
   specified CI plugin package's **source_commit**. The safe
   version command below, run **only after matching the identity**, returns JSON
   with `ok: true` and `version: 3`; it does not read
   calendars or request Calendar permission. If checks or identity fail, stop
   and download the correct package; do not repair the archive or mix versions.

   Open Terminal in the extracted `omd-calendar-helper` folder, then run:

   ```sh
   ./omd-eventkit version
   ```

Check the helper against the full 40-character release source or both CI packages
against the `source_commit` specified for the candidate. For a PR, the plugin's
`pull_request_head` matches that value.
Its `tested_commit` may identify a separate test merge. The helper's
`workflow_source_commit` and `qa_kit_source_commit` identify the same packaging
revision, which may differ from the helper source. For a CI pair, keep both
packages' `build-info.json` files and verify each `workflow_run_url` against the supplied run.

**macOS security:** this test helper is ad hoc signed and **not Apple notarized**.
Checksums and GitHub build metadata are not Apple approval or a security review.
A fresh Mac may block launch. If macOS blocks it, stop and record the exact
message; use only a macOS-provided approval flow if you choose to trust the
verified package. Do not disable Gatekeeper or remove quarantine. Successful CI
launch is not a fresh-machine Gatekeeper acceptance result.

## Included Calendar QA kit

The same helper archive includes `calendar-qa/README.md`, five synthetic `.ics`
files, and separate `Prepare N09A.command` / `Prepare N09B.command` entry points
inside `calendar-qa`. After checking package identity and both checksum layers,
double-click the matching entry to prepare a fresh private session with its own
wrapper, real-helper restore path and `NEXT-STEPS.txt`. Path copying is an explicit
clipboard action; settings and Calendar events are never changed by preparation.
The shared `Start Calendar QA.command` menu also offers verification, guarded
**N05**, ordered **N05-B** read-only snapshots, fresh **N09A/N09B**, and the **N08** read-only fixture server on loopback.
See the [offline QA guide](calendar-qa-kit.md) for the nine-case result table.
For the current selective integration, use the [minimum retest plan](calendar-retest-zh.md)
instead of repeating previously accepted, unaffected cases.
No commands need copying for N05/N09. The ICS files are already generated;
importing them needs no Python. Advanced scripts and the optional local server
use an existing Python 3.7+ runtime and never install anything. Missing runtime or
blocked macOS launch is **BLOCKED / NOT RUN**, not a reason to install Xcode.

First finish initial-denial/grant testing in Obsidian: N05/N09 Calendar discovery
can request access. N05 makes a confirmed test-series write; N09 preparation
makes no event write, then requires one explicit Save in Obsidian and immediate
restoration of the real helper, a restart check, then explicit Sync recovery.
New sessions disable writes through earlier new-style wrappers; they cannot
revoke wrappers generated by old packages. Restore the real helper and reconcile
the previous result before preparing another session. Private results stay outside the
published kit. QA tooling records the workflow commit separately from the
helper source; replace the plugin only when testing a newly specified matching pair.

同包附带合成日历资料、两个独立 N09A/N09B 双击准备入口、测试菜单及离线说明；
完成校验后按 README 操作，无需复制准备命令。每次生成新会话和恢复路径说明，
复制路径需明确选择。所有实际验收结果仍从 **NOT RUN** 开始。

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
4. Select **Check helper** if shown, then **Refresh calendars** when offered.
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

From the branch containing this workflow change, open **Actions → CI → Run
workflow**. Set **calendar_helper_source** to the plugin candidate's full
40-character **source_commit**, then run. For a new paired candidate, choose that
same source revision as the workflow branch. The ordinary build and required
**verify** must pass before the macOS job runs. An empty input leaves ordinary
plugin CI unchanged.

The job checks out that immutable source separately, runs its pure Swift date and
mutation-guard tests without Calendar access, then builds with SwiftPM for
`arm64` and `x86_64`, embeds that source's permission descriptions, combines and
ad hoc signs the executable, and packages it in a tar archive to preserve
executable permissions. It uploads the archive and downloads it again by artifact
ID to verify hashes, architecture, signature, protocol and source identity.
No EventKit calendar-read or write command is executed by packaging CI.
`build-info.json` includes source and workflow commits, run URL, protocol,
architectures, minimum OS, signing status and source/executable hashes. This is
build metadata, not a cryptographic provenance attestation or notarization.

For general users, the [0.2.9 Companion](companion-install.md) is the stable
precompiled download matching that plugin release. Its external installer handles
installation and automatic discovery; Marketplace still installs only the plugin
assets. The component is ad hoc signed, the installer is unsigned, and neither
is Apple notarized. Developer ID signing/notarization remains a future
distribution improvement; do not describe a successful CI launch as a fresh-Mac
Gatekeeper acceptance. Source builds remain a developer fallback in the
[English](getting-started-mac.en.md#11-optional-apple-calendar) and
[中文](getting-started-mac.md#11-选装apple-calendar) guides.

## 中文速查

**0.2.9 正常安装请使用 [OMD Companion](companion-install.zh-CN.md)**：公开 Release
提供一次配套安装与自动识别，无需独立找 helper、编译或填写路径；Calendar-only 不安装 Capture 依赖。
下方是旧 0.2.7 和高级 QA 的独立 **Calendar 测试 helper 包**，适用于 macOS 14+ 的 Apple Silicon 和
Intel；测试电脑无需安装 Swift、Xcode 或 Command Line Tools。基本 Capture、Inbox
审阅和纯 Markdown 日程都不需要它。

公开 0.2.7 插件先打开上述 Release 页面，通过 **Final source** 核对完整源码提交，
通过 **matching main workflow run** 打开匹配构建。CI 下载需要登录 GitHub，14 天后
到期。下载 **omd-calendar-helper-macos-universal** artifact，
解压 ZIP 后按上方命令校验外层 1 项，再解压 `.tar.gz` 校验内部 19 项。helper
的 `source_commit` 必须与完整发布源码一致；测试 CI 插件时，还要核对两份
`build-info.json` 的 `source_commit` 完全一致，插件包另有 5 项校验。版本号相同不足以证明匹配。
`version` 应返回 `ok: true`、`version: 3`，不会读取日历。

在隔离测试库先停用 OMD Home，用 Finder 将可执行文件 `omd-eventkit` 复制到插件
目录，与三个插件文件同层，再启用。默认路径安装时清空 **Helper override**；放在其他
位置时填实际文件的完整路径。回 **Calendar** 点击 **Check helper**／**Refresh
calendars**，仅授权并选中专门的测试日历。然后继续九组原生验收。

测试 helper 仅做临时签名，**未经过 Apple 公证**；如系统阻止运行，保留错误并停止，
不要关闭系统安全检查。哈希与 CI 成功不能代替另一台电脑上的启动／授权验收。
旧 0.2.7 Release 不含 helper；Marketplace 仍只安装三个插件文件。0.2.9 用户
按 Companion 指南安装独立公开包，插件会自动识别。组件采用 ad hoc 签名、安装器未签名，
两者均未经过 Apple 公证；Developer ID 签名／公证仍为后续分发改进，不能把 CI 成功当作全新 Mac 的 Gatekeeper 验收。

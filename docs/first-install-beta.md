<a id="first-install-and-optional-candidate-testing-home-023--omd-cli-030b6"></a>
<a id="first-install-and-optional-candidate-testing-home-024-candidate--omd-cli-030b6"></a>
<a id="first-install-and-optional-candidate-testing-home-024--omd-cli-030b6"></a>
<a id="first-install-and-optional-candidate-testing-home-025-candidate--omd-cli-030b6"></a>

<a id="first-install-and-optional-candidate-testing-home-025--omd-cli-030b6"></a>

<a id="first-install-and-optional-candidate-testing-home-027-candidate--omd-cli-030b6"></a>

<a id="first-install-and-optional-candidate-testing-home-028-candidate--omd-cli-030b6"></a>

<a id="first-install-and-optional-candidate-testing-home-028--omd-cli-030b6"></a>

# First install and optional candidate testing: Home 0.2.9 / OMD CLI 0.3.0b6

<a id="first-install-beta-home-023--omd-cli-030b6"></a>

<a id="validate-the-025-candidate"></a>

<a id="validate-the-025-release"></a>

<a id="validate-the-026-release"></a>

<a id="validate-the-027-release"></a>

<a id="validate-the-028-release"></a>

## Validate the 0.2.9 release

Install Home **0.2.9** from the [public 0.2.9 Release](https://github.com/omd-local/obsidian-omd-home/releases/tag/0.2.9)
or the Community directory when that version is offered. For an explicitly
identified unreleased test package, use **Optional: test a CI candidate** below
and verify its build identity first. Use a separate test vault for first-install
checks, and preserve existing `data.json` when updating.

This release restores production builds from GitHub source archives and refreshes
the public installation guides. It retains 0.2.8's optional Companion installation
and automatic Calendar component discovery, plus the existing Calendar write
checks and protection of uncertain results until reconciled. The 0.2.9 tag
identifies its exact source; current `main` CI packages may contain later work.

**Already installed from the directory?** Open **Settings → Community plugins → Check for updates**,
then select **Update** beside OMD Home when offered. Confirm the installed version
is **0.2.9**. If that version is not offered, use the manual Release instructions
below, preserving `data.json`. The plugin does not update OMD, models or helpers.

<a id="testing-the-024-candidate"></a>
<a id="validate-the-024-release"></a>

## First-install regression checks

These steps cover the status indicator fix and existing first-install behavior.

After enabling the tested build, check:

1. Open **Settings → OMD Home**. On Obsidian 1.13 or later, search for an OMD
   setting such as **Whisper** or **Calendar** and open its matching section.
   On older supported Obsidian versions, open the plugin's settings normally.
2. Change a setting that refreshes the page, and confirm its controls update and
   saved values remain after reopening settings. Check Capture, AI, Calendar,
   and Home controls in both light and dark themes and a narrow window.
3. Connect the engine in a clean test vault and keep the optional Calendar helper
   uninstalled. Confirm that **OMD ready**, **Verify answer model**, and
   **Calendar component not installed** each leave a gap beside the label and description.
4. Open a captured note's generated Source callout. Its capture time should
   remain readable; the note's Markdown and original timestamp must stay intact.
5. For optional transcription, independently install the selected Whisper model
   using the Mac guide before capturing audio. A missing model must give manual
   setup guidance rather than start a model download.

For a CI package, report the full `source_commit` from `build-info.json` with any
issue; for a directory installation, report the installed plugin version. Keep
raw screenshots and detailed acceptance records in private storage.

## Stable release alternative

Start with a separate vault if you want to try Home safely. Install the public
Home **0.2.9** using the directory or manual Release route below,
and the same OMD **0.3.0b6 beta** backend for Capture and
optional DeepSeek. Installing the plugin does not install OMD, tools or models.

## Download and install

1. In your target vault, open **Settings → Community plugins**. In Obsidian 1.15.1, read the notice and select **Exit Restricted mode** if shown; older versions may show **Turn on community plugins**. Select **Browse**, search for `OMD Home`, and confirm the repository is `omd-local/obsidian-omd-home`. If no matching result appears, use the manual Release route below; do not install a similarly named plugin.
2. Select **Install**, wait for completion, then select **Enable**. Close Settings and run **OMD Home: Open home** from the command palette. The first-use guide opens once; **OMD Home: Open setup guide** returns to the current guide. No GitHub account, Git or Node.js installation is required.
3. Follow [Companion setup](companion-install.md): choose **Capture + Calendar** for Capture, or **Calendar only** if that is all you need. Reuse compatible existing installations. For Capture, return to **Capture and processing → Check again** and follow guide sections 5–6. For Calendar, return to **Calendar → Connect Apple Calendar**. Models remain separate and optional.

Use the [English Mac guide](https://github.com/omd-local/obsidian-omd-home/blob/main/docs/getting-started-mac.en.md#install-plugin)
or [中文安装指南](https://github.com/omd-local/obsidian-omd-home/blob/main/docs/getting-started-mac.md#install-plugin)
for the complete walkthrough. If you need a manual installation, download `main.js`,
`manifest.json` and `styles.css` from the public
[Home 0.2.9 Release](https://github.com/omd-local/obsidian-omd-home/releases/tag/0.2.9),
then follow the guide's **3B** steps. Do not use **Source code (zip)** as an installable plugin.

If a Homebrew installation reports **Xcode alone is not sufficient on Tahoe**,
follow the guide's Command Line Tools repair steps. Downloaded bottles and
`install requested` do not establish a complete installation. The plugin copies
commands for Terminal and never installs tools or accepts licenses for you.

## Optional: test a CI candidate

The Home 0.2.10 candidate pairs with Engine 0.3.0b7 for repeated captures.
Use the **0.2.10 test package** in an isolated vault. Keep the public 0.2.9 Release
and Engine 0.3.0b6 available for rollback. The older Engine counts each note
separately and can miss a second capture from the same page.

Save two different excerpts from one test page as separate OMD captures.
Give each a distinctive word and ask about both. With both source records
intact, look for **2 notes · 1 source**. Open each link to check the exact note.
Move one note and try its old link. Home should ask you to search again
even if another folder contains a note with the same file name.

The public **0.2.9 Release** includes optional Companion setup. Use CI only for a
new, explicitly identified test build and pair its plugin and Companion packages
from the same specified source. A CI candidate is not a published directory update.

Use this route only for an explicitly identified unreleased main commit or open PR.
It is separate from the public Release above. Use a separate test vault.

The public **0.2.9 Release** is the stable installation route. A CI package is
separate, even when its version number matches a published release. Native
Calendar results remain scoped to their recorded source and helper identities,
rather than the version number alone. Do not repeat already accepted, unaffected cases.

1. Sign in to GitHub and open the [main CI runs](https://github.com/omd-local/obsidian-omd-home/actions/workflows/ci.yml?query=branch%3Amain).
   Choose a successful **push** or **workflow_dispatch** run for the commit you intend to test, then
   download **Artifacts → omd-home-main-candidate**. For an open PR, use its
   matching successful run's **omd-home-pr-candidate** instead.
2. Unpack the download and run `shasum -a 256 -c SHA256SUMS` from the extracted
   package directory. Every entry must report **OK**. Keep `build-info.json`,
   `SHA256SUMS` and `TESTING.md` outside the plugin folder. For main runs,
   `source_commit` and `tested_commit` equal the run commit. For a PR,
   `source_commit` matches `pull_request_head`; `tested_commit` identifies the
   tested merge and can differ. Artifacts expire after **14 days**.
3. Install only the three files inside `omd-home`, following the same Mac guide's section 3B. Preserve `data.json` when updating. A CI package does not install an engine or models.

## Verify a signed main candidate

For a candidate prepared for distribution, use a successful **workflow_dispatch**
run on `main` with both **verify** and **Attest requested main candidate** complete.
Download **omd-home-main-candidate** and **omd-home-main-provenance** from that
same run. Keep the provenance folder outside the vault's plugin folder.

With the [GitHub CLI](https://cli.github.com/) installed, run the following in the
extracted candidate directory. It requires `build-info.json` to contain the same
full `source_commit` and `tested_commit` as the selected run, then verifies the
signature against that exact commit and the CI workflow before checking all five files:

```sh
omd_candidate_commit="$(plutil -extract source_commit raw -o - build-info.json)" &&
printf '%s\n' "$omd_candidate_commit" | grep -Eq '^[0-9a-f]{40}$' &&
test "$omd_candidate_commit" = "$(plutil -extract tested_commit raw -o - build-info.json)" &&
gh attestation verify SHA256SUMS \
  --repo omd-local/obsidian-omd-home \
  --signer-workflow omd-local/obsidian-omd-home/.github/workflows/ci.yml \
  --source-ref refs/heads/main \
  --source-digest "$omd_candidate_commit" &&
shasum -a 256 -c SHA256SUMS
```

Every verification must succeed. The signature covers `SHA256SUMS`, which records
the three plugin files, `build-info.json` and `TESTING.md`. The separate
`PROVENANCE.sigstore.json` preserves the signed bundle; to verify that local copy,
add `--bundle /path/to/PROVENANCE.sigstore.json` to the `gh` command. Regular push
and PR runs still provide checksums and build identity, without this signed bundle.
These candidate artifacts expire after 14 days and do not publish a Release.

## OMD connection and installation recovery

Open **Needs attention → Download OMD engine**. The window checks your existing
engine first. If it connects, select **Capture URL or file**; no Homebrew or
developer-tool setup is needed for that working engine.

If OMD is missing, the current Homebrew source-install route checks the tools it
needs. Follow the numbered repair steps, then **Check tools again**. The full
Xcode app and `sudo xcodebuild -license accept` are not default setup requirements;
Apple's CLT installer has its own separate agreement. A broken developer-tools
selection gets a targeted recovery action when working CLT is available.

An unknown result or timeout prioritizes **Check tools again** and keeps a
clearly labelled, unverified manual-installation alternative. It must not claim
that installation passed. **Technical details → Copy diagnostics** includes the
relevant command, exit status or timeout, and a redacted failure reason.

Run the copied install command in Terminal, wait for completion, then return to
**OMD connection → Check OMD connection**. Only a successful connection enables
**Capture URL or file**. In Home's **System**, **OMD engine** reports connection
status separately from **Task** activity; an idle task does not mean OMD is ready.

## Optional features

- Local AI: follow **Copy install command → Terminal → Check setup**. For
  embedding retrieval, also use **Test semantic search**. OMD Home does not
  download models or silently change the selected model/provider.
- DeepSeek: use the same b6 backend, then follow [English section 9A](https://github.com/omd-local/obsidian-omd-home/blob/main/docs/getting-started-mac.en.md#deepseek-candidate)
  or [中文第 9A 节](https://github.com/omd-local/obsidian-omd-home/blob/main/docs/getting-started-mac.md#deepseek-candidate). Configure
  **Developer key → Save & check**, enable **Allow DeepSeek API answers**,
  choose an available model and run **Check setup**. Inspect and approve each
  request preview. Missing, unverified or expired disclosures still block requests.
- Apple Calendar: follow [Companion setup](companion-install.md) for the matching
  public precompiled component, then connect and select calendars. The component
  is ad hoc signed, the installer is unsigned and neither is Apple notarized.
  Plugin installation and updates do not install or update it. Basic Capture and
  Markdown events do not need it.
- Advanced Calendar QA: use the [matching precompiled helper guide](calendar-helper-download.md)
  and compare the helper and plugin `source_commit` values. QA packages are
  separate from the user-facing Companion; use only the specified matching build.
- Transcription and OCR: use the relevant optional sections of the Mac guide.
  The core wheel does not install these tools, helpers or models.

iPhone capture, SSH/URI pairing and experimental answer-verification prototypes
are outside Home 0.2.9. Use the [synthetic testing guide](https://github.com/omd-local/obsidian-omd-home/blob/main/docs/testing.md) for
repeatable checks and the [release checklist](https://github.com/omd-local/obsidian-omd-home/blob/main/docs/release-checklist.md) for release gates.
Keep detailed manual results and raw screenshots in private storage.

<a id="engine-release-provenance"></a>

## Engine release provenance

Install the public [OMD 0.3.0b6 beta Release](https://github.com/omd-local/markdown-everything/releases/tag/v0.3.0b6)
through Homebrew or the [Release wheel route](https://github.com/omd-local/obsidian-omd-home/blob/main/docs/getting-started-mac.en.md#python-wheel).
Retain the Release's `build-info.json` and compare capabilities `build_revision`
using the exact executable Home resolves. A version string alone cannot identify
a development build.

| Record | Value |
| --- | --- |
| `source_revision` / expected `build_revision` | `36a489057aff4c99dcc919178014aaa7879f29f3` |
| Wheel SHA-256 | `58f75b599142f5ed3f7151fed33e241727ccd9dd3f37d45d2d938742a8073a14` |
| Source distribution SHA-256 | `6d2f8bda363ca7504ae7609b5b9c35bb6010b67f72411f4054a67fdee331e83e` |

A successful CI run establishes the automated checks for that commit. It does
not publish a Release or establish Obsidian Community directory approval.

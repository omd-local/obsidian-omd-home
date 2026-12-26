# Install OMD Companion on a Mac

[OMD Home](../README.md) · **English** · [简体中文](companion-install.zh-CN.md)

OMD Companion provides the local Calendar component and an optional Capture setup
in one download. Install it once for this Mac user; compatible OMD Home vaults can
share it. You do not need to find a separate helper, compile Swift or enter a path.

**Availability:** this setup is prepared for **OMD Home 0.2.8**, currently a release
candidate until its GitHub Release is published. The published
**OMD Home 0.2.7** does not support this automatic setup. Use the plugin candidate
and Companion package from the same specified CI run until a release includes
both. A version number alone does not identify a candidate.

## 1. Check before installing

Open **Settings → OMD Home → Calendar**. If the component is already available,
skip the download and choose **Connect Apple Calendar**. If you only want Capture
and OMD already reports ready, skip installation and capture your first source.

Markdown-only calendar events and Inbox review work without Companion. Apple
Calendar needs **macOS 14 or later**; this package supports Apple Silicon and Intel.

## 2. Download and open one package

1. Open the [official Releases page](https://github.com/omd-local/obsidian-omd-home/releases).
   Choose **OMD-Companion-macOS.zip** only when it appears under the intended
   release's **Assets**. Do not download **Source code** or a Calendar QA package.
2. **Testing an unreleased candidate?** Open the maintainer-specified run under
   [CI](https://github.com/omd-local/obsidian-omd-home/actions/workflows/ci.yml),
   sign in to GitHub, and download its Companion artifact and matching plugin
   candidate. Artifacts expire; if missing, request a rebuild rather than use an
   unrelated older helper. Unzip the artifact, then **OMD-Companion-macOS.zip**.
3. In Finder, unzip the package if needed, then double-click
   **Install OMD Companion.command**. Keep its bundled files together. Choose:

   | Choice | What it does |
   |---|---|
   | **Calendar only** — default | Installs the bundled Calendar component offline. No Python, Homebrew, Swift, Capture tools or models are installed. |
   | **Capture + Calendar** | Installs the same Calendar component, reuses a compatible OMD engine if found, or offers installation through an existing Homebrew setup. |

The installer checks the bundled files and compatibility before installing.
A compatible existing component is left in place. If it reports a problem, stop
and follow its message; do not move or repair individual bundled files.

**Current candidate security:** the native component is ad hoc signed and is
**not Apple notarized**. macOS may block its first launch or the command file.
If you choose to trust the verified download, use the approval flow offered by
macOS; otherwise stop. Checksums are not Apple approval. Do not disable Gatekeeper
or remove quarantine to make this test pass.

**Capture prerequisites:** a new Capture installation can still require internet,
Homebrew's Python and conversion dependencies, and current Command Line Tools.
If Homebrew is absent, follow its [official installation guide](https://brew.sh/),
then rerun the installer with **Capture + Calendar**. The installer does not
silently install Homebrew. This is not yet a standalone Capture engine bundle.
Calendar-only users can finish without those dependencies.

## 3. Return to Obsidian

1. Open **Settings → OMD Home → Calendar**. If it still shows the component as
   missing, choose **Check setup** to rescan; if **Connect Apple Calendar** is
   already shown, continue directly. The component check does not read calendars
   or request Calendar permission. Leave **Helper override** blank for automatic setup.
2. Once ready, choose **Connect Apple Calendar**. macOS may ask for **Full Access** to read
   events. OMD lists names and sources so you can select calendars for normal
   display and sync; that selection is an OMD rule, not a system permission limit.
3. Select the calendars to use and a writable **Default calendar** if you want to
   save linked events. Confirm the selected events appear in OMD's Calendar.
   Installing Companion does not select calendars, run Sync or create events.

For Capture, return to **Capture and processing**, choose **Detect OMD** or
**Check again**, then capture when OMD reports ready. Model installation remains
optional and separate; Companion does not download AI or transcription weights.

## If setup does not finish

- **Component missing or incompatible:** finish or rerun the verified Companion
  installer. If it is still shown as missing, choose **Check setup**; once ready,
  choose **Connect Apple Calendar**. Do not reinstall the Obsidian plugin to repair
  an external component. Existing advanced overrides take priority; keep an
  intentional test override until that test's recovery instructions say to clear it.
- **Calendar access denied:** allow the corresponding entry under **System Settings
  → Privacy & Security → Calendars**, return to OMD, then connect or refresh again.
  Terminal permission alone does not prove that Obsidian can access Calendar.
- **A save result is unknown:** preserve the note and follow its recovery message.
  Do not repeat Save, reset a QA wrapper or reinstall components to clear that state.
- **Updating or removing Companion:** stop Calendar work and quit Obsidian first.
  Use the installer for an update. To remove the user-level component, remove only
  `~/Library/Application Support/OMD Home/Companion/`; keep vaults and plugin settings.
  Advanced or older plugin-local helpers are separate installations.

## Local files and network use

The external installer writes the component and its manifest outside your vault,
under `~/Library/Application Support/OMD Home/Companion/`. The plugin reads that
manifest and executable to check compatibility. It never installs or updates the
component. Downloads use GitHub; **Calendar only** requires no network after the
package has been downloaded. **Capture + Calendar** may contact Homebrew, GitHub
and package registries when the user chooses to install Capture. Neither setup
option reads your notes or calendar events. macOS manages any account syncing
after Calendar is connected.

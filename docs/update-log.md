# Product changes

<a id="unreleased"></a>

<a id="029--release-preparation"></a>

## 0.2.9

- Restore reproducible production builds from GitHub source archives, which do not
  include Git metadata. Preserve the exact source identity used by setup links.
- Refresh the English and Chinese installation guides and pin plugin and optional
  Companion downloads to this release.

Get the [0.2.9 Release](https://github.com/omd-local/obsidian-omd-home/releases/tag/0.2.9),
or update through the Community directory when that version is offered. Optional
Companion setup and the existing Calendar recovery protections continue from 0.2.8.
See the [Companion guide](companion-install.md) ([简体中文](companion-install.zh-CN.md)).

<a id="028--release-preparation"></a>

## 0.2.8

- Offer one universal macOS Companion download with a double-click installer.
  Calendar-only installation uses the bundled precompiled component offline,
  without Python, Homebrew, Swift, Capture dependencies or model downloads.
- Reuse compatible existing components. Optional Capture setup reuses OMD or
  uses an existing Homebrew installation only when the user chooses it.
- Discover the shared user-level Calendar component automatically across vaults;
  keep explicit advanced overrides and the existing Calendar recovery protections.
- Separate component checks from connecting Apple Calendar and its macOS access
  request. Publish user packages separately from the synthetic Calendar QA tools.

Get the [0.2.8 Release](https://github.com/omd-local/obsidian-omd-home/releases/tag/0.2.8),
or update through the Community directory when that version is offered. Follow the
[Companion guide](companion-install.md) ([简体中文](companion-install.zh-CN.md))
for its separate optional download. The component is ad hoc signed, the installer
is unsigned and neither is Apple notarized. Fresh Capture installations retain
their Homebrew prerequisites. The plugin does not install or update dependencies.
Companion setup is not included in the older 0.2.7 release.

<a id="027--release-preparation"></a>

## 0.2.7

- Recheck Apple Calendar write access and the external event version before
  updating, deleting, or writing a note version back to Calendar.
- Keep unknown-write recovery Calendar-only, including protection against stale
  Detach actions, while ordinary read-only conflicts can still be detached.
- Report unsuccessful linked saves and metadata-only checks accurately without
  repeating a Calendar write while waiting for a new note to be indexed.
- Give Calendar QA subscriptions unique local addresses and distinguish tool-host
  permission denial before a write from an uncertain result after the write boundary.

Get the [0.2.7 Release](https://github.com/omd-local/obsidian-omd-home/releases/tag/0.2.7),
or update through the Community directory when that version is offered.
Apple Calendar remains optional and requires a separately installed matching
helper; the plugin does not install or update it.

## 0.2.6

- Keep the status indicators clear of their text in Capture and processing,
  AI answers, and Calendar.

This UI hotfix is based on the 0.2.5 release. Get it from the
[0.2.6 Release](https://github.com/omd-local/obsidian-omd-home/releases/tag/0.2.6)
or the Community directory when offered.

<a id="025-candidate"></a>

## 0.2.5

- Run the existing full npm dependency audit and verification checks daily, including development and build dependencies.
- Add CodeQL scans for JavaScript/TypeScript, the bundled Python bridge and GitHub Actions, plus weekly Dependabot update PRs for npm packages and Actions.
- Explain local tool discovery, inherited environment and user permissions, and user-operated clipboard writes in both README languages.

This release changes repository security automation and disclosures; plugin
runtime behavior is unchanged from 0.2.4. Install the public
[0.2.5 Release](https://github.com/omd-local/obsidian-omd-home/releases/tag/0.2.5),
or use the Community directory when that version is offered. This log is not a
security certification or test-result record.

<a id="024-candidate"></a>

## 0.2.4

- Make OMD settings discoverable through Obsidian's settings search on 1.13 and later, while retaining the supported older settings interface.
- Use native UI helpers and plugin-scoped style classes in place of raw element creation, relational selectors and forced CSS overrides.
- Keep the existing PolyForm Shield terms and describe the license through npm's custom-license metadata format.
- Keep optional Whisper model setup outside Obsidian: Capture and transcript repair use locally installed models, with guidance when the cache is missing or incomplete.
- Keep the first-capture path visible on GitHub and group optional workflows and technical reference into collapsible sections.
- Add independent Terminal model installation and offline verification steps to both Mac guides.
- Make the now-public Community directory the primary installation route, with manual downloads and BRAT as optional alternatives, and document directory updates.

These changes are not included in the immutable 0.2.3 Release. Install through the
[Community directory listing](https://community.obsidian.md/plugins/omd-home),
which distributes the version approved for installation. See the
[release checklist](release-checklist.md) for publication and validation gates;
this product log is not a test-result record.

<a id="023-candidate"></a>

## 0.2.3

- Start with Capture and open the current setup guide without replacing an edited welcome note.
- Use the separately installed OMD 0.3.0b6 engine for Capture and optional DeepSeek answers.
- Keep Capture drafts when validation fails; show clear cancellation, retry and recovery actions.
- Copy the complete local-model installation command from the formatting recovery dialog.
- Improve file and Cookie-path drag and drop, narrow layouts, keyboard use and Home reload.
- Align English and Chinese setup links and disclose transcript audio caching.
- Keep both Cookie setup guides on main so help links survive historical commit cleanup.
- Offer manually requested main candidates with matching checksums, build identity and signed provenance.
- Check a working OMD engine before Homebrew or developer-tool setup; keep CLT requirements specific to the source-install route.
- Replace generic Xcode-license repairs with targeted tool-selection recovery; clarify retry and manual installation when checks are uncertain.
- Retain redacted failure diagnostics and separate engine readiness from task activity in Home.

This GitHub Release does not imply approval in the Obsidian Community directory. See the [release checklist](release-checklist.md), [installation guide](getting-started-mac.en.md), and [testing guide](testing.md).

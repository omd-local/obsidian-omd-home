# Product changes

## Unreleased

- Keep optional Whisper model setup outside Obsidian: Capture and transcript repair use locally installed models, with guidance when the cache is missing or incomplete.
- Keep the first-capture path visible on GitHub and group optional workflows and technical reference into collapsible sections.
- Add independent Terminal model installation and offline verification steps to both Mac guides.

These source changes are not included in the immutable public 0.2.3 Release. A new version and final-build validation are required before distributing the updated plugin.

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

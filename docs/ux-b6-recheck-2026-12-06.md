# b6 engine and native UX recheck — 2026-12-06

> Publication note: this is a historical local execution log. Personal home paths are redacted in this public copy. Sibling `verification/` and `outputs/` paths identify local evidence, not GitHub downloads. See the [portable verification summary](ux-verification-summary-2026-12-06.md) for public results and the current CI test-package procedure.

## Plan before implementation

The earlier native acceptance used the machine's existing `0.3.0b4` engine. It proved the first-capture UI but did not meet the agreed b6 test environment. This follow-up must use an explicitly verified b6 executable and resolve both remaining UI observations.

1. Record the current local changes and preserve the previous reports and candidate. Select and install an exact b6 build in an isolated runtime; verify version, revision, capabilities and diagnostics before launching Obsidian. Do not silently fall back to the system b4 executable.
2. Add regression protection, then fix Home lifecycle handling so disable/enable and a full process restart leave no unsupported Home placeholder or duplicate tabs. Preserve unrelated Markdown leaves, settings, captured notes and the one-time welcome behavior.
3. Add regression protection, then make model recovery commands readable and selectable in narrow Review panes. Provide an exact-command copy button and one local accessible result. Preserve the complete command, settings return route and generic error messages; never execute an installation command.
4. Run typecheck, lint, the full test suite and production build. Review the two changes independently, including an architecture/tradeoff lane.
5. Launch a separate Obsidian profile with a newly created test vault and the rebuilt plugin. Pin the verified b6 path in that vault only. Verify actual b6 connection and first capture, welcome and note persistence, local time rendering, Home disable/enable and process restart, long command visibility/copy, light/dark themes, narrow viewport and keyboard behavior. Prefer a separate empty-model Ollama process to a capability bypass; disclose any fixtures precisely.
6. Close only the dedicated test processes, preserve the user's original Obsidian instance and existing vaults, collect independent screenshot/evidence review, and deliver a distinct candidate with checksums and truthful source/build identity.

No new project dependencies, automatic model downloads, cloud credentials, GitHub pushes, merges or publication are part of this follow-up. Production engine installation outside the isolated test runtime is not required for this scoped native acceptance.

## Acceptance criteria

- The actual executable and plugin connection report `0.3.0b6` with matching recorded provenance; no b4 result is counted as b6 acceptance.
- No unsupported `omd-home-view` leaf or duplicate Home remains after reload/restart; unrelated test notes stay intact.
- The entire model-install command and return instructions are reachable in the narrow native pane; copying yields the exact command and does not execute it.
- First capture completes with b6, and its Markdown and Inbox entry are inspectable.
- Every result distinguishes real execution from simulated errors, and full automated checks and independent reviews pass before completion is claimed.

## Execution results

Evidence for this follow-up belongs to sibling `verification/ux-b6-20261206/`; the earlier `verification/ux-20261206/` report remains historical evidence.

### Verified engine selection

- The latest released b6 is already installed at `<user-home>/.local/share/omd/b6/bin/omd`; no reinstallation is needed. Actual `--version`: `0.3.0b6`; revision `36a489057aff4c99dcc919178014aaa7879f29f3`; protocol 1 and hardened local Ollama transport 1.
- All 71 installed package files match the released wheel byte for byte. Wheel SHA-256: `58f75b599142f5ed3f7151fed33e241727ccd9dd3f37d45d2d938742a8073a14`. The newer local engine source only changes the Homebrew formula and its test, not runtime code.
- The previous QA vault had explicitly selected `/opt/homebrew/bin/omd` (b4). The new vault explicitly selects the verified b6 executable; no system PATH or existing vault configuration is changed.
- `doctor` exit 0 covers the tested web/documents workflow; optional transcription tooling is missing and browser UI is deferred. This does not claim those optional features were accepted.

### Native baseline before the two fixes

- A new isolated profile and vault reproduce the old `omd-home-view` ghost beside a working Home. The two unrelated Markdown leaves and edited welcome remain available for the upgrade/reload checks.
- A dedicated Ollama process uses a new empty model directory and `OLLAMA_NO_CLOUD=1` on a separate loopback port. Its actual `/api/tags` is empty and `/api/status` reports cloud disabled. No capabilities or model catalogs are mocked, and no models are downloaded.
- With actual b6, clicking Generate suggestions reaches the real missing-model error. The old UI has no copy button and clips the long command; this is captured before installing the fixes.
- Baseline and engine evidence: `baseline-summary.json`, `model-recovery-before.json`, `home-reload-before.json`, `ollama-runtime.json` and `engine-runtime/b6-runtime.json`.

### Home reload/restart repair — PASS

- `src/main.ts` restores unsupported Home leaves on layout-ready and explicit Open Home, preferring an existing healthy Home. It removes only identified legacy placeholders; legitimate multiple live Home leaves and unrelated Markdown leaves are preserved.
- Deferred loading, concurrent opens, retry, unload and a leaf changing type are guarded. No layout deletion is added during plugin unload.
- `tests/home-reload.test.ts` adds 15 focused regressions. The independent reviewer passed 52 related tests plus eight additional lifecycle/race probes, with no findings (`review-home.json`).
- Native upgrade removed the reproduced ghost, retained the original working Home and unrelated leaf identities, and passed two disable/enable cycles and a full process restart. Settings, captured notes and the edited closed welcome remained intact.

### Narrow Review recovery repair — PASS

- `src/enrichment/review-view.ts` displays a recognized recovery command in a wrapping, selectable code block with **Copy install command** and a single accessible local result. Copying preserves exact bytes and never executes the command; generic errors remain intact.
- `src/styles.css` allows the content to use the existing outer scroll area without compressing the command or nesting a fixed-height card. Detached UI ignores late clipboard completions, and failed copies retain manual-copy recovery.
- `tests/enrichment-recovery-ui.test.ts` adds seven regressions. The independent reviewer passed 16 related tests plus eight parser-boundary probes, with no findings (`review-command.json`).
- Actual b6 plus the real empty-model Ollama produced the recovery state. At 300px the whole command wraps without inner clipping; actual wheel scrolling reaches the return instructions. Shift-Tab and Enter activate exact copying, and light/dark themes pass.

### Automated and independent checks — PASS

- `npm run check`: typecheck, lint and production build pass; **1105 passed, 0 failed, 1 skipped** (1106 total). The skip is an existing separate Python bridge environment test; the real b6 web capture was exercised independently. Full output: `full-check.log`.
- The architecture lane returned **CLEAR**, no blocking or watch findings, after 22 focused tests and public SDK inspection (`architecture-review.json`).
- An independent native reviewer inspected 14 screenshots, JSON evidence, note contents and the three installed assets: **16 scenario groups PASS**, no blocking or nonblocking findings. The structured visual verdict is **95/100**, above the 90 threshold (`native-independent-review.json`, `visual-after.json`).
- The tested fixed candidate's actual Obsidian UI was **1.15.1**. **1.12.7** was the old-bundle baseline and Electron shell version; it is not an additional fixed-candidate acceptance run.

### Real b6 workflow and cleanup — PASS

- Actual UI Capture of `https://example.com/`, with AI options off, created `Sources/Web/example.com.md` and its Inbox entry. Review opens the captured note and optional panel without automatically generating content.
- Reading view shows a local readable time while preserving the original six-digit UTC timestamp and source URL. The current guide opens from both command and Settings button without a duplicate body H1 or changes to the edited welcome note.
- The engine installation modal fits the actual narrow window, with no stray command-row border. This Mac's outdated Command Line Tools state is reported correctly; checking the already installed b6 succeeds. No developer tools or engine reinstall was performed.
- The full process restart retained the exact welcome, unrelated note and capture bytes and the verified b6 path/revision. The dedicated Obsidian and empty-model Ollama processes were closed; the original user instance remains running and existing vaults were not modified (`cleanup.json`).
- This run did not download a model, generate AI text, validate cloud/DeepSeek accounts, dispatch OS-wide URI links, navigate external downloads, or test another physical laptop, Intel Mac or minimum supported versions. Those scenarios are outside this targeted acceptance, rather than failures of the two repaired issues.

### Candidate and changed files

- New candidate: `../outputs/omd-home-0.2.3-ux-b6-20261206-local.zip`. It contains only the three tested plugin assets, testing instructions, build identity, source manifest and checksums. Engine installation is separate.
- ZIP SHA-256: `d3a6c6cde96b4c99a2d98964a15b0e37ed98f0f5e1934ad75792d3f8527c8fe6`. Source fingerprint (149 inputs): `e9492b064ecba29352b99321dbcf5af3f5ac6cfc314445fdfb80ed5a606e0659`.
- The three plugin assets are byte-identical to the native-tested assets; only package instructions/verification metadata were refreshed afterward. `source_commit` and `tested_commit` remain null because this is an uncommitted local candidate based on `ddf5a19790f40e9a81545cb2f283c32a9a2bf206`.
- Follow-up code: `src/main.ts`, `src/enrichment/review-view.ts`, `src/styles.css`. New regressions: `tests/home-reload.test.ts`, `tests/enrichment-recovery-ui.test.ts`. Documentation: this log and a supersession note in `docs/ux-remediation-2026-12-06.md`. Earlier UX work remains recorded separately in that historical log.
- Final package review identified two new test files absent from the reused source manifest. Both were added (149 inputs total), with source fingerprint and checksums regenerated; the three native-tested plugin assets remain byte-identical.
- Independent package-integrity review: **PASS**, no remaining findings. All seven ZIP entries, six checksums, 149 source inputs, native-tested asset identities and final metadata/log consistency pass; report: sibling `verification/ux-b6-20261206/package-review.json`. No commit, push, merge or publication was performed in this follow-up.

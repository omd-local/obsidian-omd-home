# First-use UX remediation — 2026-12-06

> Publication note: this is a historical local execution log. Personal home paths are redacted in this public copy. Sibling `verification/` and `outputs/` paths identify local evidence, not GitHub downloads. See the [portable verification summary](ux-verification-summary-2026-12-06.md) for public results and the current CI test-package procedure.

> Follow-up: the b4 native results and two observations below are historical. Both observations have now been repaired and independently checked using actual b6, including two plugin reloads and a full process restart. See [b6 engine and native UX recheck](ux-b6-recheck-2026-12-06.md) for the current results and candidate. The original evidence is preserved rather than relabeled as b6 acceptance.

## Scope and plan

Apply the six agreed tasks locally, preserving existing vault content and settings. No new dependencies, engine installation, automatic model downloads, publishing, or changes to a user's existing vault. Each task receives an independent review after implementation; findings must be resolved before it is marked passed.

1. **Candidate alignment:** record the starting source/version and asset provenance; produce a new reproducible candidate after the changes. Distinguish existing welcome notes from newly generated templates. Another laptop's installed files cannot be verified from this workspace.
2. **Model recovery:** replace incomplete model instructions with feature-specific guidance and safe, complete commands; retain local-only boundaries and drafts; make fresh-vault Capture independent of AI without resetting existing preferences.
3. **Welcome guide:** show one title and concise first-capture steps; offer an explicit way to read the current guide without overwriting an edited welcome note or reopening it automatically.
4. **Time presentation:** use localized human-readable times on user-facing surfaces, preserve UTC metadata/sorting, and test invalid dates and timezone boundaries.
5. **Installation modal:** compact successful prerequisites; group command and copy controls; remove accidental borders; provide one accessible copy status and clear checks/recovery actions.
6. **Consistency and validation:** review shared status/action patterns, run typecheck/lint/tests/build, inspect native Obsidian where available, and document unverified device/account scenarios honestly.

## Regression protection

- Preserve the user's already-passed checks: edited welcome content survives restart; the welcome does not automatically reopen; Home settings and captured notes persist.
- Test empty Ollama catalogs, missing selected models, text versus embedding requirements, command quoting, and fresh versus existing settings.
- Test copying/failure, pending and failed prerequisite checks, OMD readiness and transition into Capture.
- Test local dates across midnight, invalid values and at least two timezones; keep stored ISO timestamps unchanged.
- Verify light/dark themes, narrow layouts and keyboard focus in an isolated test surface when possible. DOM fixtures are not native Obsidian acceptance.

## Execution log

### 1. Candidate alignment

- Starting worktree: clean; branch `fix/marketplace-ui-readiness-20261203`, commit `ddf5a19`.
- Local plugin version: `0.2.3`. The current welcome template has no duplicated H1; the installation CSS already includes a scoped setting-row border reset.
- The supplied welcome screenshot contains an older template. The screenshot alone does not prove which JavaScript/CSS is installed on the other laptop, or whether a theme overrides the reset.
- Independent source review: **PASS**, agent `verify_1_alignment`. Independently ran 10 onboarding tests. Final package integrity will be checked again after packaging.

### 2. Model recovery — PASS (code and automated checks)

- Production text and embedding gates now give feature-specific recovery with a safe complete command, or an actionable settings route when no trusted command can be offered. No automatic installation or AI execution was added.
- Fresh settings disable Capture link/tag suggestions and semantic retrieval; explicit existing settings remain unchanged.
- Independent reviewer `verify_2_models` found one remaining empty-catalog fallback with a bare pull command. It was fixed and regression-tested before the reviewer returned **PASS** (104 passed, 1 existing integration skip).
- The full check also caught an incomplete typed test fixture; it was corrected without weakening assertions.

### 3. Welcome guide — PASS (code and automated checks)

- The note template retains a single title via Obsidian's inline filename. Installation instructions now use **Check OMD connection**.
- **OMD Home: Open setup guide** and the **Open setup guide** settings button show the current template in a read-only modal. They do not overwrite existing welcome notes or change the one-time welcome marker.
- Independent reviewer `verify_3_welcome`: **PASS**, 12/12 tests plus typecheck and source lint. An old edited note may still contain its old heading; opening the current guide is the safe upgrade route.

### 4. Time presentation — PASS (code and automated checks)

- Home and settings feedback share localized date/time presentation, with exact UTC details and safe invalid-value handling.
- A Markdown postprocessor formats only generated Source blocks whose source and timestamp exactly match frontmatter. Original Markdown, UTC precision, Properties, source editing and sorting values are preserved. Live Preview is outside this display change.
- Independent reviewer `verify_4_times`: **PASS**, 48/48 relevant tests, typecheck, lint and diff checks. Coverage includes locale, multiple timezones, midnight, invalid values, ordinary code and idempotence.

### 5. Installation modal — PASS (code and automated checks)

- Command controls use native buttons rather than settings rows, eliminating the accidental row-border structure. Successful prerequisite checks are compact; narrow layouts stack command and button.
- Installation and version commands can both be copied. One local accessible status reports the result, without duplicate toast/button feedback. Tool checks and OMD connection checks have distinct names.
- Independent reviewer `verify_5_modal`: **PASS**, 46/46 relevant tests; source lint and diff checks. Native theme/layout screenshots were subsequently obtained in the explicitly authorized isolated run below.

### 6. Consistency and validation — automated PASS; targeted native PASS with observations

- Synchronized installation-window labels in the welcome template and Mac guide; expanded `docs/native-obsidian-acceptance.md` with the six requested UX scenarios.
- Updated the Home integration harness to load the real shared time module; the seven failures caused by its old empty-module mock are resolved.
- Final `npm run check`: typecheck **PASS**, lint **PASS**, tests **1,083 passed / 0 failed / 1 skipped (1,084 total)**, production build **PASS**. The skipped Python bridge integration needs the separate engine environment.
- Separate architecture reviewer `architecture_review`: **CLEAR**, with no blocking code/security/compatibility concern; independently ran 24 time/guide tests, typecheck and diff checks.
- Initial native attempt: **NOT_RUN** because automatic approval rejected the isolated launch twice. The original record is preserved in `native-acceptance-blocked.json`; it is historical, not the current result.
- After the user's explicit authorization to launch an independent Obsidian instance using only a new test vault, native acceptance actually ran. The isolated profile used application UI 1.12.7 initially, then automatically loaded UI 1.15.1 after a full process restart (application shell remained 1.12.7). No system installation upgrade was performed.
- **Native PASS:** single welcome title; current guide from command and settings; edited welcome/one-time state, settings and captured note survive disable/enable and full process restart; local readable Source times preserve exact UTC and original note bytes; light/dark themes, narrow viewport and keyboard interactions; actual first capture of `https://example.com/` into `Sources/Web/example.com.md`; Inbox Review opens without automatic AI generation.
- **Explicit native fixtures:** ready Command Line Tools, copy failure, connection pending/failure/duplicate-click recovery, and empty-model recovery. The empty-model branch renders the full selected-model command and settings route and calls no generation runner. Real outdated-tool and old-engine rejection paths were tested separately, without performing installations.
- The actual installed engine is **0.3.0b4**, so basic Capture was tested with b4. Its actual AI transport gate correctly rejects generation before sending note content. This is not b6 installation or end-to-end AI acceptance.
- Two **non-blocking observations** remain: a stale `omd-home-view` placeholder tab after disable/enable; the long absolute-path model command is not entirely visible on the narrow Review card's first screen. Native scrolling/copy convenience for that command was not verified. These are recorded for a separate small UX follow-up.
- The isolated QA process was gracefully closed after verifying its profile/vault paths. The original user Obsidian instance remained running with an unchanged process command. Only the new QA vault was used; it is retained for evidence.
- System-wide `obsidian://` dispatch, external browser download navigation, real model downloads/cloud accounts, another laptop, Intel and minimum supported platform versions remain **NOT_RUN**. The 420px viewport check is emulated within the native renderer rather than a physical second-device test. This result is not complete release certification.
- Final independent reviewer `verify_6_final` initially returned **automated PASS / native NOT_RUN**, with 147/147 comprehensive regressions, typecheck and diff checks. Its historical result remains intact; the later independent native review is recorded separately in `native-independent-review.json`. The earlier reviewer also found a stale GitHub-candidate instruction, now corrected to this local package's `TESTING.md` until a matching build is published.
- Independent native reviewer `verify_native_ui`: **PASS_WITH_OBSERVATIONS**, 13 scoped checks passed, no blocking finding. The reviewer independently inspected screenshots and JSON evidence, checked the QA assets against the candidate, and confirmed that simulated branches and real b4 capture were disclosed separately.

## Evidence and delivery

- Final command output: sibling `verification/ux-20261206/full-check.log`.
- Native acceptance and scope: sibling `verification/ux-20261206/native-acceptance.json` and `.md`; screenshots and individual scenario JSON files are in that directory. Independent native review: `native-independent-review.json`; cleanup proof: `cleanup.json`.
- Candidate packaging records a base commit plus a fingerprint of the local source inputs. Uncommitted changes are explicitly identified; the base commit is not presented as the tested changed source.
- Local candidate: sibling `outputs/omd-home-0.2.3-ux-20261206-local.zip`. Package review caught AppleDouble `._` metadata entries from the external volume; the ZIP was regenerated using a seven-file whitelist. Final independent integrity verdict is recorded in sibling `verification/ux-20261206/package-review.json`.
- Package reviewer `verify_1_alignment` verified all 6 checksums, all 147 source inputs, exactly 7 intended ZIP files and correspondence of the three plugin assets to the final production build. After native acceptance, only package metadata and this log were refreshed; executable assets and the tested source fingerprint are unchanged. The current ZIP hash and independent recheck are recorded in `candidate.json` and `package-review.json`.
- Nothing has been pushed, merged or published by this side-conversation task.

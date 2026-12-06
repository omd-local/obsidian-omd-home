# Remove calendar source glyphs from Home search — 2026-12-06

> Publication note: this is a historical local execution log. Personal home paths are redacted in this public copy. Sibling `verification/` and `outputs/` paths identify local evidence, not GitHub downloads. See the [portable verification summary](ux-verification-summary-2026-12-06.md) for public results and the current CI test-package procedure.

## Plan before editing

1. Remove the search-row calendar source-key control, its unused constructor callback/import and its dedicated CSS; reduce the search grid to icon plus input. Preserve the existing Calendar widget menu entry.
2. Update existing assertions that explicitly required the removed UI, then run typecheck/lint/tests/build.
3. In the separate QA vault/profile only, verify a focused typed input at wide/narrow sizes in light/dark themes, no source-key control or empty grid column, intact search preview and keyboard route to Capture. Keep the actual b6 selection and original user instance unchanged.
4. Independently review the small diff and native evidence; package a distinct local candidate with checksums. Do not alter the previous b6 acceptance or candidate, and do not push or publish.

## Results

**PASS — no remaining findings in this targeted removal.**

- Removed the permanent search-row calendar glyph button, its dedicated CSS and constructor callback; the search grid now contains only the search icon and input. The existing calendar widget menu remains available. No new dependencies or abstractions.
- Changed source: `src/omnibox.ts`, `src/home-view.ts`, `src/styles.css`. Updated existing UI expectations in `tests/home-view.test.ts`; no new tests were added for this reversible deletion.
- `npm run check`: typecheck/lint/build PASS, **1105 passed, 0 failed, 1 existing environment skip**. Full output: sibling `verification/ux-omnibox-20261206/full-check.log`.
- Independent reviewer: PASS, zero findings; 53 related tests, typecheck and diff check passed. Four native screenshots and JSON evidence independently reviewed; visual verdict **96/100**. Existing inner/outer focus outlines were left unchanged; the obstructing glyph control was removed.
- Actual native UI: Obsidian 1.15.1 in the dedicated QA vault/profile, retaining `<user-home>/.local/share/omd/b6/bin/omd`. Four focused-input scenes (1024px/420px × dark/light) show two grid children, zero glyphs/buttons/empty column, no horizontal overflow and an input fully inside its row.
- Real typed search previews the existing test note. Actual Tab moves to **Capture URL or file**, and Enter opens that dialog. No capture submission, AI generation or model download was performed in this targeted run; the earlier 16-scenario b6 acceptance is preserved separately.
- Dedicated QA layout/theme restored and process closed; original user Obsidian PID 803 remains unchanged. Existing user vaults were not modified. Evidence: `native-search-check.json`, `cleanup.json`, `independent-review.json`, `visual-after.json` in the new evidence directory.
- Distinct local candidate: `../outputs/omd-home-0.2.3-ux-omnibox-20261206-local.zip`; the prior b6 candidate/report remain unchanged. Three packaged plugin assets match native-tested assets byte for byte. Source manifest covers 149 inputs; `source_commit`/`tested_commit` remain null for uncommitted local work.
- Source fingerprint: `7251c9867f38580f80d535938b53b27f45990ee43fa92b1c1715497425493dbf`. ZIP SHA-256: `5fa6a58eb1af162872d333f8be2a5787b4b2c923d21c81ccfc2326d615e7eee0`. Package contains seven whitelisted entries and six checksum targets; package integrity report is `verification/ux-omnibox-20261206/package-review.json`.
- Limits: targeted search-removal check only; another physical laptop, minimum supported versions, AI/cloud accounts and OS-wide URI dispatch were not retested. No commit, push, merge or publication.

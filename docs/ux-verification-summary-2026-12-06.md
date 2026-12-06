# First-use UX and b6 verification — 2026-12-06

This source update includes the completed first-use fixes, the b6-native follow-up and removal of the permanent calendar-source glyphs from Home search. Home **0.2.3** is still a candidate. Publication of source does not publish a plugin Release or complete Community directory review.

## User-visible changes

- Basic Capture starts with optional AI features off in a new vault; existing explicit preferences are retained. Missing models provide complete, validated commands or a settings route rather than an incomplete `ollama pull` instruction.
- The current welcome template has one visible title. **OMD Home: Open setup guide** and the **Open setup guide** settings button reopen current instructions without overwriting an edited note or reopening it automatically.
- Home and generated Source reading views show readable local times while retaining exact UTC metadata and source URLs.
- Engine-install command rows use native copy controls without the stray settings divider, fit narrow windows, and distinguish **Check tools again** from **Check OMD connection**.
- Home restores identified legacy unsupported placeholders after reload/restart while preserving valid Home tabs, unrelated notes and settings. Long Review recovery commands wrap, remain selectable and offer **Copy install command** with one local status.
- The three permanent calendar-source glyphs and their empty grid column are removed from the Home search row. The calendar widget's explanatory menu remains available.

## Evidence and scope

This section records the native-tested baseline published as `d579f754b5aec8f67c7f2970a3104d2a7df1a888`, not a full-suite native retest of every later PR #11 commit. Later cancellation changes have their own automated regression and [user feedback](update-log.md); the [cookie update](cookie-setup-verification-2026-12-06.md) has separate native UI evidence. Current-package cancellation, physical second-laptop and external-link handoff checks remain separately recorded.

| Check | Result |
| --- | --- |
| Typecheck, lint, tests and production build | PASS; 1105 passed, 0 failed, 1 existing Python-bridge environment skip |
| Clean checkout and full npm audit | `npm ci` and `npm run check` PASS; 0 audit vulnerabilities; rebuilt assets match native-tested assets byte for byte |
| Exact engine | Actual **0.3.0b6**, revision `36a489057aff4c99dcc919178014aaa7879f29f3`; 71 installed files match the released wheel |
| Native b6 follow-up before glyph removal | 16 scenario groups PASS, including actual web capture, two plugin reloads and full process restart |
| Final glyph-removal follow-up | Four focused-input scenes PASS: 1024px/420px × dark/light; real search preview and keyboard route to Capture PASS |
| Independent reviews | Code APPROVE, architecture CLEAR, native evidence and package integrity PASS |
| Isolation | New dedicated QA vault/profile only; original instance preserved and dedicated processes closed |

The fixed-candidate native UI was **Obsidian 1.15.1**. **1.12.7** was the older baseline and application shell, not a second fixed-candidate acceptance run. QA explicitly selected b6; the machine's default Homebrew b4 command was not upgraded. Missing-model recovery used a real isolated empty-model Ollama with cloud disabled, not mocked capabilities or a model catalog.

The final search-removal check is a targeted follow-up; it does not relabel the preceding sixteen scenarios as rerun against the final bundle. No model download, AI generation, cloud-account retest, physical second laptop, Intel/minimum supported version, OS-wide URI dispatch or external-download navigation was performed in these native runs. Existing [DeepSeek owner acceptance](deepseek-acceptance.md) remains a separate record.

Portable baseline results and all 149 native-tested build/test input hashes are retained unchanged in [summary.json](verification/2026-12-06/summary.json) and [source-inputs.json](verification/2026-12-06/source-inputs.json). All 149 match the `d579f75` baseline. Comparison with the later `d2a0c0c3e4d740edeb71bb843f8cffbf1091929c` source gives 141 matches and 8 changed recorded inputs; later additions also lie outside the old manifest. This is not full current-head native proof. The JSON identifies that comparison separately rather than regenerating historical hashes. Raw local vault contents, process logs and machine-specific runtime profiles are not included.

## Download this update for testing

1. Open this update's PR **Checks** and its successful **CI** run. Download **Artifacts → omd-home-pr-candidate**. When the update is merged, use the corresponding successful main push run's **omd-home-main-candidate** instead. GitHub sign-in is required; artifacts expire after 14 days.
2. Extract the downloaded package. In Terminal type `cd `, drag the visible extracted directory containing `SHA256SUMS` into Terminal, press Return, and run `shasum -a 256 -c SHA256SUMS`. All five CI package targets must show **OK**. No hidden directory is needed for this checksum step.
3. Confirm `build-info.json` identifies the exact run and source being tested. A PR artifact records its head as `source_commit` and the tested merge as `tested_commit`; these may differ. Both are the same commit for a main push run. A plugin version string alone does not identify the bundle.
4. Create a separate vault and install the three files from `omd-home/` under that vault's `.obsidian/plugins/omd-home/`. In Finder, **Command–Shift–.** shows hidden directories. Enable **OMD Home** in **Settings → Community plugins**.
5. Use the [Mac installation guide](getting-started-mac.en.md#manual-install) to connect the public b6 engine, and follow the [native acceptance checklist](native-obsidian-acceptance.md). Verify the exact executable reports b6; this plugin package does not bundle or install the engine. For this update, check a focused Home search row with no calendar glyphs, narrow Review command copy, edited-welcome persistence and Home reload behavior.

The earlier local seven-entry ZIPs are historical native-test candidates. The GitHub CI artifact is rebuilt from the published commit and has its own build identity and checksums; use its successful run rather than a closed PR #10 artifact for these new fixes.

Historical implementation logs: [first-use remediation](ux-remediation-2026-12-06.md), [b6 recheck](ux-b6-recheck-2026-12-06.md), [search cleanup](ux-omnibox-2026-12-06.md).

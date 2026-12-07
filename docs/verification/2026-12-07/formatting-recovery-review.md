# Formatting recovery: implementation and verification

Date: 2026-12-07 (Pacific/Auckland)

## Scope and plan

The missing local model dialog currently puts its reason, Terminal command, and next steps into one error paragraph. Keep the existing formatting workflow and original-note protection, while making this recovery follow the installation guide's visual and interaction patterns.

1. Record the current dialog and compare with the existing OMD setup guide.
2. Add behavior regressions before changing the recovery UI: exact command copying, clipboard failure, pending copies, late feedback, and leaving the failure state.
3. Reuse the validated local model installation guidance. Pass a structured model/command to the modal only for the two known missing-model errors; do not parse or execute arbitrary error text.
4. Show a short explanation and numbered setup steps. Reuse the setup guide's command row, `Copy install command` label, native buttons, theme variables, and scoped spacing. Keep manual selection available and provide local copy feedback.
5. Check both themes, wide/narrow windows, keyboard operation, settings navigation, generic errors, and unchanged note content in a dedicated native Obsidian vault. Run the existing project checks and an independent review.

No new dependency, model download, paid API call, or note mutation is required for these checks.

## Baseline

The owner screenshot shows a long red error block containing a shell command as body text, without a copy control. Its error treatment and mixed prose/command prevent the next action from standing out. The current setup guide already provides separate monospace commands and `Copy install command` buttons.

## Results

- The original 17 regression cases produced **15 failures / 2 passes** before implementation. All 17 now pass, including execution of the actual formatting action for both typed missing-model errors and a settings-change race. Ordinary errors cannot create an install command from their message.
- `npm run check`: typecheck, zero-warning lint, production build and **1129 passed / 0 failed / 1 existing conditional Python-bridge skip**. An independent source reviewer also ran the new and existing formatting cases: **40/40 passed**, no actionable findings.
- Dedicated native **Obsidian 1.15.1**, actual **OMD 0.3.0b6**, revision `36a489057aff4c99dcc919178014aaa7879f29f3`, protocol 1 and local Ollama transport 1. The local fixture returned an empty model catalog with cloud disabled; its requests were GET-only. It never installs a model or provides inference.
- Both themes at 1100px and 360px passed horizontal-overflow/control-bounds checks. An additional 360×600 visual check found the inherited sticky footer overlapping the second step (72/100, revise). A single scoped rule makes the formatting footer scroll with the content; repeat checks confirmed the second step and feedback remain readable and every footer action is reachable. Commands wrap visually while preserving their exact copied text.
- Keyboard Enter activated **Copy install command**. The macOS clipboard matched the complete command, including endpoint and quoted executable path. Tab continued to **Close**, **Use another model**, and **Try again**. Clipboard denial was injected to verify the manual-copy fallback; selection still contained the exact command. Pending/late results and every state transition are covered by regressions.
- **Try again** reran the real local safety gate and returned the same missing-model recovery. **Use another model** opened the local writing model settings and exposed **Check setup**. Generic failures cleared the install action and kept **Apply formatting** hidden. The original note's content remained byte-identical.
- Final independent visual verdict after the short-window fix: **96/100, PASS**. The new dialog matches the native setup guide's typography, command treatment, controls and restrained emphasis. The independent source reviewer also cleared the scoped footer change.

The machine-readable [verification record](formatting-recovery-results.json) includes built-asset hashes. This is a runtime change, so the other laptop needs the new successful PR #11 artifact. Existing second-laptop acceptance remains scoped to its recorded package. No real model download, installed-model generation, Windows runtime or new cloud-account acceptance is claimed. No Marketplace publication is performed by this change.

## Native screenshots

Before, with the complete command flattened into an error paragraph:

![Before: formatting failure](formatting-before-dark.png)

Existing setup guide used as the reference:

![Reference: native OMD setup guide](formatting-setup-reference.png)

Revised dark and light layouts:

![After: dark desktop](formatting-after-dark-1100.png)

![After: light desktop](formatting-after-light-1100.png)

Narrow layouts keep the command and controls inside the dialog:

![After: dark narrow](formatting-after-dark-360.png)

![After: light narrow](formatting-after-light-360.png)

The 360×600 viewport scrolls naturally from the command to the second step and footer:

![After: short window at top](formatting-after-short-top.png)

![After: short window at bottom](formatting-after-short-bottom.png)

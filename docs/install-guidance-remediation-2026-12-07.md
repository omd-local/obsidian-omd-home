# First-install remediation — 2026-12-07

Baseline: `d2a0c0c3e4d740edeb71bb843f8cffbf1091929c` (Home 0.2.3). Work takes place in an independent checkout; no changes to the source checkout, system developer tools, existing vaults or GitHub.

## Implementation and verification order

1. Add behavioral regressions for the five reported issues and the existing-engine boundary; confirm they fail before implementation.
2. Check the engine before preparing installation instructions. A compatible running engine needs neither Homebrew nor CLT setup. Keep CLT checks for the current source-based Homebrew installation route; do not introduce a new distribution package or dependency.
3. Detect unusable developer selections and explain how to use verified CLT. Remove the independent Xcode-license doctor check. Distinguish license/loader errors from missing, incomplete and outdated CLT; never offer automatic license acceptance or system changes.
4. Make unknown/timeout states a retry-first warning with a clearly labelled manual-copy alternative. Retain confirmed prerequisites as blockers. Keep command copying separate from execution.
5. Preserve bounded, relevant, redacted failure diagnostics, including command, exit status or timeout; do not dump Homebrew config or environment variables.
6. Label engine connection separately from task activity; no unqualified OMD ready when only the task is idle.
7. Synchronize setup guidance, run typecheck, lint, full tests and production build. Recheck native UI in a fresh vault with real b6 and simulated subprocess failures. Record real, simulated and not-run results separately.

## Acceptance

- Existing compatible engine: no developer-tool probes, including when tools are missing or Xcode selection/license is broken; Capture remains available.
- Missing engine: current Homebrew source route has actionable missing/incomplete/outdated CLT guidance without requiring full Xcode.
- Invalid selected directory with working CLT: actionable selection recovery; healthy Xcode selection is not rejected.
- License errors with working CLT: no generic reinstall/update recommendation and no `xcodebuild -license accept` command; an uncertain Homebrew result is not declared successful.
- Unknown result or timeout: retry is primary; manual command copy is available and clearly described as unverified.
- Permission/selection/timeout diagnostics: displayed and copied reasons agree, secrets and home-directory identity are removed.
- Home: engine connection and task states remain understandable for idle, running, review and failed-last-run cases.
- Closing/reopening, connection retries, clipboard failure and late-result handling continue to work.

## Scope limits

Real clean-machine OS installations, Intel and minimum-version hardware remain separate acceptance tasks. A mocked failure does not prove a real Homebrew installation. This work does not package or publish a standalone engine, accept licenses, alter tool selection, push or merge.

## Verification result

- Baseline regressions: all 10 new behavioral tests fail against the original implementation; all 10 pass after the change.
- `npm run check`: typecheck, lint, complete tests and production build pass. Tests: 1,122 passed, 0 failed, 1 skipped (the pre-existing packaged-engine check requires `OMD_TEST_ENGINE_PATH`).
- Native Obsidian 1.15.1, macOS 27.2.1 arm64, fresh vault: 11 primary installation states plus selected-Xcode license and Homebrew invalid-selection cases pass. External tool failures are simulated inside the QA process; no system tools are installed, selected or repaired.
- Existing real b6 engine bypasses all developer-tool probes under simulated missing CLT, invalid selection and license errors. Version is `0.3.0b6`, revision `36a489057aff4c99dcc919178014aaa7879f29f3`.
- Real non-AI webpage capture succeeds via the ready dialog, producing `Sources/Web/example.com.md`; source link and extracted text verified.
- Command payloads, clipboard failure, displayed/copied diagnostics, timeout, late results, close/reopen and Home engine/task labels pass. Copying never invokes installation or sudo.
- Light/dark layouts at 360px and 420px have no horizontal/button overflow; the footer action remains reachable by scrolling. Visual verdict: 94/100, pass.

Full evidence is retained beside this independent checkout in `../report.md`, `../check.log`, `../native-validation.json`, `../native-extra.json`, `../capture.json`, `../verified-environment.json`, `../visual-verdict.json` and `../screenshots/`. These artifacts are local verification records, not GitHub release assets.

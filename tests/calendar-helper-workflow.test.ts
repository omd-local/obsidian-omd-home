import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import type { SpawnSyncReturns } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const workflow = readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
const helperJob = workflow.split("\n  calendar-helper:\n")[1] ?? "";

test("downloaded TESTING.md links to the Calendar guide at the plugin source commit", (t) => {
  const root = mkdtempSync(join(tmpdir(), "omd-candidate-guide-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "docs"));
  mkdirSync(join(root, "dist/pr-candidate"), { recursive: true });
  copyFileSync("manifest.json", join(root, "manifest.json"));
  copyFileSync("docs/first-install-beta.md", join(root, "docs/first-install-beta.md"));
  const step = workflow.split("Prepare plugin test package")[1]?.split("Upload plugin test package")[0];
  const script = step?.match(/node --input-type=module <<'JS'\n([\s\S]+?)\n +JS\n/u)?.[1];
  assert.ok(script);
  const repo = "omd-local/obsidian-omd-home";
  const tested = "b".repeat(40);
  for (const head of ["a".repeat(40), ""]) {
    execFileSync(process.execPath, ["--input-type=module"], {
      cwd: root, input: script,
      env: { PR_HEAD_SHA: head, GITHUB_SHA: tested, GITHUB_REPOSITORY: repo, GITHUB_SERVER_URL: "https://github.com", GITHUB_RUN_ID: "123" },
    });
    const guide = readFileSync(join(root, "dist/pr-candidate/TESTING.md"), "utf8");
    assert.ok(guide.includes(`](https://github.com/${repo}/blob/${head || tested}/docs/calendar-helper-download.md)`));
    assert.doesNotMatch(guide, /\]\(calendar-helper-download\.md\)/u);
  }
});

test("manual helper packaging rejects moving refs and shell-like input before checkout", () => {
  const guard = helperJob.match(/        run: \|\n([\s\S]+?)(?=\n      - name:)/u)?.[1];
  assert.ok(guard, "immutable-source validation must precede both checkout steps");
  assert.ok(helperJob.indexOf(guard) < helperJob.indexOf("uses: actions/checkout"));
  const script = guard.replace(/^          /gmu, "");
  const valid = "0d9153c544b1a381ca990665e370f574182a8735";
  for (const value of [valid, "main", "0.2.5", "", valid.toUpperCase(), valid + "a", valid + "\n", "$(exit 0)", "--help"]) {
    const run = spawnSync("bash", ["-e", "-c", script], {
      env: { ...process.env, HELPER_SOURCE: value },
      encoding: "utf8",
    });
    assert.ifError(run.error);
    assert.equal(run.status === 0, value === valid, JSON.stringify(value));
  }
});

test("helper artifact is opt-in, follows required verify and is verified after download", () => {
  assert.match(helperJob, /needs: verify/u);
  assert.match(helperJob, /if: github\.event_name == 'workflow_dispatch' && inputs\.calendar_helper_source != ''/u);
  assert.match(helperJob, /ref: \$\{\{ inputs\.calendar_helper_source \}\}/u);
  assert.equal((helperJob.match(/persist-credentials: false/gu) ?? []).length, 2);
  assert.match(helperJob, /artifact-ids: \$\{\{ steps\.helper-upload\.outputs\.artifact-id \}\}/u);
  assert.match(helperJob, /shasum -a 256 -c SHA256SUMS/u);
  assert.match(helperJob, /tar -xzf omd-calendar-helper-macos-universal\.tar\.gz/u);
  assert.match(helperJob, /test -x omd-eventkit/u);
  assert.match(helperJob, /Start Calendar QA\.command" --verify-only/u);
  assert.match(helperJob, /Prepare N09A\.command" --verify-only/u);
  assert.match(helperJob, /Prepare N09B\.command" --verify-only/u);
  assert.match(helperJob, /Object\.keys\(info\.qa_kit_file_sha256\)\.length, 15/u);
  assert.match(helperJob, /test -s calendar-qa\/tools\/n08-serve\.py/u);
  assert.match(helperJob, /info\.qa_kit_source_commit/u);
  assert.match(helperJob, /lipo omd-eventkit -verify_arch arm64 x86_64/u);
  assert.match(helperJob, /codesign --verify --strict omd-eventkit/u);
  assert.doesNotMatch(helperJob, /continue-on-error|pull_request_target|omd-eventkit (?:calendars|events|lookup|upsert|delete)/u);
});

test("helper download uses the authenticated REST path for the uploaded immutable ID without weakening verification", () => {
  assert.match(helperJob, /permissions:\n +contents: read\n +actions: read/u);
  const download = helperJob.split("- name: Download uploaded helper by artifact identity")[1]?.split("\n      - name:")[0];
  assert.ok(download);
  assert.match(download, /uses: actions\/download-artifact@v8/u);
  assert.match(download, /artifact-ids: \$\{\{ steps\.helper-upload\.outputs\.artifact-id \}\}/u);
  assert.match(download, /github-token: \$\{\{ github\.token \}\}/u);
  assert.match(download, /digest-mismatch: error/u);
  assert.doesNotMatch(download, /continue-on-error|digest-mismatch: (?:warn|ignore)|name:/u);
  assert.doesNotMatch(helperJob, /(?:actions|contents): write/u);
});

test("helper packaging runs pure Swift regressions before building and verifies the independent N05 evidence tooling", () => {
  const tests = helperJob.indexOf("swift test --package-path helper-source/eventkit-helper");
  assert.ok(tests >= 0, "the helper source must pass its Swift test target");
  assert.ok(tests < helperJob.indexOf("node packaging-tools/scripts/package-calendar-helper.mjs"));
  assert.match(helperJob, /test -s calendar-qa\/fixtures\/future-external\.ics/u);
  assert.match(helperJob, /test -x calendar-qa\/tools\/n05-external-snapshot\.sh/u);
});

test("Swift test failures block packaging while explicit historical sources without a test target remain rebuildable", (t) => {
  const section = helperJob.split("- name: Test helper date boundaries and mutation guards without Calendar access")[1]?.split("\n      - name:")[0];
  const script = section?.match(/        run: \|\n([\s\S]+)/u)?.[1]?.replace(/^          /gmu, "")
    ?? section?.match(/        run: ([^\n]+)/u)?.[1];
  assert.ok(script);
  const root = mkdtempSync(join(tmpdir(), "omd-helper-swift-gate-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const cases = [
    { name: "current", tests: true, target: true, sameSource: true, swiftExit: "0", success: true, invoked: true },
    { name: "failing-tests", tests: true, target: true, sameSource: true, swiftExit: "7", success: false, invoked: true },
    { name: "historical", tests: false, target: false, sameSource: false, swiftExit: "0", success: true, invoked: false },
    { name: "missing-current-tests", tests: false, target: false, sameSource: true, swiftExit: "0", success: false, invoked: false },
    { name: "missing-target-sources", tests: false, target: true, sameSource: false, swiftExit: "0", success: false, invoked: false },
  ];
  for (const scenario of cases) {
    const cwd = join(root, scenario.name);
    const helper = join(cwd, "helper-source/eventkit-helper");
    const bin = join(cwd, "bin");
    mkdirSync(helper, { recursive: true });
    mkdirSync(bin);
    writeFileSync(join(helper, "Package.swift"), scenario.target ? ".testTarget(name: \"tests\")" : "// historical package without XCTest");
    if (scenario.tests) mkdirSync(join(helper, "Tests"));
    const invoked = join(cwd, "invoked.txt");
    writeFileSync(join(bin, "swift"), '#!/bin/sh\nprintf "%s\\n" "$*" > "$SWIFT_CALLED_FILE"\nexit "$SWIFT_TEST_EXIT"\n');
    chmodSync(join(bin, "swift"), 0o755);
    const summary = join(cwd, "summary.md");
    const result: SpawnSyncReturns<string> = spawnSync("bash", ["-e", "-c", script], {
      cwd, encoding: "utf8", env: { ...process.env, PATH: `${bin}:${process.env.PATH ?? ""}`,
        GITHUB_SHA: "a".repeat(40), HELPER_SOURCE: (scenario.sameSource ? "a" : "b").repeat(40),
        GITHUB_STEP_SUMMARY: summary, SWIFT_CALLED_FILE: invoked, SWIFT_TEST_EXIT: scenario.swiftExit },
    });
    assert.ifError(result.error);
    assert.equal(result.status === 0, scenario.success, `${scenario.name}: ${result.stdout}${result.stderr}`);
    assert.equal(existsSync(invoked), scenario.invoked, scenario.name);
    if (scenario.invoked) assert.equal(readFileSync(invoked, "utf8").trim(), "test --package-path helper-source/eventkit-helper");
    if (scenario.name === "historical") assert.match(readFileSync(summary, "utf8"), /NOT RUN/u);
  }
});

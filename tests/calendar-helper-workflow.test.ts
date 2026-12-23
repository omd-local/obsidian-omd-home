import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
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
  assert.match(helperJob, /Object\.keys\(info\.qa_kit_file_sha256\)\.length, 11/u);
  assert.match(helperJob, /info\.qa_kit_source_commit/u);
  assert.match(helperJob, /lipo omd-eventkit -verify_arch arm64 x86_64/u);
  assert.match(helperJob, /codesign --verify --strict omd-eventkit/u);
  assert.doesNotMatch(helperJob, /continue-on-error|pull_request_target|omd-eventkit (?:calendars|events|lookup|upsert|delete)/u);
});

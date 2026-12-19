import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";

const workflow = readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
const helperJob = workflow.split("\n  calendar-helper:\n")[1] ?? "";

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
  assert.match(helperJob, /info\.qa_kit_source_commit/u);
  assert.match(helperJob, /swift test --package-path helper-source\/eventkit-helper/u);
  assert.ok(helperJob.indexOf("swift test") < helperJob.indexOf("node packaging-tools/scripts/package-calendar-helper.mjs"));
  assert.match(helperJob, /lipo omd-eventkit -verify_arch arm64 x86_64/u);
  assert.match(helperJob, /codesign --verify --strict omd-eventkit/u);
  assert.doesNotMatch(helperJob, /continue-on-error|pull_request_target|omd-eventkit (?:calendars|events|lookup|upsert|delete)/u);
});

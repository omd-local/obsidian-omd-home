import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const ci = readFileSync(".github/workflows/ci.yml", "utf8");
const release = readFileSync(".github/workflows/release.yml", "utf8");

test("Companion candidates gate verify, build the plugin head and verify the downloaded immutable artifact", () => {
  const job = ci.split("\n  companion:\n")[1]?.split("\n  calendar-helper:\n")[0];
  assert.ok(job);
  assert.match(job, /needs: build/u);
  assert.match(ci, /verify:\n    needs: \[build, companion\]/u);
  assert.match(job, /github\.event\.pull_request\.head\.sha \|\| github\.sha/u);
  assert.match(job, /swift test --package-path eventkit-helper/u);
  assert.match(job, /node --experimental-strip-types --test tests\/companion-installer\.test\.ts tests\/companion-discovery\.test\.ts tests\/companion-package\.test\.ts/u);
  assert.match(job, /node scripts\/build-companion\.mjs/u);
  assert.match(job, /artifact-ids: \$\{\{ steps\.companion-upload\.outputs\.artifact-id \}\}/u);
  assert.match(job, /digest-mismatch: error/u);
  assert.match(job, /Install OMD Companion\.command" --verify-only/u);
  assert.doesNotMatch(job, /continue-on-error|pull_request_target|contents: write|omd-eventkit (?:calendars|events|upsert|delete)/u);
});

test("release identity validation rejects a Companion built from another source before publication", (t) => {
  const section = release.split("- name: Verify matching Companion source")[1]?.split("\n      - name:")[0];
  const script = section?.match(/node --input-type=module <<'JS'\n([\s\S]+?)\n +JS/u)?.[1];
  assert.ok(script);
  const root = mkdtempSync(join(tmpdir(), "omd-companion-release-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = "a".repeat(40);
  writeFileSync(join(root, "build-info.json"), JSON.stringify({ source_commit: source }));
  const run = (sha: string) => execFileSync(process.execPath, ["--input-type=module"], {
    cwd: root, input: script, env: { GITHUB_SHA: sha }, stdio: ["pipe", "pipe", "pipe"],
  });
  assert.doesNotThrow(() => run(source));
  assert.throws(() => run("b".repeat(40)));
  const job = release.split("\n  release:\n")[1]!;
  assert.match(job, /needs: companion/u);
  assert.match(job, /Attest build provenance[\s\S]*dist\/companion\/OMD-Companion-macOS\.zip/u);
  assert.match(job, /gh release create[\s\S]*--draft[\s\S]*dist\/companion\/OMD-Companion-macOS\.zip/u);
});

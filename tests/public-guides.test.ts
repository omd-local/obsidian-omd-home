import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { runInNewContext } from "node:vm";
import test from "node:test";
import ts from "typescript";

const source = ts.transpileModule(readFileSync("src/public-guides.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

test("candidate and release guides use the immutable build source instead of requiring a merge", () => {
  const commit = "a".repeat(40);
  const exports: Record<string, (path: string) => string> = {};
  runInNewContext(source, { exports, OMD_BUILD_GUIDE_SOURCE: commit });
  assert.equal(exports.publicGuideUrl!("companion-install.md"),
    `https://github.com/omd-local/obsidian-omd-home/blob/${commit}/docs/companion-install.md`);
  assert.equal(exports.publicGuideUrl!("getting-started-mac.en.md"),
    `https://github.com/omd-local/obsidian-omd-home/blob/${commit}/docs/getting-started-mac.en.md`);
  const workflow = readFileSync(".github/workflows/ci.yml", "utf8");
  assert.match(workflow, /OMD_BUILD_SOURCE_COMMIT: \$\{\{ github\.event\.pull_request\.head\.sha \|\| github\.sha \}\}/u);
});

test("guide source rejects malformed or mutable build references", () => {
  for (const value of ["feature/setup", "v0.2.7", "abc", "A".repeat(40), "../main"]) {
    assert.throws(() => runInNewContext(source, { exports: {}, OMD_BUILD_GUIDE_SOURCE: value }), /Invalid public guide source/u);
  }
});

test("a source archive inside another repository cannot inherit that repository's documentation identity", (t) => {
  const parent = mkdtempSync(join(tmpdir(), "omd-guide-parent-"));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  execFileSync("git", ["init", "-q", parent]);
  execFileSync("git", ["-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "--allow-empty", "-qm", "Create fixture identity"], { cwd: parent });
  const archive = join(parent, "archive");
  mkdirSync(archive);
  copyFileSync("esbuild.mjs", join(archive, "esbuild.mjs"));
  symlinkSync(resolve("node_modules"), join(archive, "node_modules"), "dir");
  const environment = { ...process.env };
  delete environment.OMD_BUILD_SOURCE_COMMIT;
  const result = spawnSync(process.execPath, ["esbuild.mjs", "production"], { cwd: archive, env: environment, encoding: "utf8" });
  assert.ifError(result.error);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Building a source archive requires OMD_BUILD_SOURCE_COMMIT/u);
});

test("unbundled source tools can still open the public default-branch guide", () => {
  const exports: Record<string, (path: string) => string> = {};
  runInNewContext(source, { exports });
  assert.equal(exports.publicGuideUrl!("companion-install.md"),
    "https://github.com/omd-local/obsidian-omd-home/blob/main/docs/companion-install.md");
});

import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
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

test("Git source archives build the same pinned guides as their checkout without environment setup", (t) => {
  const parent = mkdtempSync(join(tmpdir(), "omd-guide-archive-"));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  const checkout = join(parent, "checkout");
  const archive = join(parent, "archive");
  mkdirSync(join(checkout, "src"), { recursive: true });
  mkdirSync(archive);
  for (const file of ["esbuild.mjs", ".gitattributes", ".build-source-commit"]) {
    copyFileSync(file, join(checkout, file));
  }
  copyFileSync("src/public-guides.ts", join(checkout, "src/public-guides.ts"));
  writeFileSync(join(checkout, "src/main.ts"), 'export { publicGuideUrl } from "./public-guides";\n');
  writeFileSync(join(checkout, "src/styles.css"), ".omd-guide-fixture { display: block; }\n");
  execFileSync("git", ["init", "-q", checkout]);
  execFileSync("git", ["add", "."], { cwd: checkout });
  execFileSync("git", ["-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "Record fixture source"], { cwd: checkout });
  const commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: checkout, encoding: "utf8" }).trim();
  const exported = execFileSync("git", ["archive", "HEAD"], { cwd: checkout });
  execFileSync("tar", ["-xf", "-", "-C", archive], { input: exported });
  assert.equal(readFileSync(join(archive, ".build-source-commit"), "utf8").trim(), commit);
  const environment = { ...process.env };
  delete environment.OMD_BUILD_SOURCE_COMMIT;
  for (const directory of [checkout, archive]) {
    symlinkSync(resolve("node_modules"), join(directory, "node_modules"), "dir");
    const result = spawnSync(process.execPath, ["esbuild.mjs", "production"], { cwd: directory, env: environment, encoding: "utf8" });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
  }
  assert.equal(readFileSync(join(archive, "main.js"), "utf8"), readFileSync(join(checkout, "main.js"), "utf8"));
  assert.equal(readFileSync(join(archive, "styles.css"), "utf8"), readFileSync(join(checkout, "styles.css"), "utf8"));
  assert.ok(readFileSync(join(archive, "main.js"), "utf8").includes(commit));

  writeFileSync(join(archive, ".build-source-commit"), "../main\n");
  const invalid = spawnSync(process.execPath, ["esbuild.mjs", "production"], { cwd: archive, env: environment, encoding: "utf8" });
  assert.notEqual(invalid.status, 0);
  assert.match(invalid.stderr, /source commit/u);
});

test("unbundled source tools can still open the public default-branch guide", () => {
  const exports: Record<string, (path: string) => string> = {};
  runInNewContext(source, { exports });
  assert.equal(exports.publicGuideUrl!("companion-install.md"),
    "https://github.com/omd-local/obsidian-omd-home/blob/main/docs/companion-install.md");
});

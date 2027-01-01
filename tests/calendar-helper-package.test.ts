import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";
import { createRequire, syncBuiltinESMExports } from "node:module";
import test from "node:test";
import { packageHelper, validateSourceIdentity } from "../scripts/package-calendar-helper.mjs";
import { tarEntries } from "./helpers/archive-entries.ts";

const archiveName = "omd-calendar-helper-macos-universal.tar.gz";
const environment = {
  GITHUB_SHA: "a".repeat(40),
  GITHUB_REPOSITORY: "omd-local/obsidian-omd-home",
  GITHUB_RUN_ID: "12345",
};

function fixture(t: { after: (callback: () => void) => void }, versionSource = "struct VersionResponse: Encodable { let ok = true; let version = 3 }\n") {
  const root = mkdtempSync(join(tmpdir(), "omd-calendar-package-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const sourceDir = join(root, "source");
  mkdirSync(sourceDir);
  const sourceFiles = {
    "manifest.json": '{"version":"0.2.5"}\n',
    "LICENSE": "Synthetic packaging test license\n",
    "eventkit-helper/Package.swift": "// swift-tools-version: 6.0\n",
    "eventkit-helper/Info.plist": "<plist>synthetic metadata</plist>\n",
    "eventkit-helper/omd-eventkit.entitlements": "<plist>synthetic entitlements</plist>\n",
    "eventkit-helper/Sources/omd-eventkit/main.swift": versionSource,
  };
  for (const [file, content] of Object.entries(sourceFiles)) {
    mkdirSync(dirname(join(sourceDir, file)), { recursive: true });
    writeFileSync(join(sourceDir, file), content);
  }
  const git = (...args: string[]) => execFileSync("git", ["-C", sourceDir, ...args], { encoding: "utf8" }).trim();
  git("init", "--quiet");
  git("add", ".");
  git("-c", "core.hooksPath=/dev/null", "-c", "user.name=Packaging Test", "-c", "user.email=packaging@example.invalid", "commit", "--quiet", "--no-gpg-sign", "-m", "Prepare isolated synthetic packaging fixture");
  const sourceCommit = git("rev-parse", "HEAD");
  const binaryPath = join(root, "omd-eventkit");
  writeFileSync(binaryPath, '#!/bin/sh\nprintf \'{"ok":true,"version":3}\\n\'\n');
  chmodSync(binaryPath, 0o755);
  const supportsExecutableMode = (statSync(binaryPath).mode & 0o777) === 0o755;
  return { root, sourceDir, sourceCommit, binaryPath, outputDir: join(root, "output"), git, supportsExecutableMode };
}

function digest(path: string) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

async function isolatedPackager(root: string) {
  const isolated = join(root, "isolated-packager");
  mkdirSync(join(isolated, "scripts"), { recursive: true });
  mkdirSync(join(isolated, "docs"));
  for (const name of ["package-calendar-helper.mjs", "package-archive.mjs"]) {
    if (existsSync(resolve("scripts", name))) copyFileSync(resolve("scripts", name), join(isolated, "scripts", name));
  }
  cpSync(resolve("scripts/calendar-qa-kit"), join(isolated, "scripts/calendar-qa-kit"), {
    recursive: true, filter: source => !basename(source).startsWith("._"),
  });
  for (const name of ["calendar-qa-kit.md", "calendar-retest-zh.md"]) copyFileSync(resolve("docs", name), join(isolated, "docs", name));
  return {
    kit: join(isolated, "scripts/calendar-qa-kit"),
    packageHelper: (await import(pathToFileURL(join(isolated, "scripts/package-calendar-helper.mjs")).href)).packageHelper as typeof packageHelper,
  };
}

test("reviewed QA tooling tolerates valid AppleDouble metadata without publishing it", async t => {
  const setup = fixture(t);
  const isolated = await isolatedPackager(setup.root);
  const metadata = Buffer.alloc(42);
  metadata.writeUInt32BE(0x00051607, 0);
  metadata.writeUInt32BE(0x00020000, 4);
  metadata.writeUInt16BE(1, 24);
  metadata.writeUInt32BE(9, 26);
  metadata.writeUInt32BE(38, 30);
  metadata.writeUInt32BE(4, 34);
  writeFileSync(join(isolated.kit, "._Start Calendar QA.command"), metadata);
  isolated.packageHelper({ ...setup, environment });
  const entries = tarEntries(gunzipSync(readFileSync(join(setup.outputDir, archiveName))));
  assert.equal(new Set(entries.map(entry => entry.name)).size, entries.length);
  assert.ok(entries.every(entry => !entry.name.split("/").some(name => name.startsWith("._"))));
});

test("QA allowlisting still rejects unknown files, disguised metadata and symlink sidecars", async t => {
  for (const kind of ["unknown", "disguised", "symlink", "truncated"]) {
    const setup = fixture(t);
    const isolated = await isolatedPackager(setup.root);
    const file = kind === "unknown" ? "private-evidence.json" : "._Start Calendar QA.command";
    const path = join(isolated.kit, file);
    rmSync(path, { force: true });
    if (kind === "symlink") symlinkSync(join(isolated.kit, "Start Calendar QA.command"), path);
    else writeFileSync(path, kind === "truncated" ? Buffer.from("0005160700020000", "hex") : "unreviewed private text\n");
    assert.throws(() => isolated.packageHelper({ ...setup, environment }), /Unexpected file|symlink/u, kind);
    assert.equal(existsSync(setup.outputDir), false);
  }
});

test("packaging accepts the multiline protocol declaration used by the current helper", (t) => {
  const setup = fixture(t, `struct VersionResponse: Encodable {
    let ok = true
    let version = 3
    let scopedExistingUpdates: Bool?
}
`);
  assert.equal(packageHelper({ ...setup, environment }).protocol_version, 3);
});

test("packaging does not read a protocol version from another response type", (t) => {
  const setup = fixture(t, `struct VersionResponse: Encodable {
    let ok = true
}
struct OtherResponse: Encodable { let version = 3 }
`);
  assert.throws(() => packageHelper({ ...setup, environment }), /requires Calendar helper protocol 3/u);
  assert.equal(existsSync(setup.outputDir), false);
});

test("helper source rejects ambiguous references, mismatches, and tracked modifications", (t) => {
  const setup = fixture(t);
  for (const value of ["main", setup.sourceCommit.slice(0, 12), setup.sourceCommit + "\n", "A".repeat(40), "--help", ""]) {
    assert.throws(() => validateSourceIdentity(setup.sourceDir, value), /full, lowercase/u);
  }
  assert.throws(() => validateSourceIdentity(setup.sourceDir, "0".repeat(40)), /expected/u);
  assert.equal(validateSourceIdentity(setup.sourceDir, setup.sourceCommit), setup.sourceCommit);
  const extraSource = join(setup.sourceDir, "eventkit-helper/Sources/omd-eventkit/Unexpected.swift");
  writeFileSync(extraSource, "// Must not enter a build labeled with the original commit\n");
  assert.throws(() => validateSourceIdentity(setup.sourceDir, setup.sourceCommit), /untracked files/u);
  rmSync(extraSource);
  writeFileSync(join(setup.sourceDir, "eventkit-helper/Info.plist"), "modified permission text");
  assert.throws(() => validateSourceIdentity(setup.sourceDir, setup.sourceCommit), /tracked changes/u);
  setup.git("add", "eventkit-helper/Info.plist");
  assert.throws(() => validateSourceIdentity(setup.sourceDir, setup.sourceCommit), /tracked changes/u);
});

test("download archive preserves executable mode, both checksum layers, and distinct source identities", (t) => {
  const setup = fixture(t);
  const info = packageHelper({ ...setup, environment });
  assert.equal(info.source_commit, setup.sourceCommit);
  assert.equal(info.workflow_source_commit, environment.GITHUB_SHA);
  assert.equal(info.protocol_version, 3);
  assert.equal(info.plugin_version, "0.2.5");
  assert.deepEqual(info.architectures, ["arm64", "x86_64"]);
  assert.equal(info.minimum_macos_version, "14.0");
  assert.equal(info.signing, "ad-hoc");
  assert.equal(info.notarized, false);
  assert.equal(info.executable_sha256, digest(setup.binaryPath));
  assert.equal(info.qa_kit_source_commit, environment.GITHUB_SHA);
  assert.deepEqual(Object.keys(info.qa_kit_file_sha256).sort(), [
    "calendar-qa/README.md", "calendar-qa/Start Calendar QA.command",
    "calendar-qa/calendar-retest-zh.md",
    "calendar-qa/Prepare N09A.command", "calendar-qa/Prepare N09B.command",
    "calendar-qa/fixtures/boundaries.ics", "calendar-qa/fixtures/read-only.ics",
    "calendar-qa/fixtures/recurrence.ics", "calendar-qa/fixtures/scope-b.ics",
    "calendar-qa/fixtures/future-external.ics",
    "calendar-qa/tools/calendar-native-drop-response.sh", "calendar-qa/tools/n05-future.sh",
    "calendar-qa/tools/n05-external-snapshot.sh",
    "calendar-qa/tools/n08-serve.py",
    "calendar-qa/tools/n09-prepare.sh",
  ].sort());
  const sourceFile = "eventkit-helper/Info.plist";
  assert.equal(info.source_file_sha256[sourceFile], digest(join(setup.sourceDir, sourceFile)));
  assert.equal(info.workflow_run_url, "https://github.com/omd-local/obsidian-omd-home/actions/runs/12345");
  const archive = join(setup.outputDir, archiveName);
  assert.equal(readFileSync(join(setup.outputDir, "SHA256SUMS"), "utf8"), `${digest(archive)}  ${archiveName}\n`);
  const entries = tarEntries(gunzipSync(readFileSync(archive)));
  assert.equal(new Set(entries.map(entry => entry.name)).size, entries.length);
  assert.ok(entries.every(entry => !entry.name.split("/").some(name => name.startsWith("._"))));
  for (const entry of entries.filter(entry => !entry.name.endsWith("/"))) {
    assert.equal(entry.mode, /(?:\/omd-eventkit|\.(?:command|sh))$/u.test(entry.name) ? 0o755 : 0o644, entry.name);
  }
  const unpacked = join(setup.root, "downloaded");
  mkdirSync(unpacked);
  execFileSync("tar", ["-xzf", archive, "-C", unpacked]);
  const bundle = join(unpacked, "omd-calendar-helper");
  if (setup.supportsExecutableMode) assert.equal(statSync(join(bundle, "omd-eventkit")).mode & 0o777, 0o755);
  else t.diagnostic("This filesystem cannot preserve POSIX 0755 after extraction; archive 0755 is verified directly and the synthetic helper is executed below. POSIX extraction is verified in CI.");
  for (const line of readFileSync(join(bundle, "SHA256SUMS"), "utf8").trim().split("\n")) {
    const [expected, file] = line.split("  ");
    assert.equal(digest(join(bundle, file)), expected, file);
  }
  assert.deepEqual(JSON.parse(readFileSync(join(bundle, "build-info.json"), "utf8")), info);
  const workflow = readFileSync(".github/workflows/ci.yml", "utf8");
  const verificationStep = workflow.split("- name: Verify downloaded helper and preserved executable permissions")[1]
    ?.split("- name: Identify matching plugin and helper downloads")[0];
  const verificationScript = verificationStep?.match(/node --input-type=module <<'JS'\n([\s\S]*?)\n\s+JS\s*$/mu)?.[1];
  assert.ok(verificationScript, "Execute the actual CI post-download identity checks against the packaged files");
  writeFileSync(join(bundle, "helper-version.json"), JSON.stringify({ ok: true, version: 3 }));
  execFileSync(process.execPath, ["--input-type=module"], {
    cwd: bundle, input: verificationScript, encoding: "utf8",
    env: { ...process.env, GITHUB_SHA: environment.GITHUB_SHA, HELPER_SOURCE: setup.sourceCommit },
  });
  const qaGuide = readFileSync(join(bundle, "calendar-qa/README.md"), "utf8");
  const verification = qaGuide.split("\n## 2.")[0];
  assert.doesNotMatch(verification, /\b[a-f0-9]{40}\b/iu, "The offline checklist must work for every candidate");
  for (const field of ["build-info.json", "source_commit", "tested_commit", "workflow_source_commit", "qa_kit_source_commit"]) {
    assert.ok(verification.includes(`\`${field}\``), `The offline checklist must explain ${field}`);
  }
  for (const [file, expected] of Object.entries(info.qa_kit_file_sha256)) {
    assert.equal(digest(join(bundle, file)), expected, file);
    if (setup.supportsExecutableMode) assert.equal(statSync(join(bundle, file)).mode & 0o777, /\.(?:command|sh)$/u.test(file) ? 0o755 : 0o644);
  }
  const launcher = join(bundle, "calendar-qa/Start Calendar QA.command");
  const verified = spawnSync("sh", [launcher, "--verify-only"], { encoding: "utf8", env: { PATH: "/usr/bin:/bin", HOME: setup.root } });
  assert.ifError(verified.error);
  assert.equal(verified.status, 0, verified.stderr);
  assert.match(verified.stdout, /version.*3/u);
  for (const entry of ["Prepare N09A.command", "Prepare N09B.command"]) {
    const prepared = spawnSync("sh", [join(bundle, "calendar-qa", entry), "--verify-only"], {
      encoding: "utf8", env: { PATH: "/usr/bin:/bin", HOME: setup.root },
    });
    assert.equal(prepared.status, 0, prepared.stderr);
    assert.match(prepared.stdout, /version.*3/u);
  }
  assert.equal(existsSync(join(setup.root, "Library")), false, "verification must not create QA state");
  writeFileSync(join(bundle, "calendar-qa/fixtures/scope-b.ics"), "tampered");
  const rejected = spawnSync("sh", [launcher, "--verify-only"], { encoding: "utf8" });
  assert.notEqual(rejected.status, 0, "tampered files must block helper execution");
  const guide = readFileSync(join(bundle, "INSTALL.md"), "utf8");
  assert.ok(guide.includes(setup.sourceCommit), "The generated instructions must identify the packaged source");
  assert.match(guide, /ad hoc signed, not Apple notarized/u);
  assert.match(guide, /Command Line Tools\nare not needed/u);
  assert.match(guide, /Check helper/u);
  assert.match(guide, /19 inner checksums/u);
  assert.equal(readFileSync(join(bundle, "calendar-qa/calendar-retest-zh.md"), "utf8"), readFileSync("docs/calendar-retest-zh.md", "utf8"));
  assert.doesNotMatch(guide, /xattr -|spctl --|sudo/u);
  assert.equal(readFileSync(join(bundle, "LICENSE"), "utf8"), "Synthetic packaging test license\n");
});

test("a newly paired plugin and helper use the same source instead of instructions to retain an older plugin", (t) => {
  const setup = fixture(t);
  packageHelper({ ...setup, environment: { ...environment, GITHUB_SHA: setup.sourceCommit } });
  const unpacked = join(setup.root, "paired");
  mkdirSync(unpacked);
  execFileSync("tar", ["-xzf", join(setup.outputDir, archiveName), "-C", unpacked]);
  const guide = readFileSync(join(unpacked, "omd-calendar-helper/INSTALL.md"), "utf8");
  assert.match(guide, /plugin candidate and helper use the same source_commit/u);
  assert.doesNotMatch(guide, /a different identity|a different candidate|do not replace the accepted plugin/iu);
});

test("Calendar setup guides compare package metadata without pinning an earlier candidate", () => {
  const download = readFileSync("docs/calendar-helper-download.md", "utf8");
  assert.doesNotMatch(download, /\b[a-f0-9]{40}\b|\/actions\/runs\/\d+/iu);
  assert.match(readFileSync("README.md", "utf8"), /docs\/home-reference\.md#apple-calendar-setup/u);
  assert.match(readFileSync("README.zh-CN.md", "utf8"), /docs\/home-reference\.zh-CN\.md#apple-日历设置/u);
  for (const file of ["docs/home-reference.md", "docs/home-reference.zh-CN.md", "docs/first-install-beta.md", "docs/getting-started-mac.md", "docs/getting-started-mac.en.md"]) {
    const paragraph = readFileSync(file, "utf8").split(/\n\s*\n/u).find(text => text.includes("calendar-helper-download.md"));
    assert.ok(paragraph, file);
    assert.match(paragraph, /source_commit/u, file);
    assert.doesNotMatch(paragraph, /\b[a-f0-9]{40}\b/iu, file);
  }
});

test("packaging rejects nonexecutable and symlinked helpers and unknown workflow identity", (t) => {
  const setup = fixture(t);
  const fs = createRequire(import.meta.url)("node:fs") as typeof import("node:fs");
  const original = fs.lstatSync;
  t.mock.method(fs, "lstatSync", ((...args: Parameters<typeof fs.lstatSync>) => {
    const info = original(...args);
    if (info && String(args[0]) === setup.binaryPath) info.mode = Number(info.mode) & ~0o111;
    return info;
  }) as typeof fs.lstatSync);
  syncBuiltinESMExports();
  try {
    assert.throws(() => packageHelper({ ...setup, environment }), /regular executable/u);
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
  const link = join(setup.root, "helper-link");
  symlinkSync(setup.binaryPath, link);
  assert.throws(() => packageHelper({ ...setup, binaryPath: link, environment }), /regular executable/u);
  assert.throws(() => packageHelper({ ...setup, environment: { ...environment, GITHUB_SHA: "main" } }), /Workflow source commit/u);
  assert.throws(() => packageHelper({ ...setup, environment: { ...environment, GITHUB_RUN_ID: "" } }), /workflow run identity/u);
  assert.equal(existsSync(setup.outputDir), false);
});

test("packaging will not mix output artifacts or accept incompatible helper protocols", (t) => {
  const setup = fixture(t);
  mkdirSync(setup.outputDir);
  writeFileSync(join(setup.outputDir, "old-build"), "preserve me");
  assert.throws(() => packageHelper({ ...setup, environment }), /must be empty/u);
  assert.equal(readFileSync(join(setup.outputDir, "old-build"), "utf8"), "preserve me");
  writeFileSync(join(setup.sourceDir, "eventkit-helper/Sources/omd-eventkit/main.swift"),
    "struct VersionResponse: Encodable { let ok = true; let version = 4 }\n");
  setup.git("add", ".");
  setup.git("-c", "core.hooksPath=/dev/null", "-c", "user.name=Packaging Test", "-c", "user.email=packaging@example.invalid", "commit", "--quiet", "--no-gpg-sign", "-m", "Exercise incompatible helper protocol fixture");
  const sourceCommit = setup.git("rev-parse", "HEAD");
  assert.throws(() => packageHelper({ ...setup, sourceCommit, environment }), /requires Calendar helper protocol 3/u);
});

test("packaging CLI rejects missing arguments before starting a build", () => {
  const result = spawnSync(process.execPath, [resolve("scripts/package-calendar-helper.mjs")], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Usage:/u);
});

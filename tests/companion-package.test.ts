import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { packageCompanion, validateCompanionBinary } from "../scripts/package-companion.mjs";

const capabilities = { ok: true, version: 3, companionVersion: "1.0.0", calendarSafetyContract: 1, scopedExistingUpdates: true };

function fixture(t: { after: (callback: () => void) => void }) {
  const root = mkdtempSync(join(tmpdir(), "omd-companion-package-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const sourceDir = join(root, "source");
  mkdirSync(sourceDir);
  writeFileSync(join(sourceDir, "LICENSE"), "Synthetic license\n");
  const git = (...args: string[]) => execFileSync("git", ["-C", sourceDir, ...args], { encoding: "utf8" }).trim();
  git("init", "--quiet"); git("add", ".");
  git("-c", "core.hooksPath=/dev/null", "-c", "user.name=Companion Test", "-c", "user.email=companion@example.invalid", "commit", "--quiet", "--no-gpg-sign", "-m", "Prepare isolated fixture");
  const binaryPath = join(root, "omd-eventkit");
  writeFileSync(binaryPath, "synthetic universal binary\n"); chmodSync(binaryPath, 0o755);
  const calls: { command: string; args: string[] }[] = [];
  const run = (command: string, args: string[]) => {
    calls.push({ command, args });
    return command === binaryPath ? JSON.stringify(capabilities) : "";
  };
  return { root, sourceDir, sourceCommit: git("rev-parse", "HEAD"), binaryPath, outputDir: join(root, "output"), run, calls };
}

test("Companion validates universal signing and safety capabilities before preparing an archive", (t) => {
  const setup = fixture(t);
  validateCompanionBinary(setup.binaryPath, setup.run);
  assert.deepEqual(setup.calls.map(call => call.args), [
    [setup.binaryPath, "-verify_arch", "arm64", "x86_64"],
    ["--verify", "--strict", setup.binaryPath],
    ["version", "--capabilities"],
  ]);
  assert.throws(() => validateCompanionBinary(setup.binaryPath, (command: string) => command === setup.binaryPath ? JSON.stringify({ ok: true, version: 3 }) : ""), /safety/u);
});

test("the public package preserves executable permissions and excludes QA material", (t) => {
  const setup = fixture(t);
  const info = packageCompanion(setup);
  assert.equal(info.source_commit, setup.sourceCommit);
  assert.equal(info.calendar_safety_contract, 1);
  assert.equal(info.helper_sha256, createHash("sha256").update(readFileSync(setup.binaryPath)).digest("hex"));
  assert.equal(info.notarized, false);
  const archive = join(setup.outputDir, "OMD-Companion-macOS.zip");
  const files = execFileSync("unzip", ["-Z1", archive], { encoding: "utf8" });
  for (const file of ["omd-eventkit", "companion.json", "Install OMD Companion.command", "LICENSE", "README.md", "SHA256SUMS"]) assert.ok(files.includes(`OMD Companion/${file}`));
  assert.doesNotMatch(files, /calendar-qa|N09|\.ics|private|build-info/u);
  const extracted = join(setup.root, "extracted");
  execFileSync("unzip", ["-q", archive, "-d", extracted]);
  assert.equal(readFileSync(join(extracted, "OMD Companion", "companion.json"), "utf8"), JSON.stringify({
    schema_version: 1, companion_version: "1.0.0", helper_protocol_version: 3,
    calendar_safety_contract: 1, helper_sha256: info.helper_sha256,
    source_commit: setup.sourceCommit, minimum_macos_version: "14.0", architectures: ["arm64", "x86_64"],
  }, null, 2) + "\n");
  const checksums = readFileSync(join(extracted, "OMD Companion", "SHA256SUMS"), "utf8");
  assert.equal(checksums.trim().split("\n").length, 5);
  assert.match(readFileSync(join(setup.outputDir, "SHA256SUMS"), "utf8"), /^[0-9a-f]{64}  OMD-Companion-macOS\.zip\n$/u);
});

test("packaging rejects symlink binaries and uncommitted source identities before output", (t) => {
  const setup = fixture(t);
  const link = join(setup.root, "helper-link"); symlinkSync(setup.binaryPath, link);
  assert.throws(() => packageCompanion({ ...setup, binaryPath: link }), /regular executable/u);
  assert.equal(existsSync(setup.outputDir), false);
  writeFileSync(join(setup.sourceDir, "untracked-private.txt"), "must not package");
  assert.throws(() => packageCompanion(setup), /untracked/u);
  assert.equal(existsSync(setup.outputDir), false);
});

test("native capability metadata stays permission-free and bare version remains compatible", () => {
  const source = readFileSync("eventkit-helper/Sources/omd-eventkit/main.swift", "utf8");
  assert.match(source, /let companionVersion: String\?/u);
  assert.match(source, /let calendarSafetyContract: Int\?/u);
  const versionHandler = source.slice(source.indexOf('if command == "version"'), source.indexOf("let store = EKEventStore()"));
  assert.match(versionHandler, /\? "1\.0\.0" : nil/u);
  assert.match(versionHandler, /\? 1 : nil/u);
  assert.doesNotMatch(versionHandler, /requestFullAccess|upsertEvent|deleteEvent/u);
});

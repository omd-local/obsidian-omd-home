import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { packageCompanion, validateCompanionBinary } from "../scripts/package-companion.mjs";
import { zipEntries } from "./helpers/archive-entries.ts";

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
    [setup.binaryPath, "-verify_arch", "arm64"],
    [setup.binaryPath, "-verify_arch", "x86_64"],
    ["--verify", "--strict", setup.binaryPath],
    ["version", "--capabilities"],
  ]);
  assert.throws(() => validateCompanionBinary(setup.binaryPath, (command: string) => command === setup.binaryPath ? JSON.stringify({ ok: true, version: 3 }) : ""), /safety/u);
});

for (const architecture of ["arm64", "x86_64"]) {
  test(`Companion rejects a failed ${architecture} verification before signing or capability checks`, (t) => {
    const setup = fixture(t);
    const calls: { command: string; args: string[] }[] = [];
    const run = (command: string, args: string[]) => {
      calls.push({ command, args });
      if (command === "/usr/bin/lipo" && args.includes(architecture)) throw new Error(`Missing ${architecture}`);
      return command === setup.binaryPath ? JSON.stringify(capabilities) : "";
    };
    assert.throws(() => validateCompanionBinary(setup.binaryPath, run), new RegExp(`Missing ${architecture}`, "u"));
    const checked = architecture === "arm64" ? ["arm64"] : ["arm64", "x86_64"];
    assert.deepEqual(calls, checked.map(value => ({ command: "/usr/bin/lipo", args: [setup.binaryPath, "-verify_arch", value] })));
    assert.equal(existsSync(setup.outputDir), false);
  });
}

test("Companion packaging preserves public archive metadata on macOS and rejects unsupported platforms", (t) => {
  const setup = fixture(t);
  if (process.platform !== "darwin") {
    assert.throws(() => packageCompanion(setup), /macOS.*BSD tar/u);
    assert.equal(existsSync(setup.outputDir), false);
    t.diagnostic("The ZIP writer requires macOS BSD tar; the macOS CI job verifies the positive archive contract.");
    return;
  }
  const info = packageCompanion(setup);
  assert.equal(info.source_commit, setup.sourceCommit);
  assert.equal(info.calendar_safety_contract, 1);
  assert.equal(info.helper_sha256, createHash("sha256").update(readFileSync(setup.binaryPath)).digest("hex"));
  assert.equal(info.notarized, false);
  const archive = join(setup.outputDir, "OMD-Companion-macOS.zip");
  const entries = zipEntries(readFileSync(archive));
  assert.equal(new Set(entries.map(entry => entry.name)).size, entries.length);
  assert.deepEqual(entries.map(entry => entry.name).sort(), [
    "OMD Companion/", "OMD Companion/omd-eventkit", "OMD Companion/companion.json",
    "OMD Companion/Install OMD Companion.command", "OMD Companion/LICENSE", "OMD Companion/README.md", "OMD Companion/SHA256SUMS",
  ].sort());
  for (const entry of entries) {
    assert.equal(entry.system, 3, entry.name);
    assert.equal(entry.mode, entry.name.endsWith("/") || /(?:\/omd-eventkit|\.command)$/u.test(entry.name) ? 0o755 : 0o644, entry.name);
  }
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
  for (const line of checksums.trim().split("\n")) {
    const [expected, file] = line.split("  ");
    assert.equal(createHash("sha256").update(readFileSync(join(extracted, "OMD Companion", file!))).digest("hex"), expected);
  }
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

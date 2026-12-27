import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";

const installer = resolve("scripts/companion/Install OMD Companion.command");
const macOS = process.platform === "darwin";
const hash = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");

function refreshChecksums(bundle: string) {
  const files = ["omd-eventkit", "companion.json", "Install OMD Companion.command", "LICENSE", "README.md"];
  writeFileSync(join(bundle, "SHA256SUMS"), files.map(file => `${hash(join(bundle, file))}  ${file}\n`).join(""));
}

function fixture(t: { after: (callback: () => void) => void }) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "omd-companion-install-test-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const bundle = join(root, "OMD Companion");
  mkdirSync(bundle);
  const binary = join(bundle, "omd-eventkit");
  writeFileSync(binary, '#!/bin/sh\n[ "$1" = version ] && [ "$2" = --capabilities ] || exit 90\nprintf \'{"ok":true,"version":3,"companionVersion":"1.0.0","calendarSafetyContract":1,"scopedExistingUpdates":true}\\n\'\n');
  chmodSync(binary, 0o755);
  const manifest = { schema_version: 1, companion_version: "1.0.0", helper_protocol_version: 3, calendar_safety_contract: 1, helper_sha256: hash(binary), source_commit: "a".repeat(40), minimum_macos_version: "14.0", architectures: ["arm64", "x86_64"] };
  writeFileSync(join(bundle, "companion.json"), JSON.stringify(manifest));
  writeFileSync(join(bundle, "LICENSE"), "Synthetic test license\n");
  writeFileSync(join(bundle, "README.md"), "Synthetic installer test guide\n");
  writeFileSync(join(bundle, "Install OMD Companion.command"), readFileSync(installer));
  chmodSync(join(bundle, "Install OMD Companion.command"), 0o755);
  refreshChecksums(bundle);
  return { root, bundle, binary, manifest, destination: join(root, "private home", "Library", "Application Support", "OMD Home", "Companion") };
}

function run(setup: ReturnType<typeof fixture>, ...args: string[]) {
  return spawnSync("/bin/bash", [join(setup.bundle, "Install OMD Companion.command"), ...args], { encoding: "utf8", timeout: 15_000 });
}

function executable(path: string, source: string) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, source); chmodSync(path, 0o755);
  return path;
}

const compatibleOmd = '#!/bin/sh\n[ "$1" = capabilities ] && [ "$2" = --json ] || exit 91\nprintf \'{"protocol_version":1,"enrich_note":{"supported":true,"schema_versions":[1]}}\\n\'\n';

test("the external installer never changes Calendar, vault contents or macOS security policy", () => {
  const source = readFileSync(installer, "utf8");
  assert.doesNotMatch(source, /\b(?:sudo|xattr|spctl|osascript|swift|python3?|node)\b/u);
  assert.doesNotMatch(source, /(?:curl|wget)\b/u);
  assert.match(source, /version --capabilities/u);
  assert.match(source, /--calendar-only/u);
  assert.match(source, /--capture/u);
});

test("Calendar-only installs offline without touching Capture and repeats without replacing files", { skip: !macOS }, (t) => {
  const setup = fixture(t);
  const first = run(setup, "--calendar-only", "--destination", setup.destination);
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /Calendar component ready/u);
  assert.match(first.stdout, /Capture was not installed/u);
  assert.equal(hash(join(setup.destination, "omd-eventkit")), setup.manifest.helper_sha256);
  const before = statSync(join(setup.destination, "omd-eventkit")).mtimeMs;
  const again = run(setup, "--calendar-only", "--destination", setup.destination);
  assert.equal(again.status, 0, again.stderr);
  assert.match(again.stdout, /already installed/u);
  assert.equal(statSync(join(setup.destination, "omd-eventkit")).mtimeMs, before);
});

test("verification performs no installation and tampered bytes fail before the helper can run", { skip: !macOS }, (t) => {
  const setup = fixture(t);
  const verify = run(setup, "--verify-only", "--destination", setup.destination);
  assert.equal(verify.status, 0, verify.stderr);
  assert.equal(existsSync(setup.destination), false);
  writeFileSync(setup.binary, "#!/bin/sh\nexit 99\n");
  const changed = run(setup, "--calendar-only", "--destination", setup.destination);
  assert.notEqual(changed.status, 0);
  assert.match(changed.stderr, /checksum/u);
  assert.equal(existsSync(setup.destination), false);
});

test("old safety metadata and symlink destinations are rejected before changing an installation", { skip: !macOS }, (t) => {
  const setup = fixture(t);
  mkdirSync(dirname(setup.destination), { recursive: true });
  const other = join(setup.root, "do-not-change");
  mkdirSync(other);
  writeFileSync(join(other, "marker"), "keep");
  symlinkSync(other, setup.destination);
  const redirected = run(setup, "--calendar-only", "--destination", setup.destination);
  assert.notEqual(redirected.status, 0);
  assert.equal(readFileSync(join(other, "marker"), "utf8"), "keep");
  unlinkSync(setup.destination);
  writeFileSync(join(setup.bundle, "companion.json"), JSON.stringify({ ...setup.manifest, calendar_safety_contract: 0 }));
  refreshChecksums(setup.bundle);
  const old = run(setup, "--calendar-only", "--destination", setup.destination);
  assert.notEqual(old.status, 0);
  assert.equal(existsSync(setup.destination), false);
});

test("Capture is opt-in and reuses a compatible existing OMD without invoking Homebrew", { skip: !macOS }, (t) => {
  const setup = fixture(t);
  const omd = executable(join(setup.root, "existing OMD", "omd"), compatibleOmd);
  const brew = executable(join(setup.root, "brew"), "#!/bin/sh\nexit 95\n");
  const result = run(setup, "--capture", "--destination", setup.destination, "--omd-executable", omd, "--brew-executable", brew);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Existing compatible OMD found/u);
  assert.match(result.stdout, /Calendar component ready/u);
});

test("Capture with missing Homebrew stops before replacing an existing Calendar installation", { skip: !macOS }, (t) => {
  const setup = fixture(t);
  const installed = run(setup, "--calendar-only", "--destination", setup.destination);
  assert.equal(installed.status, 0, installed.stderr);
  const before = statSync(join(setup.destination, "omd-eventkit")).mtimeMs;
  const result = run(setup, "--capture", "--destination", setup.destination,
    "--omd-executable", join(setup.root, "no omd"), "--brew-executable", join(setup.root, "no brew"));
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Homebrew first/u);
  assert.match(result.stderr, /Calendar only/u);
  assert.equal(statSync(join(setup.destination, "omd-eventkit")).mtimeMs, before);
});

test("an explicitly chosen Capture installation uses the external package manager once", { skip: !macOS }, (t) => {
  const setup = fixture(t);
  const tools = join(setup.root, "external tools");
  const omd = executable(join(tools, "omd"), '#!/bin/sh\nexit 1\n');
  const source = join(setup.root, "compatible engine");
  writeFileSync(source, compatibleOmd);
  const quote = (value: string) => "'" + value.replaceAll("'", "'\\''") + "'";
  const log = join(setup.root, "brew-log");
  const brew = executable(join(tools, "brew"), `#!/bin/sh\n[ "$1" = install ] && [ "$2" = omd-local/omd/omd ] || exit 94\nprintf 'called once\\n' >> ${quote(log)}\n/bin/cp ${quote(source)} ${quote(omd)}\n/bin/chmod 755 ${quote(omd)}\n`);
  const result = run(setup, "--capture", "--destination", setup.destination, "--omd-executable", omd, "--brew-executable", brew);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(log, "utf8"), "called once\n");
  assert.match(result.stdout, /Calendar component ready/u);
});

test("a failed staged component leaves the previous installation unchanged", { skip: !macOS }, (t) => {
  const setup = fixture(t);
  assert.equal(run(setup, "--calendar-only", "--destination", setup.destination).status, 0);
  const before = readFileSync(join(setup.destination, "omd-eventkit"));
  const helper = readFileSync(setup.binary, "utf8").replace('#!/bin/sh\n', '#!/bin/sh\ncase "$0" in *.companion-install.*) exit 96 ;; esac\n');
  writeFileSync(setup.binary, helper);
  writeFileSync(join(setup.bundle, "companion.json"), JSON.stringify({ ...setup.manifest, helper_sha256: hash(setup.binary) }));
  refreshChecksums(setup.bundle);
  // Make the old install incompatible without changing its executable or note data.
  writeFileSync(join(setup.destination, "companion.json"), "{}");
  const result = run(setup, "--calendar-only", "--destination", setup.destination);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /previous installation was kept/u);
  assert.deepEqual(readFileSync(join(setup.destination, "omd-eventkit")), before);
});

test("modified launcher and checksum path traversal stop before any installation", { skip: !macOS }, (t) => {
  const setup = fixture(t);
  const launcher = join(setup.bundle, "Install OMD Companion.command");
  writeFileSync(launcher, readFileSync(launcher, "utf8") + "\nprintf 'modified launcher must never reach here'\n");
  const tampered = run(setup, "--calendar-only", "--destination", setup.destination);
  assert.notEqual(tampered.status, 0);
  assert.match(tampered.stderr, /package checksum/u);
  assert.equal(existsSync(setup.destination), false);
  refreshChecksums(setup.bundle);
  writeFileSync(join(setup.bundle, "SHA256SUMS"), `${"a".repeat(64)}  ../outside-private-file\n`);
  const traversed = run(setup, "--calendar-only", "--destination", setup.destination);
  assert.notEqual(traversed.status, 0);
  assert.match(traversed.stderr, /package checksum/u);
  assert.equal(existsSync(setup.destination), false);
});

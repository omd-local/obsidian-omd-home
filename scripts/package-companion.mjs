#!/usr/bin/env node
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validateSourceIdentity } from "./package-calendar-helper.mjs";
import { reviewedTar } from "./package-archive.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ARCHIVE = "OMD-Companion-macOS.zip";
const VERSION = "1.0.0";

function run(command, args) {
  return execFileSync(command, args, { encoding: "utf8", timeout: 30_000, maxBuffer: 65_536 }).trim();
}

function sha256(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

export function validateCompanionBinary(binaryPath, execute = run) {
  const file = lstatSync(binaryPath);
  if (!file.isFile() || file.isSymbolicLink() || !(file.mode & 0o111) || file.size > 100 * 1024 * 1024) {
    throw new Error("Companion requires a regular executable file, not a symlink.");
  }
  for (const architecture of ["arm64", "x86_64"]) {
    execute("/usr/bin/lipo", [binaryPath, "-verify_arch", architecture]);
  }
  execute("/usr/bin/codesign", ["--verify", "--strict", binaryPath]);
  const capabilities = JSON.parse(execute(binaryPath, ["version", "--capabilities"]));
  if (capabilities.ok !== true || capabilities.version !== 3 || capabilities.companionVersion !== VERSION
    || capabilities.calendarSafetyContract !== 1 || capabilities.scopedExistingUpdates !== true) {
    throw new Error("The helper does not support the required Companion release and Calendar safety contract.");
  }
}

function readme(info) {
  return `# OMD Companion ${VERSION}

For macOS 14 or later, Apple silicon and Intel. Open **Install OMD Companion.command**.
Choose **Calendar only** (the default) for the lightweight, offline installation.
No developer tools, Homebrew, Capture tools or AI models are needed for Calendar.
If compatible components are already installed, the installer skips them.

Choose **Capture + Calendar** only if you also want URL and file capture. The
installer reuses compatible OMD, or uses your existing Homebrew installation to
install OMD and its Capture dependencies. Homebrew must already be installed;
follow https://brew.sh if that optional installation is needed. AI model weights
are never installed by this package.

After installation, return to **Settings → OMD Home → Calendar**. If the
component still appears missing, choose **Check setup**. When it is ready,
choose **Connect Apple Calendar**, allow access if macOS asks, then select your calendars. The installer
does not request Calendar access, run Sync, or modify your vault or settings.
For Capture, choose **Check OMD connection** in OMD Home after installation.

Installed Calendar component: **~/Library/Application Support/OMD Home/Companion**.
OMD Home discovers it automatically; leave the advanced Helper override empty.
An explicit override remains in effect until you choose Use automatic in settings.

## Verification and recovery

The installer verifies the bundled checksum, release and safety capabilities
before writing. It installs into a staging folder first and keeps a previous
component in a sibling .companion-previous folder when replacing it. If an
installation fails, stop and read the message; do not change Calendar event
notes, pending sync state or old QA wrappers. Re-run a freshly downloaded package
after resolving the reported problem. Do not disable macOS security protections.

This build's helper is ad-hoc signed; the installer is unsigned and Apple has
not notarized this package. macOS may prevent it from opening. If blocked, stop
and follow your organization's policy or wait for a signed release. This is not
a promise of a frictionless first launch on a clean Mac.

Source: ${info.source_commit}
Companion: ${VERSION}; helper protocol: 3; Calendar safety contract: 1.
Only public runtime components are included. QA wrappers, calendars and private
acceptance evidence are excluded.
`;
}

export function packageCompanion({ sourceDir, sourceCommit, binaryPath, outputDir, environment = process.env, run: execute = run }) {
  validateSourceIdentity(sourceDir, sourceCommit);
  if (existsSync(outputDir) && (lstatSync(outputDir).isSymbolicLink() || !lstatSync(outputDir).isDirectory() || readdirSync(outputDir).length > 0)) {
    throw new Error("Companion output must be an empty directory so unrelated files cannot enter an artifact.");
  }
  validateCompanionBinary(binaryPath, execute);
  if (process.platform !== "darwin") throw new Error("Package Companion on macOS with its BSD tar ZIP writer.");
  const manifest = {
    schema_version: 1,
    companion_version: VERSION,
    helper_protocol_version: 3,
    calendar_safety_contract: 1,
    helper_sha256: sha256(binaryPath),
    source_commit: sourceCommit,
    minimum_macos_version: "14.0",
    architectures: ["arm64", "x86_64"],
  };
  const info = {
    ...manifest,
    workflow_source_commit: environment.GITHUB_SHA || sourceCommit,
    workflow_run_url: environment.GITHUB_RUN_ID
      ? `https://github.com/${environment.GITHUB_REPOSITORY || "omd-local/obsidian-omd-home"}/actions/runs/${environment.GITHUB_RUN_ID}` : undefined,
    helper_signing: "ad-hoc",
    installer_signing: "unsigned",
    notarized: false,
  };
  const staging = mkdtempSync(join(tmpdir(), "omd-companion-package-"));
  try {
    const bundle = join(staging, "OMD Companion");
    mkdirSync(bundle);
    copyFileSync(binaryPath, join(bundle, "omd-eventkit"));
    const installer = join(ROOT, "scripts/companion/Install OMD Companion.command");
    if (!lstatSync(installer).isFile() || lstatSync(installer).isSymbolicLink()) throw new Error("The installer must be a regular source file.");
    copyFileSync(installer, join(bundle, "Install OMD Companion.command"));
    const license = join(sourceDir, "LICENSE");
    if (!lstatSync(license).isFile() || lstatSync(license).isSymbolicLink()) throw new Error("The license must be a regular source file.");
    copyFileSync(license, join(bundle, "LICENSE"));
    writeFileSync(join(bundle, "companion.json"), JSON.stringify(manifest, null, 2) + "\n");
    writeFileSync(join(bundle, "README.md"), readme(info));
    const files = ["omd-eventkit", "companion.json", "Install OMD Companion.command", "LICENSE", "README.md"];
    writeFileSync(join(bundle, "SHA256SUMS"), files.map(file => `${sha256(join(bundle, file))}  ${file}\n`).join(""));
    mkdirSync(outputDir, { recursive: true });
    const archive = resolve(outputDir, ARCHIVE);
    rmSync(archive, { force: true });
    const members = [...files, "SHA256SUMS"].map(file => ({ file,
      mode: file === "omd-eventkit" || file.endsWith(".command") ? "100755" : "100644",
    }));
    // Convert archive-to-archive: extraction onto ExFAT would lose these modes.
    writeFileSync(archive, execFileSync("/usr/bin/tar", ["-cf", "-", "--format=zip", "@-"], {
      input: reviewedTar(bundle, members, "OMD Companion"), timeout: 30_000, maxBuffer: 128 * 1024 * 1024,
    }));
    writeFileSync(join(outputDir, "SHA256SUMS"), `${sha256(archive)}  ${ARCHIVE}\n`);
    writeFileSync(join(outputDir, "build-info.json"), JSON.stringify(info, null, 2) + "\n");
    return info;
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [sourceDir, sourceCommit, binaryPath, outputDir] = process.argv.slice(2);
  if (!sourceDir || !sourceCommit || !binaryPath || !outputDir) {
    throw new Error("Usage: node scripts/package-companion.mjs SOURCE_DIR SOURCE_COMMIT UNIVERSAL_HELPER OUTPUT_DIR");
  }
  packageCompanion({ sourceDir: resolve(sourceDir), sourceCommit, binaryPath: resolve(binaryPath), outputDir: resolve(outputDir) });
}

#!/usr/bin/env node
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { chmodSync, copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { isAppleDoubleSidecar, reviewedTar } from "./package-archive.mjs";

const ARCHIVE = "omd-calendar-helper-macos-universal.tar.gz";
const PACKAGING_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE_FILES = [
  "eventkit-helper/Sources/omd-eventkit/main.swift",
  "eventkit-helper/Package.swift",
  "eventkit-helper/Info.plist",
  "eventkit-helper/omd-eventkit.entitlements",
];

function run(command, args, options = {}) {
  return execFileSync(command, args, {
    encoding: "utf8",
    timeout: 600_000,
    maxBuffer: 4 * 1024 * 1024,
    ...options,
  })?.trim() ?? "";
}

function requireCommit(value, label) {
  if (typeof value !== "string" || value.length !== 40 || !/^[a-f0-9]{40}$/u.test(value)) {
    throw new Error(`${label} must be a full, lowercase 40-character commit SHA.`);
  }
  return value;
}

export function validateSourceIdentity(sourceDir, expectedCommit) {
  requireCommit(expectedCommit, "Source commit");
  const actual = run("git", ["-C", sourceDir, "rev-parse", "HEAD"]);
  if (actual !== expectedCommit) throw new Error(`Source checkout is ${actual}; expected ${expectedCommit}.`);
  const changes = run("git", ["-C", sourceDir, "status", "--porcelain", "--untracked-files=all"]);
  if (changes) throw new Error("Source checkout has tracked changes or untracked files; build the unchanged commit.");
  return actual;
}

function sha256(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

// Copy only reviewed synthetic tooling. Runtime records must never enter public artifacts.
function qaKitFiles() {
  const root = join(PACKAGING_ROOT, "scripts/calendar-qa-kit");
  const files = [];
  function visit(directory) {
    for (const name of readdirSync(directory)) {
      const path = join(directory, name);
      const info = lstatSync(path);
      const file = relative(root, path).replaceAll("\\", "/");
      if (info.isSymbolicLink()) throw new Error(`QA kit must not contain symlinks: ${file}`);
      if (isAppleDoubleSidecar(path, info)) continue;
      if (info.isDirectory() && ["tools", "fixtures"].includes(file)) visit(path);
      else if (info.isFile() && /^(?:(?:Start Calendar QA|Prepare N09[AB])\.command|tools\/(?:n05-future|n05-external-snapshot|n09-prepare|calendar-native-drop-response)\.sh|tools\/n08-serve\.py|fixtures\/(?:boundaries|recurrence|future-external|read-only|scope-b)\.ics)$/u.test(file)) {
        files.push({ file: `calendar-qa/${file}`, source: path });
      } else throw new Error(`Unexpected file in the public synthetic QA kit: ${file}`);
    }
  }
  visit(root);
  for (const required of ["Start Calendar QA.command", "Prepare N09A.command", "Prepare N09B.command", "tools/n05-future.sh", "tools/n05-external-snapshot.sh", "tools/n08-serve.py", "tools/n09-prepare.sh", "tools/calendar-native-drop-response.sh", "fixtures/boundaries.ics", "fixtures/recurrence.ics", "fixtures/future-external.ics", "fixtures/read-only.ics", "fixtures/scope-b.ics"]) {
    if (!files.some(entry => entry.file === `calendar-qa/${required}`)) throw new Error(`Missing QA kit file: ${required}`);
  }
  files.push({ file: "calendar-qa/README.md", source: join(PACKAGING_ROOT, "docs/calendar-qa-kit.md") });
  files.push({ file: "calendar-qa/calendar-retest-zh.md", source: join(PACKAGING_ROOT, "docs/calendar-retest-zh.md") });
  return files.sort((a, b) => a.file.localeCompare(b.file));
}

function sourceProtocol(sourceDir) {
  const source = readFileSync(join(sourceDir, SOURCE_FILES[0]), "utf8");
  const response = source.match(/\bstruct\s+VersionResponse\b[^{}]*\{([^{}]*)\}/u)?.[1];
  const version = Number(response?.match(/\blet\s+version\s*=\s*(\d+)\b/u)?.[1]);
  if (version !== 3) throw new Error("This packaging workflow requires Calendar helper protocol 3.");
  return version;
}

function installationGuide(info) {
  const pairing = info.source_commit === info.workflow_source_commit
    ? "The plugin candidate and helper use the same source_commit. Download both test packages from this run and verify that their full source_commit values match."
    : "Keep the already accepted plugin package with this source_commit. The plugin artifact in this helper run comes from another workflow revision and has a different identity; download only the helper artifact.";
  return `# Calendar helper test package / 日历 helper 测试包

This optional helper matches OMD Home ${info.plugin_version}, source commit
\`${info.source_commit}\`, protocol ${info.protocol_version}. Requires macOS 14 or later;
both Apple silicon and Intel are included. Xcode, Swift, and Command Line Tools
are not needed on the test computer.

此可选 helper 对应以上源码提交及协议，支持 macOS 14+ 的 Apple 芯片和 Intel。
测试电脑无需安装 Xcode、Swift 或 Command Line Tools。

## Verify and connect / 校验与连接

1. Download this artifact from the linked GitHub Actions run, unzip its outer ZIP,
   and open Terminal in that directory. Check and extract the inner archive:

   \`\`\`sh
   (
   set -e
   shasum -a 256 -c SHA256SUMS
   tar -xzf ${ARCHIVE}
   cd omd-calendar-helper
   shasum -a 256 -c SHA256SUMS
   cat build-info.json
   )
   \`\`\`

   Expected: one outer and ${Object.keys(info.qa_kit_file_sha256).length + 4} inner checksums are OK. Compare build-info.json's source_commit with
   the matching plugin package before running the helper. ${pairing}
   Then, in the extracted omd-calendar-helper folder, run \`./omd-eventkit version\`.
   The version result is
   \`{"ok":true,"version":${info.protocol_version}}\`.
   If a check fails, stop and download the matching artifact again.
   预期所有校验均为 OK，版本为 ${info.protocol_version}；失败时停止使用并重新下载对应包。

2. Keep this extracted folder in a stable location. In Obsidian, open Settings →
   OMD Home → Calendar → Advanced Calendar helper. Set **Helper override** to the
   absolute path of this folder's \`omd-eventkit\`, then click **Check helper**.
   This is a user-installed optional helper; the plugin does not install or
   update it. Follow the native plan's first-denial step before allowing Calendar
   access, then select only your dedicated test calendar. System Full Access is broader than OMD's selection.

   将解压目录放在稳定位置；在以上设置填入 helper 的绝对路径，点击 Check helper。
   先按原生验收手册完成首次拒绝，再授权并仅勾选测试日历。系统 Full Access 的权限范围大于 OMD 内的日历筛选。

3. Run only the Calendar acceptance cases in your test vault. Follow the native
   plan's first-denial test before allowing Calendar access. To restore, disable
   the plugin and restore the previous helper/settings. Clearing **Helper override**
   falls back to a helper in the plugin folder; it does not disable Calendar sync.
   Remove only test events/calendars; leave personal calendars untouched.
   仅在测试库和测试日历中验收；首次拒绝授权须先按验收手册执行。恢复时先停用插件，
   再恢复原 helper 和设置。清空覆盖路径会回退到插件目录的 helper，并非关闭同步。
   仅删除测试数据，保留个人日历。

## Ready-to-use Calendar QA / 免复制测试工具

After verifying both checksum layers and matching the plugin source, open
\`calendar-qa/calendar-retest-zh.md\` for the current minimum retest, or
\`calendar-qa/README.md\` for the full plan. The same download contains five ready-made synthetic
ICS files, \`calendar-qa/Prepare N09A.command\` and \`calendar-qa/Prepare N09B.command\`.
Double-click the matching N09 entry to create a fresh private session and get
case-specific instructions, current wrapper and real-helper restore paths.
Preparing never saves an event. Copying a path to the clipboard is an explicit choice.
The shared \`calendar-qa/Start Calendar QA.command\` also offers verification,
guarded N05, fresh N09 preparation and the optional read-only server.
No file is imported automatically and no write runs on opening the menu. Complete
initial permission denial/grant in Obsidian before choosing a Calendar test.
Only the advanced tests/server need an existing Python 3.7+ runtime; the launcher
never installs it. Stop if unavailable; do not install developer tools for QA.

同包提供五份合成日历资料、两个独立的 N09A/N09B 双击准备入口、N05 三阶段快照和离线说明。
每次准备生成新目录和当前路径说明，可明确选择复制 wrapper 路径；不会自动创建事件。
完成校验、首次拒绝和授权后，按 README 双击菜单；N05 需要明确确认才写入测试日历，
N09 只准备故障 wrapper，随后在 Obsidian 手动 Save 一次并立即恢复真实 helper。
测试记录仅留在本机私有目录，不会上传。工具来自 workflow/qa_kit_source_commit，
helper 来自 source_commit；两者身份分别记录，插件与 helper 必须对应同一源码提交。

## Signing / 签名状态

This CI test executable is **ad hoc signed, not Apple notarized**. Checksums verify
package integrity; they do not establish Apple Developer ID trust. A clean Mac
may block launch. If macOS blocks it, stop and record the exact message; do not
remove quarantine, disable Gatekeeper, or change system security to complete QA.
A stable public Calendar download still needs its separate distribution review.

这是临时签名、未经 Apple 公证的 CI 测试包。校验通过不代表通过 Apple 公证。
若 macOS 阻止运行，请记录提示并暂停此项，勿移除隔离标记或关闭系统安全保护。

Build identity and source file hashes: \`build-info.json\`.
Workflow: ${info.workflow_run_url}
`;
}

// Called only after the macOS build, signature, architectures, and protocol checks succeed.
export function packageHelper({ sourceDir, sourceCommit, binaryPath, outputDir, environment = process.env }) {
  validateSourceIdentity(sourceDir, sourceCommit);
  const protocolVersion = sourceProtocol(sourceDir);
  const binary = lstatSync(binaryPath);
  if (!binary.isFile() || (binary.mode & 0o111) === 0) throw new Error("Helper must be a regular executable file.");
  const workflowCommit = requireCommit(environment.GITHUB_SHA, "Workflow source commit");
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u.test(environment.GITHUB_REPOSITORY ?? "") ||
      !/^[1-9][0-9]*$/u.test(environment.GITHUB_RUN_ID ?? "")) {
    throw new Error("GitHub repository and workflow run identity are required.");
  }
  const manifest = JSON.parse(readFileSync(join(sourceDir, "manifest.json"), "utf8"));
  const qaFiles = qaKitFiles();
  const info = {
    plugin_version: manifest.version,
    source_commit: sourceCommit,
    workflow_source_commit: workflowCommit,
    workflow_run_url: `https://github.com/${environment.GITHUB_REPOSITORY}/actions/runs/${environment.GITHUB_RUN_ID}`,
    protocol_version: protocolVersion,
    minimum_macos_version: "14.0",
    architectures: ["arm64", "x86_64"],
    signing: "ad-hoc",
    notarized: false,
    executable_sha256: sha256(binaryPath),
    qa_kit_source_commit: workflowCommit,
    qa_kit_file_sha256: Object.fromEntries(qaFiles.map(({ file, source }) => [file, sha256(source)])),
    source_file_sha256: Object.fromEntries(SOURCE_FILES.map(path => [path, sha256(join(sourceDir, path))])),
  };
  mkdirSync(outputDir, { recursive: true });
  if (readdirSync(outputDir).length !== 0) throw new Error("Output directory must be empty to avoid mixing builds.");
  const temporary = mkdtempSync(join(tmpdir(), "omd-calendar-package-"));
  try {
    const bundle = join(temporary, "omd-calendar-helper");
    mkdirSync(bundle);
    copyFileSync(binaryPath, join(bundle, "omd-eventkit"));
    copyFileSync(join(sourceDir, "LICENSE"), join(bundle, "LICENSE"));
    writeFileSync(join(bundle, "build-info.json"), JSON.stringify(info, null, 2) + "\n");
    writeFileSync(join(bundle, "INSTALL.md"), installationGuide(info));
    for (const { file, source } of qaFiles) {
      mkdirSync(dirname(join(bundle, file)), { recursive: true });
      copyFileSync(source, join(bundle, file));
    }
    const files = ["omd-eventkit", "build-info.json", "INSTALL.md", "LICENSE", ...qaFiles.map(({ file }) => file)];
    writeFileSync(join(bundle, "SHA256SUMS"), files.map(file => `${sha256(join(bundle, file))}  ${file}\n`).join(""));
    const archivePath = join(resolve(outputDir), ARCHIVE);
    const members = [...files, "SHA256SUMS"].map(file => ({ file,
      mode: file === "omd-eventkit" || /\.(?:command|sh)$/u.test(file) ? "100755" : "100644",
    }));
    writeFileSync(archivePath, gzipSync(reviewedTar(bundle, members, "omd-calendar-helper")));
    writeFileSync(join(outputDir, "SHA256SUMS"), `${sha256(archivePath)}  ${ARCHIVE}\n`);
    return info;
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

export function buildAndPackage(sourceDir, expectedCommit, outputDir) {
  validateSourceIdentity(sourceDir, expectedCommit);
  sourceProtocol(sourceDir);
  if (process.platform !== "darwin") throw new Error("Compile Calendar helper on a macOS runner.");
  const packageDir = join(sourceDir, "eventkit-helper");
  const scratch = mkdtempSync(join(tmpdir(), "omd-calendar-build-"));
  try {
    const slices = ["arm64", "x86_64"].map(architecture => {
      const args = ["build", "--package-path", packageDir, "--scratch-path", join(scratch, architecture),
        "--configuration", "release", "--triple", `${architecture}-apple-macosx14.0`];
      run("swift", args, { cwd: packageDir, stdio: "inherit" });
      const binDir = run("swift", [...args, "--show-bin-path"], { cwd: packageDir });
      return join(binDir, "omd-eventkit");
    });
    const executable = join(scratch, "omd-eventkit");
    run("/usr/bin/lipo", ["-create", ...slices, "-output", executable]);
    for (const architecture of ["arm64", "x86_64"]) {
      run("/usr/bin/lipo", [executable, "-verify_arch", architecture]);
    }
    chmodSync(executable, 0o755);
    run("/usr/bin/codesign", ["--force", "--sign", "-", "--entitlements", join(packageDir, "omd-eventkit.entitlements"), executable]);
    run("/usr/bin/codesign", ["--verify", "--strict", executable]);
    const version = JSON.parse(run(executable, ["version"]));
    if (version.ok !== true || version.version !== 3) throw new Error("Compiled helper protocol check failed.");
    return packageHelper({ sourceDir, sourceCommit: expectedCommit, binaryPath: executable, outputDir });
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 5) throw new Error("Usage: node scripts/package-calendar-helper.mjs SOURCE_DIR EXPECTED_FULL_SHA OUTPUT_DIR");
    const info = buildAndPackage(resolve(process.argv[2]), process.argv[3], resolve(process.argv[4]));
    console.log(`Packaged Calendar helper protocol ${info.protocol_version} from ${info.source_commit}.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

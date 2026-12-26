#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildAndPackage } from "./package-calendar-helper.mjs";
import { packageCompanion } from "./package-companion.mjs";

// Reuse the audited universal build. Only the public runtime is copied into the
// Companion; synthetic Calendar fixtures and fault wrappers stay in the QA kit.
export function buildCompanion(sourceDir, sourceCommit, outputDir) {
  const scratch = mkdtempSync(join(tmpdir(), "omd-companion-build-"));
  try {
    const qa = join(scratch, "qa");
    buildAndPackage(sourceDir, sourceCommit, qa);
    const unpacked = join(scratch, "runtime");
    mkdirSync(unpacked);
    execFileSync("/usr/bin/tar", ["-xzf", join(qa, "omd-calendar-helper-macos-universal.tar.gz"), "-C", unpacked]);
    return packageCompanion({
      sourceDir,
      sourceCommit,
      binaryPath: join(unpacked, "omd-calendar-helper", "omd-eventkit"),
      outputDir,
    });
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 5) throw new Error("Usage: node scripts/build-companion.mjs SOURCE_DIR SOURCE_COMMIT OUTPUT_DIR");
    buildCompanion(resolve(process.argv[2]), process.argv[3], resolve(process.argv[4]));
    console.log("OMD Companion packaged. No Calendar data was read or changed.");
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

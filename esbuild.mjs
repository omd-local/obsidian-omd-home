import esbuild from "esbuild";
import { existsSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import process from "node:process";

const production = process.argv[2] === "production";
let guideSource = process.env.OMD_BUILD_SOURCE_COMMIT;
if (guideSource === undefined) {
  try {
    if (existsSync(new URL("./.git", import.meta.url))) {
      guideSource = execFileSync("git", ["rev-parse", "HEAD"], { cwd: new URL(".", import.meta.url), encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    } else {
      guideSource = readFileSync(new URL("./.build-source-commit", import.meta.url), "utf8").trim();
    }
  } catch {
    throw new Error("Building a source archive requires OMD_BUILD_SOURCE_COMMIT set to its full source commit when archive metadata is unavailable. A Git checkout or Git-generated source archive detects it automatically.");
  }
}
if (!/^[0-9a-f]{40}$/u.test(guideSource)) {
  throw new Error("The build source commit must be a full lowercase source commit. Set OMD_BUILD_SOURCE_COMMIT when archive metadata is unavailable.");
}
const fullcalendarNotice = readFileSync(new URL("./node_modules/fullcalendar/LICENSE.md", import.meta.url), "utf8").trim();
const preactNotice = readFileSync(new URL("./node_modules/preact/LICENSE", import.meta.url), "utf8").trim();
const thirdPartyNotices = [
  "OMD Home is licensed under the PolyForm Shield License 1.0.0:",
  "https://polyformproject.org/licenses/shield/1.0.0",
  "Required Notice: Copyright 2026 OMD Local contributors.",
  "",
  "Third-party notices for the production OMD Home bundle.",
  "",
  "FullCalendar and Temporal runtime packages:",
  "- fullcalendar",
  "- @fullcalendar/core",
  "- @full-ui/headless-calendar",
  "- temporal-polyfill",
  "- temporal-utils",
  "",
  fullcalendarNotice,
  "",
  "Preact runtime package:",
  "- preact",
  "",
  preactNotice,
].join("\n");
const context = await esbuild.context({
  entryPoints: { main: "src/main.ts", styles: "src/styles.css" },
  bundle: true,
  external: ["obsidian", "electron", "node:*"],
  format: "cjs",
  platform: "browser",
  loader: { ".py": "text" },
  target: "es2022",
  define: { OMD_BUILD_GUIDE_SOURCE: JSON.stringify(guideSource) },
  minify: production,
  banner: production ? { js: `/*!\n${thirdPartyNotices}\n*/` } : undefined,
  legalComments: production ? "eof" : "none",
  sourcemap: production ? false : "inline",
  treeShaking: true,
  outdir: ".",
  entryNames: "[name]",
  logLevel: "info",
});

if (production) {
  await context.rebuild();
  await context.dispose();
} else {
  await context.watch();
}

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import ts from "typescript";
import {
  FIRST_USE_GUIDE_PATH,
  FIRST_USE_GUIDE_TEXT,
  shouldShowFirstUseGuide,
} from "../src/onboarding.ts";

class TestFile {
  readonly path: string;
  readonly content: string;
  constructor(path: string, content = "") {
    this.path = path;
    this.content = content;
  }
}

function onboardingHarness(methodName = "openFirstUseGuide", notices: string[] = []): Record<string, any> {
  const source = ts.createSourceFile(
    "src/main.ts",
    readFileSync(resolve("src/main.ts"), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const method = source.statements
    .flatMap((node) => ts.isClassDeclaration(node) ? [...node.members] : [])
    .find((node) => node.name?.getText(source) === methodName);
  assert.ok(method, `Missing production ${methodName} method`);
  const compiled = ts.transpileModule(
    `class Harness { ${method.getText(source)} }`,
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } },
  ).outputText;
  return new Function(
    "FIRST_USE_GUIDE_PATH",
    "FIRST_USE_GUIDE_TEXT",
    "TFile",
    "Notice",
    "window",
    `${compiled}\nreturn new Harness();`,
  )(FIRST_USE_GUIDE_PATH, FIRST_USE_GUIDE_TEXT, TestFile, class {
    constructor(message: string) { notices.push(message); }
  }, { setTimeout: (callback: () => void) => callback() }) as Record<string, any>;
}

function initialWorkspaceHarness(notices: string[]): Record<string, any> {
  const source = ts.createSourceFile(
    "src/main.ts",
    readFileSync(resolve("src/main.ts"), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const method = source.statements
    .flatMap((node) => ts.isClassDeclaration(node) ? [...node.members] : [])
    .find((node) => node.name?.getText(source) === "openInitialWorkspace");
  assert.ok(method, "Missing production openInitialWorkspace method");
  const compiled = ts.transpileModule(
    `class Harness { ${method.getText(source)} }`,
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } },
  ).outputText;
  const HarnessNotice = class {
    constructor(message: string) { notices.push(message); }
  };
  return new Function(
    "Notice",
    `${compiled}\nreturn new Harness();`,
  )(HarnessNotice) as Record<string, any>;
}

function loadSettingsHarness(): Record<string, any> {
  const source = ts.createSourceFile(
    "src/main.ts",
    readFileSync(resolve("src/main.ts"), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const method = source.statements
    .flatMap((node) => ts.isClassDeclaration(node) ? [...node.members] : [])
    .find((node) => node.name?.getText(source) === "loadSettings");
  assert.ok(method, "Missing production loadSettings method");
  const compiled = ts.transpileModule(
    `class Harness { ${method.getText(source)} }`,
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } },
  ).outputText;
  const normalize = (stored: Record<string, unknown> | null) => ({
    ...(stored ?? {}),
    welcomeGuideShown: typeof stored?.welcomeGuideShown === "boolean" ? stored.welcomeGuideShown : false,
  });
  return new Function(
    "normalizeOmdHomeSettings",
    "shouldShowFirstUseGuide",
    `${compiled}\nreturn new Harness();`,
  )(normalize, shouldShowFirstUseGuide) as Record<string, any>;
}

test("only a genuinely fresh vault receives the first-use guide", () => {
  assert.equal(shouldShowFirstUseGuide(null), true);
  assert.equal(shouldShowFirstUseGuide({}), true);
  assert.equal(shouldShowFirstUseGuide({ welcomeGuideShown: false }), true);
  assert.equal(shouldShowFirstUseGuide({ welcomeGuideShown: true }), false);
  assert.equal(shouldShowFirstUseGuide({ omdExecutable: "omd" }), false);
});

test("an upgrade keeps existing recognition choices and records that onboarding is complete", async () => {
  const stored = {
    captureOcrLanguage: "chi_sim+eng",
    captureAsrLanguage: "zh",
  };
  const plugin = loadSettingsHarness();
  const saved: unknown[] = [];
  Object.assign(plugin, {
    loadData: async () => stored,
    saveData: async (value: unknown) => { saved.push(value); },
    syncLocalAiState: () => {},
    syncHostedAiState: () => {},
  });

  await plugin.loadSettings();

  assert.equal(plugin.settings.captureOcrLanguage, "chi_sim+eng");
  assert.equal(plugin.settings.captureAsrLanguage, "zh");
  assert.equal(plugin.settings.welcomeGuideShown, true);
  assert.equal(saved.length, 1);
  assert.deepEqual(saved[0], plugin.settings);
});

test("initial workspace failures stay bounded and do not prevent the guide attempt", async () => {
  const notices: string[] = [];
  const plugin = initialWorkspaceHarness(notices);
  let guideAttempts = 0;
  Object.assign(plugin, {
    unloaded: false,
    settings: { openOnLaunch: true },
    openHome: async () => { throw new Error("home failed"); },
    openFirstUseGuide: async () => { guideAttempts += 1; throw new Error("guide failed"); },
  });

  await plugin.openInitialWorkspace();

  assert.equal(guideAttempts, 1);
  assert.equal(notices.length, 2);
  assert.match(notices[0]!, /could not open automatically/u);
  assert.match(notices[1]!, /could not open its first-use guide/u);
});

test("the guide relies on Obsidian's inline title and leads to a first capture before optional setup", () => {
  assert.equal(FIRST_USE_GUIDE_PATH, "OMD Home/Welcome to OMD Home.md");
  assert.doesNotMatch(FIRST_USE_GUIDE_TEXT, /^# /mu, "Obsidian already displays the filename as the note title");
  assert.doesNotMatch(FIRST_USE_GUIDE_TEXT, /Welcome to OMD Home/u);
  assert.match(FIRST_USE_GUIDE_TEXT, /\[Open OMD settings\]\(obsidian:\/\/omd-home-settings\)/u);
  assert.match(FIRST_USE_GUIDE_TEXT, /\*\*Detect OMD\*\*.*\*\*Check again\*\*/u);
  assert.match(FIRST_USE_GUIDE_TEXT, /omd --version/u);
  assert.match(FIRST_USE_GUIDE_TEXT, /\*\*Needs attention → Download OMD engine\*\*/u);
  assert.match(FIRST_USE_GUIDE_TEXT, /\*\*Install OMD Companion\*\*.*\*\*Capture \+ Calendar\*\*/u);
  assert.match(FIRST_USE_GUIDE_TEXT, /external installer finishes.*\*\*Check OMD connection\*\*/u);
  assert.doesNotMatch(FIRST_USE_GUIDE_TEXT, /\*\*Copy install command\*\*/u);
  assert.match(FIRST_USE_GUIDE_TEXT, /Windows\/Linux.*#manual-install/u);
  assert.match(FIRST_USE_GUIDE_TEXT, /https:\/\/example\.com\//u);
  assert.match(FIRST_USE_GUIDE_TEXT, /\*\*Polish Markdown\*\*.*\*\*Review links and tags\*\*/u);
  assert.match(FIRST_USE_GUIDE_TEXT, /\*\*OMD Inbox\*\*/u);
  assert.ok(FIRST_USE_GUIDE_TEXT.indexOf("https://example.com/") < FIRST_USE_GUIDE_TEXT.indexOf("## Optional"));
  assert.deepEqual([...FIRST_USE_GUIDE_TEXT.matchAll(/^(\d)\. /gmu)].map((match) => match[1]), ["1", "2", "3", "4"]);
  assert.match(FIRST_USE_GUIDE_TEXT, /\[Open language settings\]\(obsidian:\/\/omd-home-language-settings\)/u);
  assert.doesNotMatch(FIRST_USE_GUIDE_TEXT, /OMD Engine\.app|prebuilt engine package/u);
});

test("the welcome note offers Calendar-only setup without forcing Capture dependencies", () => {
  const calendar = FIRST_USE_GUIDE_TEXT.split("- **Calendar:**")[1]?.split("\n")[0] ?? "";
  assert.match(calendar, /\*\*Calendar only\*\*/u);
  assert.match(calendar, /without Capture dependencies/u);
  assert.match(calendar, /already found.*skip installation/u);
  assert.match(calendar, /\*\*Connect Apple Calendar\*\*/u);
});

test("the welcome note's Mac setup links target existing guide sections", () => {
  const guide = readFileSync(resolve("docs/getting-started-mac.en.md"), "utf8");
  const anchors = new Set([
    ...[...guide.matchAll(/<a id="([^"]+)"/gu)].map((match) => match[1]),
    ...[...guide.matchAll(/^#{1,6} (.+)$/gmu)].map((match) => match[1]!.toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, "").replace(/\s/gu, "-")),
  ]);
  const links = [...FIRST_USE_GUIDE_TEXT.matchAll(/https:\/\/github\.com\/omd-local\/obsidian-omd-home\/blob\/main\/docs\/getting-started-mac\.en\.md#([^)]*)/gu)];
  assert.ok(links.length >= 5);
  for (const [, anchor] of links) assert.ok(anchors.has(anchor), `Missing Mac guide section: ${anchor}`);
});

test("the welcome settings action opens this plugin and focuses Capture after detection", async () => {
  const plugin = onboardingHarness("openOmdSettings");
  const calls: string[] = [];
  Object.assign(plugin, {
    unloaded: false,
    manifest: { id: "omd-home" },
    enrichmentCapability: { status: "unchecked" },
    settingTab: { showCaptureSettings: () => calls.push("capture") },
    app: { setting: { open: () => calls.push("open"), openTabById: (id: string) => calls.push(id) } },
    checkEnrichmentCapability: async () => { calls.push("detect"); },
  });
  await plugin.openOmdSettings();
  assert.deepEqual(calls, ["open", "omd-home", "detect", "capture"]);
  calls.length = 0;
  plugin.enrichmentCapability.status = "ready";
  await plugin.openOmdSettings();
  assert.deepEqual(calls, ["open", "omd-home", "capture"]);
});

test("the settings action provides a manual route when Obsidian's settings API is unavailable", async () => {
  const notices: string[] = [];
  const plugin = onboardingHarness("openOmdSettings", notices);
  Object.assign(plugin, { app: {} });
  await plugin.openOmdSettings();
  assert.deepEqual(notices, ["Open settings → OMD Home. Capture and processing contains the OMD check."]);
});

test("the first-use guide creates and opens once without overwriting an existing note", async () => {
  const plugin = onboardingHarness();
  const files = new Map<string, TestFile>();
  const created: Array<{ path: string; content: string }> = [];
  const viewStates: unknown[] = [];
  let saved = 0;
  Object.assign(plugin, {
    unloaded: false,
    settings: { welcomeGuideShown: false },
    ensureFolder: async () => {},
    saveSettings: async () => { saved += 1; },
    app: {
      vault: {
        getAbstractFileByPath: (path: string) => files.get(path) ?? null,
        create: async (path: string, content: string) => {
          const file = new TestFile(path, content);
          files.set(path, file);
          created.push({ path, content });
          return file;
        },
      },
      workspace: {
        getLeaf: () => ({ setViewState: async (state: unknown) => { viewStates.push(state); } }),
        revealLeaf: async () => {},
      },
    },
  });

  await Promise.all([plugin.openFirstUseGuide(), plugin.openFirstUseGuide()]);
  await plugin.openFirstUseGuide();

  assert.equal(created.length, 1);
  assert.equal(created[0]?.path, FIRST_USE_GUIDE_PATH);
  assert.equal(created[0]?.content, FIRST_USE_GUIDE_TEXT);
  assert.deepEqual(viewStates, [{
    type: "markdown",
    state: { file: FIRST_USE_GUIDE_PATH, mode: "preview" },
    active: true,
  }]);
  assert.equal(plugin.settings.welcomeGuideShown, true);
  assert.equal(saved, 1);

  const existing = onboardingHarness();
  const edited = new TestFile(FIRST_USE_GUIDE_PATH, "user edited content");
  let createCalls = 0;
  Object.assign(existing, {
    unloaded: false,
    settings: { welcomeGuideShown: false },
    ensureFolder: async () => {},
    saveSettings: async () => {},
    app: {
      vault: {
        getAbstractFileByPath: () => edited,
        create: async () => { createCalls += 1; return edited; },
      },
      workspace: {
        getLeaf: () => ({ setViewState: async () => {} }),
        revealLeaf: async () => {},
      },
    },
  });
  await existing.openFirstUseGuide();
  assert.equal(createCalls, 0);
  assert.equal(edited.content, "user edited content");
});

test("a guide leaf established during unload still persists the one-time marker", async () => {
  const plugin = onboardingHarness();
  const guide = new TestFile(FIRST_USE_GUIDE_PATH, FIRST_USE_GUIDE_TEXT);
  let saved = 0;
  let revealed = 0;
  Object.assign(plugin, {
    unloaded: false,
    firstUseGuideOpening: false,
    settings: { welcomeGuideShown: false },
    ensureFolder: async () => {},
    saveSettings: async () => { saved += 1; },
    app: {
      vault: {
        getAbstractFileByPath: () => guide,
        create: async () => guide,
      },
      workspace: {
        getLeaf: () => ({
          setViewState: async () => { plugin.unloaded = true; },
        }),
        revealLeaf: async () => { revealed += 1; },
      },
    },
  });

  await plugin.openFirstUseGuide();

  assert.equal(plugin.settings.welcomeGuideShown, true);
  assert.equal(saved, 1);
  assert.equal(revealed, 0);
});

test("the settings deep link expands and focuses recognition defaults", () => {
  const mainSource = readFileSync(resolve("src/main.ts"), "utf8");
  const settingsSource = readFileSync(resolve("src/settings.ts"), "utf8");
  assert.match(mainSource, /registerObsidianProtocolHandler\("omd-home-language-settings"/u);
  assert.match(mainSource, /registerObsidianProtocolHandler\("omd-home-settings", \(\) => void this\.openOmdSettings\(\)/u);
  assert.match(mainSource, /showRecognitionSettings\(\)/u);
  assert.match(settingsSource, /recognition\.open = this\.recognitionDefaultsExpanded/u);
  assert.match(settingsSource, /querySelector<HTMLSelectElement>\("select"\)\?\.focus\(\)/u);
});

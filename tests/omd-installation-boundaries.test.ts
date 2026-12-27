import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { summarizeProcessingEvents } from "../src/processing-state.ts";
import type { SpawnOptions, SpawnResult } from "../src/omd-bridge.ts";

const clt = "/Library/Developer/CommandLineTools";
const brew = "/opt/homebrew/bin/brew";
const result = (stdout = "", code = 0, stderr = ""): SpawnResult => ({ stdout, code, stderr });
type Scenario = "ready" | "missing" | "bad-selected" | "healthy-xcode" | "license" | "license-xcode" | "permission" | "timeout";

class Element {
  children: Element[] = [];
  buttons: Button[] = [];
  tag = "";
  text = "";
  href = "";
  open = false;
  attr: Record<string, string> = {};
  listeners = new Map<string, () => void>();
  createEl(tag: string, options = {}): Element {
    const child = Object.assign(new Element(), { tag }, options);
    this.children.push(child);
    return child;
  }
  createDiv(options = {}): Element { return this.createEl("div", options); }
  empty(): void { this.children = []; this.buttons = []; }
  setText(value: string): void { this.text = value; }
  addEventListener(name: string, callback: () => void): void { this.listeners.set(name, callback); }
  all(): Element[] { return [this, ...this.children.flatMap((child) => child.all())]; }
  button(label: string): Button {
    const value = this.all().flatMap((child) => child.buttons).find((button) => button.text === label);
    assert.ok(value, `Missing button: ${label}`);
    return value;
  }
}

class Button {
  text = "";
  disabled = false;
  primary = false;
  action: () => unknown = () => {};
  constructor(container?: Element) { container?.buttons.push(this); }
  setButtonText(value: string): this { this.text = value; return this; }
  setDisabled(value: boolean): this { this.disabled = value; return this; }
  setCta(): this { this.primary = true; return this; }
  removeCta(): this { this.primary = false; return this; }
  onClick(action: () => unknown): this { this.action = action; return this; }
}

function harness(initial: Scenario = "ready", engineCheck: () => Promise<boolean> = async () => false) {
  let scenario = initial;
  const calls: { command: string; args: string[]; options: SpawnOptions }[] = [];
  const copied: string[] = [];
  let searches = 0;
  let captures = 0;
  let companionGuides = 0;
  const run = async (command: string, args: string[], options: SpawnOptions): Promise<SpawnResult> => {
    calls.push({ command, args, options });
    if (command === "/bin/test") {
      if (args[1]?.includes("RemovedXcode")) return result("", 1);
      if (scenario === "missing" && args[1]?.startsWith(clt)) return result("", 1);
      return result();
    }
    if (command === "/usr/sbin/pkgutil") return result("version: 27.2.0.0\n", scenario === "missing" ? 1 : 0);
    if (command === "/usr/bin/xcode-select") return result((scenario === "bad-selected"
      ? "/Applications/RemovedXcode.app/Contents/Developer"
      : ["healthy-xcode", "license-xcode"].includes(scenario) ? "/Applications/Xcode.app/Contents/Developer" : clt) + "\n");
    if (command === `${clt}/usr/bin/clang`) return result("Apple clang version 22.0.0\n");
    assert.equal(command, brew);
    if (args[0] === "config") return result("CLT: 27.2\nClang: 22.0.0\nHOMEBREW_GITHUB_API_TOKEN: must-not-leak\n");
    assert.equal(args[0], "doctor");
    if (scenario === "timeout") throw new Error("Process timed out after 8000ms");
    if (scenario === "permission") return result("", 1,
      "Error: Permission denied @ rb_sysopen - /Users/PrivatePerson/Library/Caches/Homebrew/locks/omd\nAuthorization: Bearer sample-secret\nHOMEBREW_GITHUB_API_TOKEN=another-secret\n");
    if (scenario === "bad-selected") return result("", 1, "Error: invalid active developer path\n");
    if (scenario === "license" || scenario === "license-xcode") return result("", 1, "You have not agreed to the Xcode license.\n");
    return result("Your system is ready to brew.\n");
  };
  const source = ts.createSourceFile("modal.ts", readFileSync("src/omd-setup-modal.ts", "utf8"), ts.ScriptTarget.Latest, true);
  const declaration = source.statements.find(ts.isClassDeclaration);
  assert.ok(declaration);
  const compiled = ts.transpileModule(declaration.getText(source).replace("export class", "class"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  const plugin = {
    app: {}, enrichmentCapability: { message: "OMD executable is missing." },
    checkEnrichmentCapability: engineCheck,
    openCaptureModal: () => { captures += 1; },
    openCompanionInstallGuide: () => { companionGuides += 1; },
  };
  const modal = new Function("Modal", "Setting", "findHomebrew", "spawnProcess", "process", "navigator", "OMD_INSTALL_GUIDE_URL", "ButtonComponent",
    compiled + "\nreturn new OmdSetupModal(arguments[8]);")(
    class { contentEl = new Element(); modalEl = { addClass() {} }; setTitle() {} close() { (this as unknown as { onClose(): void }).onClose(); } },
    class {
      private readonly container: Element;
      constructor(container: Element) { this.container = container; }
      setName(): this { return this; }
      addButton(callback: (button: Button) => void): this { callback(new Button(this.container)); return this; }
    },
    async () => { searches += 1; return brew; }, run, { platform: "darwin" },
    { clipboard: { writeText: async (value: string) => { copied.push(value); } } }, "https://example.com/install", Button, plugin,
  );
  return {
    modal, plugin, calls, copied, content: modal.contentEl as Element,
    searches: () => searches, captures: () => captures,
    companionGuides: () => companionGuides,
    scenario: (value: Scenario) => { scenario = value; },
  };
}

async function settle(): Promise<void> {
  for (let i = 0; i < 60; i += 1) await Promise.resolve();
}

async function openHomebrewOptions(h: ReturnType<typeof harness>): Promise<void> {
  const alternatives = h.content.all().find((element) => element.tag === "details"
    && element.children.some((child) => child.tag === "summary" && child.text === "Other install options"));
  assert.ok(alternatives, "manual Homebrew setup must remain available as an explicit alternative");
  alternatives.open = true;
  alternatives.listeners.get("toggle")?.();
  await settle();
}

test("an existing compatible engine bypasses Homebrew, missing CLT and broken Xcode checks", async () => {
  for (const scenario of ["missing", "bad-selected", "license", "license-xcode"] as const) {
    const h = harness(scenario, async () => true);
    h.modal.onOpen();
    await settle();
    assert.equal(h.searches(), 0, scenario);
    assert.deepEqual(h.calls, [], scenario);
    assert.equal(h.content.all().flatMap((element) => element.buttons).some((button) => button.text === "Install OMD Companion"), false);
    await h.content.button("Capture URL or file").action();
    assert.equal(h.captures(), 1, scenario);
  }
});

test("Companion is the primary missing-engine route and opening its guide does not probe or install dependencies", async () => {
  const h = harness("missing");
  h.modal.onOpen();
  await settle();
  assert.equal(h.searches(), 0);
  assert.deepEqual([...h.calls], []);
  const install = h.content.button("Install OMD Companion");
  assert.equal(install.primary, true);
  await install.action();
  assert.equal(h.companionGuides(), 1);
  assert.equal(h.searches(), 0);
  assert.deepEqual([...h.calls], []);
  assert.deepEqual(h.copied, []);
  await openHomebrewOptions(h);
  assert.equal(h.searches(), 1, "Homebrew probes start only after the alternative is opened");
  assert.equal(h.content.button("Copy install command").disabled, true);
  assert.equal(h.calls.some((call) => call.args[0] === "install"), false);
});

test("a stale initial engine result cannot replace a reopened installation flow", async () => {
  let finish!: (value: boolean) => void;
  let checks = 0;
  const h = harness("ready", async () => ++checks === 1 ? await new Promise((resolve) => { finish = resolve; }) : false);
  h.modal.onOpen();
  await settle();
  h.modal.onClose();
  h.modal.onOpen();
  await settle();
  finish(true);
  await settle();
  assert.equal(h.content.all().flatMap((element) => element.buttons).some((button) => button.text === "Capture URL or file"), false);
  assert.equal(h.content.button("Install OMD Companion").disabled, false);
  await openHomebrewOptions(h);
  assert.equal(h.content.button("Copy install command").disabled, false);
});

test("missing CLT remains a prerequisite only for the current Homebrew source route", async () => {
  const h = harness("missing");
  h.modal.onOpen();
  await settle();
  await openHomebrewOptions(h);
  assert.equal(h.content.button("Copy install command").disabled, true);
  const text = h.content.all().map((element) => element.text).join("\n");
  assert.match(text, /full Xcode app is not needed/iu);
  assert.match(text, /Command Line Tools (?:License Agreement|agreement)/iu);
  await h.content.button("Copy repair command").action();
  assert.deepEqual(h.copied, ["xcode-select --install"]);
  assert.equal(h.calls.some((call) => call.args.includes("--install")), false);
});

test("a removed selected Xcode directory has a precise verified-CLT recovery", async () => {
  const h = harness("bad-selected");
  h.modal.onOpen();
  await settle();
  await openHomebrewOptions(h);
  assert.ok(h.content.all().some((element) => element.text === "Select Command Line Tools"));
  assert.equal(h.content.button("Copy install command").disabled, true);
  await h.content.button("Copy repair command").action();
  assert.deepEqual(h.copied, ["sudo xcode-select --switch /Library/Developer/CommandLineTools"]);
  assert.equal(h.calls.some((call) => call.command === "sudo"), false);
  h.scenario("ready");
  await h.content.button("Check tools again").action();
  assert.equal(h.content.button("Copy install command").disabled, false);
});

test("healthy Xcode selections remain valid and no independent Xcode-license doctor check runs", async () => {
  for (const scenario of ["ready", "healthy-xcode"] as const) {
    const h = harness(scenario);
    const value = await h.modal.inspectDeveloperTools(brew);
    assert.equal(value.state, "ready");
    assert.equal(h.calls.some((call) => call.args.includes("check_xcode_license_approved")), false);
  }
});

test("a license failure with working CLT never directs users to reinstall tools or accept Xcode terms", async () => {
  for (const scenario of ["license", "license-xcode"] as const) {
    const h = harness(scenario);
    h.modal.onOpen();
    await settle();
    await openHomebrewOptions(h);
    const text = h.content.all().map((element) => element.text).join("\n");
    assert.doesNotMatch(text, /Open System Settings|\.dmg|xcodebuild -license accept/u);
    assert.match(text, /full Xcode|Xcode (?:license|licen[cs]e)/iu);
    if (scenario === "license") {
      assert.equal(h.content.button("Copy install command").disabled, false);
      assert.equal(h.content.button("Copy install command").primary, false);
    }
  }
});

test("uncertain checks prioritize retry and describe manual copying without claiming tools passed", async () => {
  for (const scenario of ["permission", "timeout"] as const) {
    const h = harness(scenario);
    h.modal.onOpen();
    await settle();
    await openHomebrewOptions(h);
    const text = h.content.all().map((element) => element.text).join("\n");
    assert.doesNotMatch(text, /After the tool check passes|Retry the check before continuing/u);
    assert.match(text, /manual|unverified|not verified/iu);
    assert.equal(h.content.button("Check tools again").primary, true);
    assert.equal(h.content.button("Copy install command").primary, false);
    assert.equal(h.content.button("Copy install command").disabled, false);
    await h.content.button("Copy install command").action();
    assert.deepEqual(h.copied, ["brew install omd-local/omd/omd"]);
  }
});

test("failure diagnostics preserve the command and cause while removing secrets and user identity", async () => {
  const h = harness("permission");
  h.modal.onOpen();
  await settle();
  await openHomebrewOptions(h);
  await h.content.button("Copy diagnostics").action();
  const diagnostics = h.copied[0];
  assert.match(diagnostics, /Permission denied/u);
  assert.match(diagnostics, /doctor/u);
  assert.match(diagnostics, /(?:exit|code).*1/iu);
  assert.doesNotMatch(diagnostics, /PrivatePerson|sample-secret|another-secret|must-not-leak/u);
  assert.ok(h.content.all().some((element) => element.text === diagnostics));
});

test("timed-out probes retain the command and timeout cause in diagnostics", async () => {
  const h = harness("timeout");
  const value = await h.modal.inspectDeveloperTools(brew);
  assert.equal(value.state, "unknown");
  assert.match(value.diagnostics, /doctor/u);
  assert.match(value.diagnostics, /timed out|timeout/iu);
});

test("Home reports engine readiness independently of task idleness, activity and review", () => {
  const source = ts.createSourceFile("home.ts", readFileSync("src/home-view.ts", "utf8"), ts.ScriptTarget.Latest, true);
  const method = source.statements.flatMap((node) => ts.isClassDeclaration(node) ? [...node.members] : [])
    .find((node) => node.name?.getText(source) === "renderWidgetBody");
  assert.ok(method);
  const compiled = ts.transpileModule(`class Harness { ${method.getText(source)} }`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  for (const [phase, active, expected] of [["idle", false, "idle"], ["idle", true, "active"], ["review", false, "awaiting review"], ["applying", false, "applying suggestions"], ["finishing", false, "finishing review"]] as const) {
    const rows = new Map<string, string>();
    const view = new Function("summarizeProcessingEvents", "statusLine", "aiProviderLabel", compiled + "\nreturn new Harness();")(
      summarizeProcessingEvents, (_body: unknown, label: string, value: string) => rows.set(label, value), () => "Local AI",
    );
    view.captureActive = active;
    view.plugin = {
      enrichmentPhase: phase, processingEvents: [], enrichmentCapability: { status: "unavailable" },
      externalCalendars: [], localAiState: { daemonCode: "ready", workflows: {} }, settings: { aiProvider: "ollama" },
    };
    view.renderWidgetBody("status", {});
    assert.equal(rows.get("OMD engine"), "unavailable");
    assert.equal(rows.get("Task"), expected);
    assert.equal(rows.has("OMD"), false);
  }
});

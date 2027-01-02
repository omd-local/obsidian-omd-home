import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { localModelNamesMatch, localModelPullCommand, textModelInstallGuidance } from "../src/local-ai-readiness.ts";
import type { LocalAiRuntimeState, LocalAiWorkflowId } from "../src/ollama-local-types.ts";

class Element {
  children: Element[] = [];
  textContent = "";
  disabled = false;
  attr: Record<string, string> = {};
  events: Record<string, () => unknown> = {};
  tag = "";
  createEl(tag: string, options: { text?: string; attr?: Record<string, string> } = {}): Element {
    const element = new Element();
    element.tag = tag;
    element.textContent = options.text ?? "";
    element.attr = options.attr ?? {};
    this.children.push(element);
    return element;
  }
  createDiv(options = {}): Element { return this.createEl("div", options); }
  createSpan(options = {}): Element { return this.createEl("span", options); }
  addEventListener(event: string, action: () => unknown): void {
    this.events[event] = async () => { action(); await new Promise<void>((resolve) => setImmediate(resolve)); };
  }
  addClass(): void {}
  all(): Element[] { return [this, ...this.children.flatMap((element) => element.all())]; }
  button(label: string): Element {
    const button = this.all().find((item) => item.tag === "button" && item.textContent === label);
    assert.ok(button, "Missing button: " + label);
    return button;
  }
  text(): string { return this.all().map((element) => element.textContent).join("\n"); }
}

function harness(options: { connection?: LocalAiRuntimeState["connectionCode"]; copyFails?: boolean; copy?: () => Promise<void>; busy?: boolean; platform?: string } = {}) {
  const model = "qwen3:4b-instruct";
  const workflows = Object.fromEntries((["qa", "enrichment", "capture"] as LocalAiWorkflowId[]).map((id) => [id, {
    id, label: id, model, enabled: id !== "capture", code: "selected_model_missing", detail: `${model} is missing.`,
  }]));
  const state = {
    connectionCode: options.connection ?? "ready", daemonCode: "selected_model_missing", daemonDetail: `${model} is missing.`,
    workflows, models: [], catalogCheckedAt: 1,
  } as unknown as LocalAiRuntimeState;
  const copied: string[] = [];
  let checks = 0;
  let settingsOpened = 0;
  const plugin = {
    localAiState: state, settings: { ollamaHost: "http://localhost:11434" },
    aiSetupBusy: () => options.busy ?? false, captureFailureForCurrentIssue: () => null,
    checkLocalAiConnection: async () => { checks++; },
    openLocalWritingSettings: () => { settingsOpened++; },
  };
  const source = ts.createSourceFile("home.ts", readFileSync("src/home-view.ts", "utf8"), ts.ScriptTarget.Latest, true);
  const declaration = source.statements.find(ts.isClassDeclaration)!;
  const methods = declaration.members.filter((node) => node.name && ["renderLocalAiAttention", "renderLocalModelInstall"].includes(node.name.getText(source))).map((node) => node.getText(source)).join("\n");
  const compiled = ts.transpileModule(`class Card { constructor(plugin) { this.plugin = plugin; } ${methods} }`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const card = new Function("textModelInstallGuidance", "localModelNamesMatch", "localModelPullCommand", "canOpenOllamaDesktopApp", "formatIssueTime", "process", "navigator", compiled + "\nreturn new Card(arguments[7]);")(
    textModelInstallGuidance, localModelNamesMatch, localModelPullCommand, () => false, () => "29 Nov, 20:18",
    { platform: options.platform ?? "darwin" },
    { clipboard: { writeText: async (command: string) => { if (options.copyFails) throw new Error("Clipboard unavailable"); copied.push(command); await options.copy?.(); } } },
    plugin,
  );
  const render = () => { const body = new Element(); card.renderLocalAiAttention(body); return body; };
  return { plugin, state, copied, render, checks: () => checks, settingsOpened: () => settingsOpened };
}

test("Home explains the exact missing model install once when several workflows share it", () => {
  const h = harness();
  const body = h.render();
  assert.equal(body.all().filter((item) => item.tag === "code").length, 1);
  assert.match(body.text(), /OLLAMA_HOST='http:\/\/localhost:11434' ollama pull qwen3:4b-instruct/u);
  assert.match(body.text(), /Terminal/u);
  assert.match(body.text(), /Check setup after the download finishes/u);
  assert.ok(body.button("Copy install command"));
  assert.ok(body.button("Check setup"));
});

test("Home copies the install command with persistent feedback without claiming a download", async () => {
  const h = harness();
  const body = h.render();
  await body.button("Copy install command").events.click();
  assert.deepEqual(h.copied, ["OLLAMA_HOST='http://localhost:11434' ollama pull qwen3:4b-instruct"]);
  assert.ok(body.button("Copied"));
  assert.ok(body.all().some((item) => item.attr.role === "status" && /copied.+Terminal/u.test(item.textContent)));
  assert.equal(h.state.daemonCode, "selected_model_missing");
  await body.button("Check setup").events.click();
  assert.equal(h.checks(), 1);
});

test("WS8.7 Home exposes a post-download recheck and retains its precise result", async () => {
  const h = harness();
  Object.assign(h.plugin, { localAiFeedback: { tone: "error", message: "Selected model still not detected. Exact inspection cause retained." } });
  const contexts: unknown[] = [];
  h.plugin.checkLocalAiConnection = async (context?: unknown) => { contexts.push(context); };
  const body = h.render();
  assert.match(body.text(), /Selected model still not detected.*Exact inspection cause/iu);
  await body.button("Recheck after model download").events.click();
  assert.deepEqual(contexts, ["models"]);
  assert.equal(h.state.daemonCode, "selected_model_missing");
});

test("Home keeps the command selectable after clipboard failure", async () => {
  const h = harness({ copyFails: true });
  const body = h.render();
  await body.button("Copy install command").events.click();
  assert.deepEqual(h.copied, []);
  assert.match(body.text(), /Copy failed.+Select and copy the command/u);
  assert.equal(body.button("Copy install command").disabled, false);
  assert.ok(body.all().some((item) => item.tag === "code"));
});

test("Home covers an empty Ollama catalog and platform-specific terminal commands", () => {
  const h = harness({ connection: "no_models_installed", platform: "win32" });
  h.state.daemonCode = "no_models_installed";
  for (const workflow of Object.values(h.state.workflows)) workflow.code = "no_models_installed";
  const body = h.render();
  assert.match(body.text(), /cmd.exe \/d \/c "set OLLAMA_HOST=http:\/\/localhost:11434&& ollama pull qwen3:4b-instruct"/u);
  assert.match(body.text(), /PowerShell/u);
});

test("Home offers no install command for unavailable Ollama or disabled and installed workflows", () => {
  for (const connection of ["daemon_unreachable", "invalid_host", "status_unavailable"] as const) {
    assert.equal(harness({ connection }).render().all().filter((item) => item.tag === "code").length, 0);
  }
  const h = harness();
  for (const workflow of Object.values(h.state.workflows)) workflow.enabled = false;
  assert.equal(h.render().all().filter((item) => item.tag === "code").length, 0);
  h.state.workflows.qa.enabled = true;
  h.state.workflows.qa.code = "ready";
  assert.equal(h.render().all().filter((item) => item.tag === "code").length, 0);
});

test("Home rejects unsafe model names and links to model selection instead", async () => {
  const h = harness();
  for (const workflow of Object.values(h.state.workflows)) workflow.model = "model; echo unsafe";
  const body = h.render();
  assert.equal(body.all().filter((item) => item.tag === "code").length, 0);
  assert.equal(body.all().some((item) => item.tag === "a" && item.attr.href === "https://ollama.com/library"), true);
  await body.button("Model settings").events.click();
  assert.equal(h.settingsOpened(), 1);
});

test("Home avoids copying an install command after the configured endpoint changes", async () => {
  const h = harness();
  const body = h.render();
  h.plugin.settings.ollamaHost = "http://localhost:11999";
  await body.button("Copy install command").events.click();
  assert.deepEqual(h.copied, []);
  assert.match(body.text(), /Check setup.+settings changed/u);
});

test("Home prevents duplicate actions while setup or clipboard copying is pending", async () => {
  const h = harness({ busy: true });
  const body = h.render();
  assert.equal(body.button("Copy install command").disabled, true);
  assert.equal(body.button("Checking…").disabled, true);
  let finish!: () => void;
  const copying = harness({ copy: () => new Promise((resolve) => { finish = resolve; }) });
  const card = copying.render();
  const copy = card.button("Copy install command");
  const pending = copy.events.click();
  assert.equal(copy.disabled, true);
  await copy.events.click();
  assert.equal(copying.copied.length, 1);
  finish();
  await pending;
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(card.button("Copied").disabled, false);
});

test("Home gives separate commands for different missing models while keeping installed models out", () => {
  const h = harness();
  h.state.daemonCode = "partial";
  h.state.workflows.qa.model = "qwen3:8b-instruct";
  const body = h.render();
  assert.equal(body.all().filter((item) => item.tag === "code").length, 2);
  assert.match(body.text(), /ollama pull qwen3:8b-instruct/u);
  h.state.workflows.qa.code = "ready";
  assert.equal(h.render().all().filter((item) => item.tag === "code").length, 1);
});

test("a missing-model execution failure still exposes the install command before a new setup check", () => {
  const h = harness({ connection: "selected_model_missing" });
  const body = h.render();
  assert.ok(body.button("Copy install command"));
  assert.match(body.text(), /ollama pull qwen3:4b-instruct/u);
});

test("settings still offer installation when the combined AI status reports a missing model", () => {
  const h = harness();
  const source = ts.createSourceFile("settings.ts", readFileSync("src/settings.ts", "utf8"), ts.ScriptTarget.Latest, true);
  const method = source.statements.filter(ts.isClassDeclaration).flatMap((node) => [...node.members]).find((node) => node.name?.getText(source) === "modelReadinessRail");
  assert.ok(method);
  const compiled = ts.transpileModule(`class Settings { constructor(plugin) { this.plugin = plugin; } ${method.getText(source)} }`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  class Setting {
    settingEl: Element;
    descEl: Element;
    constructor(container: Element) { this.settingEl = container.createDiv(); this.descEl = this.settingEl.createDiv(); }
    setName(): this { return this; }
    setDesc(text: string): this { this.descEl.textContent = text; return this; }
    addButton(callback: (button: unknown) => void): this {
      const element = this.settingEl.createEl("button");
      const button = {
        buttonEl: { setAttribute() {} },
        setButtonText(value: string) { element.textContent = value; return button; },
        setDisabled(value: boolean) { element.disabled = value; return button; },
        onClick() { return button; },
      };
      callback(button);
      return this;
    }
  }
  const tab = new Function("Setting", "textModelInstallGuidance", "process", compiled + "\nreturn new Settings(arguments[3]);")(
    Setting, textModelInstallGuidance, { platform: "darwin" }, h.plugin,
  );
  const body = new Element();
  tab.modelReadinessRail(body, "Local writing model", h.state.workflows.enrichment);
  assert.ok(body.button("Copy install command"));
  assert.ok(body.button("Check setup"));
  assert.match(body.text(), /ollama pull qwen3:4b-instruct/u);
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { localModelNamesMatch, localModelPullCommand, textModelInstallGuidance } from "../src/local-ai-readiness.ts";

class Element {
  tag = "";
  textContent = "";
  children: Element[] = [];
  attr: Record<string, string> = {};
  disabled = false;
  click: () => void = () => {};
  createEl(tag: string, options: { text?: string; attr?: Record<string, string> } = {}): Element {
    const child = new Element(); child.tag = tag; child.textContent = options.text ?? ""; child.attr = options.attr ?? {};
    this.children.push(child); return child;
  }
  createDiv(options = {}): Element { return this.createEl("div", options); }
  createSpan(options = {}): Element { return this.createEl("span", options); }
  addEventListener(_event: string, action: () => void): void { this.click = action; }
  all(): Element[] { return [this, ...this.children.flatMap((child) => child.all())]; }
}

function methods(file: string, names: string[]): string {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  return names.map((name) => {
    const node = source.statements.filter(ts.isClassDeclaration).flatMap((decl) => [...decl.members]).find((member) => member.name?.getText(source) === name);
    assert.ok(node, `Missing method ${name}`); return node.getText(source);
  }).join("\n");
}

function card(answerEnabled = true) {
  const destinations: string[] = [];
  const settings = { ollamaHost: "http://localhost:11434", aiModel: "qwen3:4b-instruct", localWritingModel: "qwen3:4b-instruct" };
  const plugin = {
    settings, aiSetupBusy: () => false, captureFailureForCurrentIssue: () => null,
    localAiState: { daemonCode: "selected_model_missing", connectionCode: "ready", daemonDetail: "Selected model missing.", models: [], catalogCheckedAt: 1,
      workflows: { qa: { enabled: answerEnabled, model: settings.aiModel, code: "selected_model_missing" }, enrichment: { enabled: true, model: settings.localWritingModel, code: "selected_model_missing" } } },
    openLocalModelSettings: (destination: string) => { destinations.push(destination); },
  };
  const compiled = ts.transpileModule(`class Card { constructor(plugin) { this.plugin = plugin; } ${methods("src/home-view.ts", ["renderLocalAiAttention", "renderLocalModelInstall"])} }`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const instance = new Function("textModelInstallGuidance", "localModelNamesMatch", "localModelPullCommand", "canOpenOllamaDesktopApp", "formatIssueTime", "process", "navigator", "plugin", compiled + "\nreturn new Card(plugin);")(
    textModelInstallGuidance, localModelNamesMatch, localModelPullCommand, () => false, () => "now", { platform: "darwin" }, {}, plugin,
  );
  const body = new Element(); instance.renderLocalAiAttention(body);
  return { body, settings, destinations, plugin };
}

for (const answerEnabled of [true, false]) {
  test(`Home offers another model and opens ${answerEnabled ? "answer" : "writing"} settings without changing selections`, () => {
    const h = card(answerEnabled);
    const snapshot = JSON.stringify(h.settings);
    const button = h.body.all().find((el) => el.tag === "button" && el.textContent === "Use another model");
    assert.ok(button, "The default model must not appear compulsory");
    assert.match(button.attr.title, /optional.+compatible/iu);
    button.click();
    assert.deepEqual(h.destinations, [answerEnabled ? "qa" : "enrichment"]);
    assert.equal(JSON.stringify(h.settings), snapshot);
    assert.equal(h.body.all().filter((el) => el.textContent === "Use another model").length, 1);
  });
}

test("model choice stays available while the CLI needs repair", () => {
  const h = card();
  Object.assign(h.plugin, { ollamaCli: { state: "missing", executable: null, detail: "Move Ollama.app to Applications." } });
  // Build a new card with the same production methods and changed runtime state.
  const compiled = ts.transpileModule(`class Card { constructor(plugin) { this.plugin = plugin; } ${methods("src/home-view.ts", ["renderLocalAiAttention", "renderLocalModelInstall"])} }`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const instance = new Function("textModelInstallGuidance", "localModelNamesMatch", "localModelPullCommand", "canOpenOllamaDesktopApp", "formatIssueTime", "process", "plugin", compiled + "\nreturn new Card(plugin);")(
    textModelInstallGuidance, localModelNamesMatch, localModelPullCommand, () => false, () => "now", { platform: "darwin" }, h.plugin,
  );
  const body = new Element(); instance.renderLocalAiAttention(body);
  assert.ok(body.all().some((el) => el.textContent === "Use another model"));
  assert.equal(body.all().filter((el) => el.tag === "code").length, 0);
});

test("the model-settings shortcut targets the matching selector and explains a manual fallback", () => {
  const notices: string[] = [];
  const compiled = ts.transpileModule(`class Plugin { ${methods("src/main.ts", ["openLocalModelSettings"])} }`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const plugin = new Function("Notice", "window", compiled + "\nreturn new Plugin();")(class { constructor(text: string) { notices.push(text); } }, { setTimeout: (action: () => void) => action() });
  const calls: string[] = [];
  Object.assign(plugin, { manifest: { id: "omd-home" }, app: { setting: { open: () => calls.push("open"), openTabById: (id: string) => calls.push(id) } }, settingTab: { showAnswerModelSettings: () => calls.push("answer") }, openLocalWritingSettings: () => calls.push("writing") });
  plugin.openLocalModelSettings("qa");
  plugin.openLocalModelSettings("enrichment");
  assert.deepEqual(calls, ["open", "omd-home", "answer", "writing"]);
  plugin.app = {};
  plugin.openLocalModelSettings("qa");
  assert.match(notices[0], /AI answers.+Answer model/u);
});

test("answer model navigation renders, scrolls and focuses the actual selector", () => {
  const compiled = ts.transpileModule(`class Settings { ${methods("src/settings.ts", ["showAnswerModelSettings"])} }`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const tab = new Function(compiled + "\nreturn new Settings();")();
  const calls: string[] = [];
  Object.assign(tab, { refreshSettings: () => calls.push("refresh"), containerEl: { querySelector: (selector: string) => { calls.push(selector); return { scrollIntoView: () => calls.push("scroll"), querySelector: () => ({ focus: () => calls.push("focus") }) }; } } });
  tab.showAnswerModelSettings();
  assert.deepEqual(calls, ["refresh", ".omd-settings-answer-model", "scroll", "focus"]);
});

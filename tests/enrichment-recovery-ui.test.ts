import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = ts.createSourceFile("review-view.ts", readFileSync("src/enrichment/review-view.ts", "utf8"), ts.ScriptTarget.Latest, true);
const command = "OLLAMA_HOST='http://localhost:11434' '/Applications/Ollama.app/Contents/Resources/ollama' pull qwen3:4b-instruct";
const introduction = "Ollama is reachable, but no local models are installed. Note enrichment needs the selected local text model.";
const returnRoute = "Then Open Settings → OMD Home → AI answers → Check setup and retry the original action.";
const recoveryText = `${introduction} Run this complete command in Terminal:\n${command}\n${returnRoute}`;

class Element {
  children: Element[] = [];
  text = "";
  cls = "";
  attr: Record<string, string> = {};
  dataset: Record<string, string> = {};
  disabled = false;
  isConnected = true;
  createEl(tag: string, options: { text?: string; cls?: string; attr?: Record<string, string> } = {}): Element {
    const child = Object.assign(new Element(), { tag }, options);
    this.children.push(child);
    return child;
  }
  createDiv(options = {}): Element { return this.createEl("div", options); }
  createSpan(options = {}): Element { return this.createEl("span", options); }
  setText(text: string): void { this.text = text; }
  setAttribute(name: string, value: string): void { this.attr[name] = value; }
  removeAttribute(name: string): void { delete this.attr[name]; }
  addClass(value: string): void { this.cls += ` ${value}`; }
  all(): Element[] { return [this, ...this.children.flatMap((child) => child.all())]; }
}

function harness(copy: (text: string) => Promise<void> = async () => {}, phase = "error") {
  const declaration = source.statements.find(ts.isClassDeclaration);
  const helper = source.statements.find((statement): statement is ts.FunctionDeclaration =>
    ts.isFunctionDeclaration(statement) && statement.name?.text === "modelInstallRecovery");
  assert.ok(declaration);
  assert.ok(helper, "model-install recovery presentation must be available");
  const compiled = ts.transpileModule(`${helper.getText(source)}\n${declaration.getText(source).replace("export class", "class")}`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  const actions: Array<() => unknown> = [];
  class Button {
    buttonEl: Element;
    constructor(container: Element) { this.buttonEl = container.createEl("button"); }
    setButtonText(text: string): this { this.buttonEl.text = text; return this; }
    setDisabled(value: boolean): this { this.buttonEl.disabled = value; return this; }
    onClick(action: () => unknown): this { actions.push(action); return this; }
  }
  const View = new Function("ItemView", "ButtonComponent", "navigator", `${compiled}\nreturn EnrichmentReviewView;`)(
    class {}, Button, { clipboard: { writeText: copy } },
  );
  const view = Object.create(View.prototype);
  view.state = { phase };
  const parent = new Element();
  parent.attr = { role: "status", "aria-live": "polite", "aria-atomic": "true" };
  return { parent, actions, render: (text = recoveryText) => view.renderStatusCopy(parent, text) };
}

test("missing-model recovery separates the exact command from readable return instructions", () => {
  const h = harness();
  h.render();
  const code = h.parent.all().find((element) => (element as Element & { tag?: string }).tag === "code");
  assert.equal(code?.text, command);
  assert.ok(h.parent.all().some((element) => element.text.includes(introduction)));
  assert.ok(h.parent.all().some((element) => element.text === returnRoute));
  assert.equal(h.parent.all().filter((element) => element.text === "Copy install command").length, 1);
  assert.equal(h.parent.attr["aria-live"], undefined, "copy feedback must not announce the entire enclosing error again");
  assert.equal(h.parent.all().filter((element) => element.attr.role === "status").length, 1);
});

test("a selected missing model uses the same readable recovery without changing its command", () => {
  const h = harness();
  h.render(recoveryText.replace("Ollama is reachable, but no local models are installed.", "The selected local model is not installed."));
  assert.ok(h.parent.all().some((element) => element.text === command));
});

test("copying recovery uses the full quoted command and one local feedback message", async () => {
  const copied: string[] = [];
  const h = harness(async (text) => { copied.push(text); });
  h.render();
  await h.actions[0]!();
  assert.deepEqual(copied, [command]);
  assert.equal(h.parent.all().filter((element) => element.text.startsWith("Command copied.")).length, 1);
  assert.ok(h.parent.all().some((element) => element.text === "Copy install command" && !element.disabled));
});

test("copy failure retains selectable command and provides one manual-copy recovery", async () => {
  const h = harness(async () => { throw new Error("clipboard unavailable"); });
  h.render();
  await h.actions[0]!();
  assert.ok(h.parent.all().some((element) => element.text === command));
  assert.equal(h.parent.all().filter((element) => element.text === "Copy failed. Select and copy the command above.").length, 1);
  assert.ok(h.parent.all().some((element) => element.text === "Copy install command" && !element.disabled));
});

test("pending copy prevents duplicates and detached recovery ignores the result", async () => {
  let finish!: () => void;
  let calls = 0;
  const h = harness(async () => { calls += 1; await new Promise<void>((resolve) => { finish = resolve; }); });
  h.render();
  const pending = h.actions[0]!();
  await h.actions[0]!();
  assert.equal(calls, 1);
  for (const element of h.parent.all()) element.isConnected = false;
  finish();
  await pending;
  assert.equal(h.parent.all().some((element) => element.text.startsWith("Command copied.")), false);
});

test("generic failures and unrecognized command text stay intact without copy controls", () => {
  for (const message of [
    "The local engine returned an unexpected response. Check OMD setup and retry.",
    `An arbitrary tool failed. Run this complete command in Terminal:\n${command}\n${returnRoute}`,
    "Ollama is reachable, but no local models are installed. Open Settings and choose the model.",
    `${introduction} Run this complete command in Terminal:\n${command}\nextra command\n${returnRoute}`,
  ]) {
    const h = harness();
    h.render(message);
    assert.equal(h.actions.length, 0);
    assert.ok(h.parent.all().some((element) => element.text === message));
  }
  const generating = harness(async () => {}, "generating");
  generating.render();
  assert.equal(generating.actions.length, 0);
});

test("recovery command styles wrap and select text without a nested clipped viewport", () => {
  const css = readFileSync("src/styles.css", "utf8");
  assert.match(css, /\.omd-enrichment-recovery-command\s*\{[^}]*min-width:\s*0[^}]*white-space:\s*pre-wrap[^}]*overflow-wrap:\s*anywhere/su);
  assert.match(css, /\.omd-enrichment-recovery-command code\s*\{[^}]*user-select:\s*text/su);
  assert.match(css, /\.omd-enrichment-scroll\s*\{[^}]*grid-auto-rows:\s*max-content/su);
  assert.doesNotMatch(css, /\.omd-enrichment-recovery[^{}]*\{[^}]*(?:max-height|line-clamp):/su);
});

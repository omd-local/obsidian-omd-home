import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { textModelInstallGuidance } from "../src/local-ai-readiness.ts";
import { LocalAiError } from "../src/ollama-local-types.ts";

const model = "qwen3:4b-instruct";
const command = "OLLAMA_HOST='http://localhost:11434' '/Applications/Ollama QA.app/Contents/Resources/ollama' pull qwen3:4b-instruct";
const introduction = "Ollama is reachable, but no local models are installed. Polish Markdown needs the selected local text model.";
const returnRoute = "Then Open Settings → OMD Home → AI answers → Check setup and retry the original action.";
const failure = `${introduction} Run this complete command in Terminal:\n${command}\n${returnRoute} The note was not changed.`;
const source = ts.createSourceFile("markdown-formatting-modal.ts", readFileSync("src/markdown-formatting-modal.ts", "utf8"), ts.ScriptTarget.Latest, true);
const compiled = ts.transpileModule(source.statements
  .filter((statement) => !ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement))
  .map((statement) => statement.getText(source).replace(/^export\s+/u, "")).join("\n"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;

class Element {
  tag: string;
  constructor(tag = "div") { this.tag = tag; }
  children: Element[] = [];
  parentElement: Element | null = null;
  text = "";
  cls = "";
  attr: Record<string, string> = {};
  style: Record<string, string> = {};
  hidden = false;
  disabled = false;
  connected = true;
  action?: () => unknown;
  get isConnected(): boolean { return this.connected && (this.parentElement?.isConnected ?? true); }
  get textContent(): string { return this.text + this.children.map((child) => child.textContent).join(" "); }
  createEl(tag: string, options: { text?: string; cls?: string; attr?: Record<string, string> } = {}): Element {
    const child = Object.assign(new Element(tag), options);
    child.parentElement = this;
    this.children.push(child);
    return child;
  }
  createDiv(options = {}): Element { return this.createEl("div", options); }
  createSpan(options = {}): Element { return this.createEl("span", options); }
  setText(text: string): void { this.empty(); this.text = text; }
  setAttr(name: string, value: string): void { this.attr[name] = value; }
  setAttribute(name: string, value: string): void { this.setAttr(name, value); }
  removeAttribute(name: string): void { delete this.attr[name]; }
  addClass(...values: string[]): void { this.cls = [...new Set([...this.cls.split(/\s+/u), ...values])].join(" "); }
  removeClass(value: string): void { this.cls = this.cls.split(/\s+/u).filter((item) => item !== value).join(" "); }
  hasClass(value: string): boolean { return this.cls.split(/\s+/u).includes(value); }
  focus(): void {}
  empty(): void {
    for (const child of this.children) { child.connected = false; child.parentElement = null; }
    this.children = [];
    this.text = "";
  }
  remove(): void {
    if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((child) => child !== this);
    this.parentElement = null;
    this.connected = false;
  }
  all(): Element[] { return [this, ...this.children.flatMap((child) => child.all())]; }
  visible(): boolean { return this.isConnected && !this.hidden && this.style.display !== "none" && (this.parentElement?.visible() ?? true); }
}

class Button {
  buttonEl: Element;
  constructor(container: Element) { this.buttonEl = container.createEl("button"); }
  setButtonText(text: string): this { this.buttonEl.setText(text); return this; }
  setDisabled(disabled: boolean): this { this.buttonEl.disabled = disabled; return this; }
  setCta(): this { return this; }
  removeCta(): this { return this; }
  onClick(action: () => unknown): this { this.buttonEl.action = action; return this; }
}

function harness(copy: (text: string) => Promise<void> = async () => {}) {
  const callbacks = { retry: 0, cancel: 0, closed: 0, settings: 0 };
  class Modal {
    modalEl = new Element();
    titleEl = this.modalEl.createEl("h2");
    contentEl = this.modalEl.createDiv();
    onOpen(): void {}
    onClose(): void {}
    open(): void { this.onOpen(); }
    close(): void { this.onClose(); this.modalEl.connected = false; }
  }
  class Setting {
    settingEl: Element;
    controlEl: Element;
    constructor(container: Element) { this.settingEl = container.createDiv(); this.controlEl = this.settingEl.createDiv(); }
    addButton(callback: (button: Button) => void): this { callback(new Button(this.controlEl)); return this; }
    setName(text: string): this { this.settingEl.createDiv({ text }); return this; }
    setDesc(text: string): this { this.settingEl.createDiv({ text }); return this; }
  }
  const FormattingModal = new Function("Modal", "Setting", "ButtonComponent", "navigator", `${compiled}\nreturn MarkdownFormattingModal;`)(
    Modal, Setting, Button, { clipboard: { writeText: copy } },
  );
  const modal = new FormattingModal({}, "Original note", "polish", "Format the selected text.",
    () => { callbacks.cancel += 1; }, () => { callbacks.closed += 1; }, () => { callbacks.settings += 1; });
  const decision = modal.openAndWait() as Promise<boolean>;
  const retry = () => { callbacks.retry += 1; };
  const visible = () => (modal.modalEl as Element).all().filter((element) => element.visible());
  const button = (label: string): Element => {
    const found = visible().find((element) => element.tag === "button" && element.text === label);
    assert.ok(found, `Missing visible ${label} button`);
    return found;
  };
  const recovery = (pullCommand: string | null = command, message = failure) => modal.showFailure(message, retry, true, "generate", { model, pullCommand });
  return { modal, callbacks, decision, visible, button, recovery };
}

function recoveryCommand(h: ReturnType<typeof harness>, expected = command): Element {
  const code = h.visible().find((element) => element.tag === "code" && element.text === expected);
  assert.ok(code, "The complete install command must be visible as code, separate from the error explanation");
  return code;
}

test("missing-model recovery separates the reason, exact command and next setup actions", () => {
  const h = harness();
  h.recovery();
  const code = recoveryCommand(h);
  assert.equal(code.parentElement?.tag, "pre", "the command remains ordinary selectable text");
  const status = h.visible().find((element) => element.hasClass("omd-formatting-status"));
  assert.ok(status);
  assert.equal(status.textContent.includes(command), false, "the error summary must not contain a flattened terminal command");
  const text = h.visible().map((element) => element.text).join("\n");
  assert.match(text, /Terminal/u);
  assert.match(text, /AI answers/u);
  assert.match(text, /Check setup/u);
  assert.match(text, /retry/iu);
  assert.equal(h.visible().filter((element) => element.tag === "button" && element.text === "Copy install command").length, 1);
  assert.equal(h.visible().some((element) => element.tag === "button" && element.text.startsWith("Apply")), false);
});

test("copying uses the complete quoted command, preserves the pending decision and does not run other actions", async () => {
  const copied: string[] = [];
  const h = harness(async (text) => { copied.push(text); });
  let decision: boolean | undefined;
  void h.decision.then((value) => { decision = value; });
  h.recovery();
  await h.button("Copy install command").action!();
  assert.deepEqual(copied, [command]);
  assert.deepEqual(h.callbacks, { retry: 0, cancel: 0, closed: 0, settings: 0 });
  assert.equal(decision, undefined, "copying must not apply formatting or resolve the user's choice");
  assert.equal(h.button("Copy install command").disabled, false);
  assert.equal(h.visible().filter((element) => element.text.startsWith("Command copied.") && element.attr.role === "status").length, 1);
  recoveryCommand(h);
  h.modal.close();
  assert.equal(await h.decision, false);
});

test("a Windows install command is copied without replacing quoting or spaces", async () => {
  const windows = 'cmd.exe /d /c "set OLLAMA_HOST=http://localhost:11434&& ollama pull qwen3:4b-instruct"';
  const copied: string[] = [];
  const h = harness(async (text) => { copied.push(text); });
  h.recovery(windows, failure.replace(command, windows));
  recoveryCommand(h, windows);
  await h.button("Copy install command").action!();
  assert.deepEqual(copied, [windows]);
});

test("clipboard failure preserves the command and offers manual copying with local feedback", async () => {
  const h = harness(async () => { throw new Error("clipboard unavailable"); });
  h.recovery();
  await h.button("Copy install command").action!();
  recoveryCommand(h);
  assert.equal(h.button("Copy install command").disabled, false);
  assert.equal(h.visible().filter((element) => element.attr.role === "status" && element.text === "Copy failed. Select and copy the command above.").length, 1);
  assert.equal(h.visible().some((element) => element.text.startsWith("Command copied.")), false);
});

test("missing install guidance does not expose a copy action for an absent command", () => {
  const h = harness();
  h.recovery(null, "The selected model is not installed. Check the local endpoint and model in AI answers.");
  assert.equal(h.visible().some((element) => element.tag === "button" && element.text.includes("Copy")), false);
  assert.equal(h.visible().some((element) => element.tag === "code"), false);
  assert.ok(h.visible().some((element) => element.text.includes("AI answers")));
});

test("pending copy prevents duplicate writes even if its callback is invoked twice", async () => {
  let finish!: () => void;
  let calls = 0;
  const h = harness(async () => { calls += 1; await new Promise<void>((resolve) => { finish = resolve; }); });
  h.recovery();
  const button = h.button("Copy install command");
  const pending = button.action!();
  assert.equal(button.disabled, true);
  await button.action!();
  assert.equal(calls, 1);
  finish();
  await pending;
  assert.equal(button.disabled, false);
});

for (const succeeds of [true, false]) {
  test(`closing during copy ignores its late ${succeeds ? "success" : "failure"} feedback`, async () => {
    let finish!: () => void;
    const h = harness(async () => {
      await new Promise<void>((resolve) => { finish = resolve; });
      if (!succeeds) throw new Error("clipboard unavailable");
    });
    h.recovery();
    const oldElements = h.visible();
    const pending = h.button("Copy install command").action!();
    h.modal.close();
    finish();
    await pending;
    assert.equal(oldElements.some((element) => /^(?:Command copied\.|Copy failed\.)/u.test(element.text)), false);
    assert.equal(await h.decision, false);
  });
}

test("ordinary failures preserve their full message and clear old model-install recovery", () => {
  const h = harness();
  h.recovery();
  recoveryCommand(h);
  const message = `An arbitrary tool failed. Run this complete command in Terminal:\n${command}\n${returnRoute}`;
  h.modal.showFailure(message);
  assert.ok(h.visible().some((element) => element.text === message));
  assert.equal(h.visible().some((element) => element.tag === "code"), false);
  assert.equal(h.visible().some((element) => element.tag === "button" && element.text === "Copy install command"), false);
});

for (const state of ["preview", "conflict", "no changes", "transcript review"] as const) {
  test(`${state} replaces recovery and ignores an earlier copy result`, async () => {
    let finish!: () => void;
    const h = harness(async () => { await new Promise<void>((resolve) => { finish = resolve; }); });
    h.recovery();
    recoveryCommand(h);
    const oldElements = h.visible();
    const pending = h.button("Copy install command").action!();
    if (state === "preview") h.modal.showPreview("# Suggested formatting");
    if (state === "conflict") h.modal.showConflict("The note has newer changes.", () => {});
    if (state === "no changes") h.modal.showNoChanges("No changes needed.");
    if (state === "transcript review") h.modal.showTranscriptReviewRequired("Resolve the transcript warning first.", () => {});
    assert.equal(h.visible().some((element) => element.text === command), false);
    assert.equal(h.visible().some((element) => element.tag === "button" && element.text === "Copy install command"), false);
    finish();
    await pending;
    assert.equal(oldElements.some((element) => /^(?:Command copied\.|Copy failed\.)/u.test(element.text)), false);
    assert.equal(h.visible().some((element) => /^(?:Command copied\.|Copy failed\.)/u.test(element.text)), false);
  });
}

test("a new missing-model recovery never receives an older recovery's copy result", async () => {
  let finish!: () => void;
  const h = harness(async () => { await new Promise<void>((resolve) => { finish = resolve; }); });
  h.recovery();
  const oldElements = h.visible();
  const pending = h.button("Copy install command").action!();
  h.recovery("ollama pull second-model", "The selected local model is not installed.");
  recoveryCommand(h, "ollama pull second-model");
  finish();
  await pending;
  assert.equal(oldElements.some((element) => /^(?:Command copied\.|Copy failed\.)/u.test(element.text)), false);
  assert.equal(h.visible().some((element) => /^(?:Command copied\.|Copy failed\.)/u.test(element.text)), false);
  assert.equal(h.button("Copy install command").disabled, false);
});

async function runFormattingFailure(error: Error) {
  const main = ts.createSourceFile("main.ts", readFileSync("src/main.ts", "utf8"), ts.ScriptTarget.Latest, true);
  const declaration = main.statements.find(ts.isClassDeclaration);
  const method = declaration?.members.find((member) => ts.isMethodDeclaration(member) && member.name.getText(main) === "improveNoteFormatting");
  const failureMessage = main.statements.find((statement) => ts.isFunctionDeclaration(statement) && statement.name?.text === "noteFormattingFailureMessage");
  assert.ok(method);
  assert.ok(failureMessage);
  const actionSource = ts.transpileModule(`class FormattingAction { ${method.getText(main)} }\n${failureMessage.getText(main)}`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  const failures: unknown[][] = [];
  const mutations: unknown[] = [];
  const settings = { model, host: "http://localhost:11434" };
  class File { extension = "md"; basename = "Original note"; path = "Original note.md"; }
  class Modal {
    openAndWait(): Promise<boolean> { return new Promise(() => {}); }
    finishGeneration(): void {}
    showFailure(...args: unknown[]): void { failures.push(args); }
    close(): void {}
  }
  const dependencies = {
    TFile: File, MarkdownFormattingModal: Modal, LocalAiError, textModelInstallGuidance,
    Notice: class { constructor() { assert.fail("The generation failure belongs in the modal"); } },
    createWorkflowSnapshot: (_workflow: string, current: typeof settings) => ({ ...current }),
    markdownFormattingTarget: (baseline: string) => ({ mode: "polish", scope: "selection", source: baseline }),
    markdownFormattingScopeDescription: () => "Format the selected text.",
    markdownFormattingBlockedReason: () => null,
    isAbortError: () => false,
    FORMATTING_NO_CHANGES_MESSAGE: "No changes needed.",
    FORMATTING_TRANSCRIPT_QUALITY_MESSAGE: "Review transcript first.",
    FORMATTING_UNSAFE_OUTPUT_MESSAGE: "Unsafe formatting output.",
    MARKDOWN_FORMATTING_PROTECTED_CONTENT_MESSAGE: "Protected content changed.",
    FORMATTING_CONFLICT_MESSAGE: "The note has newer changes.",
    Platform: { isWin: false }, process: { platform: "darwin" },
  };
  const Action = new Function(...Object.keys(dependencies), `${actionSource}\nreturn FormattingAction;`)(...Object.values(dependencies));
  const action = new Action();
  Object.assign(action, {
    settings, captureActive: false, enrichmentActive: false,
    app: { vault: {
      read: async () => "Original note content",
      modify: (...args: unknown[]) => { mutations.push(args); },
      process: (...args: unknown[]) => { mutations.push(args); },
    } },
    markdownFormattingModals: new Set(),
    inspectTranscriptRepairForFile: async () => null,
    clearIssue: () => {}, refreshHomeViews: () => {}, reportLocalAiWorkflowIssue: () => {},
    requireReadyOmdExecutable: async () => "/opt/homebrew/bin/omd",
    omdCapabilityService: { requireLocalOllamaTransport: async () => {} },
    localAiState: { daemonCode: "ready", models: [], catalogCheckedAt: Date.now() },
    ollamaCli: { executable: "/Applications/Ollama QA.app/Contents/Resources/ollama", code: "ready" },
    runLocalAiGated: async () => {
      settings.model = "a-newly-selected-model";
      settings.host = "http://localhost:12000";
      throw error;
    },
  });
  await action.improveNoteFormatting(new File());
  assert.equal(failures.length, 1, "The real formatting action must present its generation failure");
  assert.deepEqual(mutations, [], "A failed formatting preview must not change the note");
  assert.equal(action.captureActive, false);
  return failures[0]!;
}

for (const code of ["no_models_installed", "selected_model_missing"] as const) {
  test(`the actual formatting action wires ${code} recovery to the original model and endpoint`, async () => {
    const failureArgs = await runFormattingFailure(new LocalAiError(code, failure));
    assert.deepEqual(failureArgs[4], { model, pullCommand: command });
    assert.equal(failureArgs[3], "generate");
  });
}

test("the formatting action never derives an install command from untrusted or unrelated error text", async () => {
  const spoofed = Object.assign(new Error(failure), { code: "no_models_installed" });
  for (const error of [spoofed, new LocalAiError("daemon_unreachable", failure)]) {
    const failureArgs = await runFormattingFailure(error);
    assert.equal(failureArgs[4], undefined);
  }
});

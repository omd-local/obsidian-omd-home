import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

class Element {
  children: Element[] = [];
  buttons: Button[] = [];
  tag = "";
  open = false;
  listeners = new Map<string, () => void>();
  text = "";
  href = "";
  constructor(options: { text?: string; href?: string } = {}) { Object.assign(this, options); }
  createEl(tag: string, options = {}): Element {
    const element = Object.assign(new Element(options), { tag });
    this.children.push(element);
    return element;
  }
  createDiv(): Element { return this.createEl("div"); }
  empty(): void { this.children = []; this.buttons = []; }
  setText(text: string): void { this.text = text; }
  addEventListener(name: string, callback: () => void): void { this.listeners.set(name, callback); }
  all(): Element[] { return [this, ...this.children.flatMap((element) => element.all())]; }
  button(label: string): Button {
    const button = this.all().flatMap((element) => element.buttons).find((item) => item.text === label);
    assert.ok(button, "Missing " + label + " button");
    return button;
  }
}
class Button {
  constructor(container?: Element) { container?.buttons.push(this); }
  text = "";
  disabled = false;
  action: () => unknown = () => {};
  setButtonText(value: string): this { this.text = value; return this; }
  setDisabled(value: boolean): this { this.disabled = value; return this; }
  setCta(): this { return this; }
  removeCta(): this { return this; }
  onClick(action: () => unknown): this { this.action = action; return this; }
}

function harness(platform: string, brew: () => Promise<string | null>) {
  const source = ts.createSourceFile("modal.ts", readFileSync("src/omd-setup-modal.ts", "utf8"), ts.ScriptTarget.Latest, true);
  const declaration = source.statements.find(ts.isClassDeclaration);
  assert.ok(declaration);
  const compiled = ts.transpileModule(declaration.getText(source).replace("export class", "class"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  const copied: string[] = [];
  const checks: boolean[] = [];
  let captured = false;
  const plugin = {
    app: {},
    enrichmentCapability: { message: "OMD installation is incomplete." },
    checkEnrichmentCapability: async (force: boolean) => { assert.equal(force, true); return checks.shift() ?? false; },
    openCaptureModal: () => { captured = true; },
  };
  const modal = new Function("Modal", "Notice", "Setting", "findHomebrew", "spawnProcess", "process", "navigator", "OMD_INSTALL_GUIDE_URL", "ButtonComponent",
    compiled + "\nreturn new OmdSetupModal(arguments[9]);")(
    class {
      contentEl = new Element();
      modalEl = { classes: new Set<string>(), addClass(value: string) { this.classes.add(value); } };
      setTitle() {}
      close() { (this as unknown as { onClose(): void }).onClose(); }
    },
    class {},
    class {
      private readonly container: Element;
      constructor(container: Element) { this.container = container; }
      setName(): this { return this; }
      addButton(callback: (button: Button) => void): this {
        const button = new Button(); this.container.buttons.push(button); callback(button); return this;
      }
    },
    brew, () => { throw new Error("Unexpected process launch"); }, { platform },
    { clipboard: { writeText: async (value: string) => { copied.push(value); } } },
    "https://github.com/omd-local/markdown-everything#quick-start", Button, plugin,
  );
  return { modal, content: modal.contentEl as Element, copied, checks, captured: () => captured };
}

async function settle(): Promise<void> {
  for (let i = 0; i < 60; i += 1) await Promise.resolve();
}

async function openHomebrewOptions(h: ReturnType<typeof harness>, wait = true): Promise<void> {
  const alternatives = h.content.all().find((element) => element.tag === "details"
    && element.children.some((child) => child.tag === "summary" && child.text === "Other install options"));
  assert.ok(alternatives, "Homebrew diagnostics require explicitly choosing the alternative install route");
  alternatives.open = true;
  alternatives.listeners.get("toggle")?.();
  if (wait) await settle();
}

test("missing Homebrew offers its official installer before enabling the OMD command", async () => {
  let available = false;
  const h = harness("darwin", async () => available ? "/usr/local/bin/brew" : null);
  h.modal.onOpen();
  assert.ok(h.modal.modalEl.classes.has("omd-setup-modal"), "the native modal root owns its scoped sizing styles");
  await settle();
  await openHomebrewOptions(h);
  assert.ok(h.content.all().some((element) => element.href === "https://brew.sh/"));
  assert.equal(h.content.button("Copy install command").disabled, true);
  available = true;
  h.content.button("Check Homebrew").action();
  await settle();
  assert.equal(h.content.button("Copy install command").disabled, false);
});

test("the initial tool check keeps the install command disabled until its result", async () => {
  for (const state of ["ready", "unknown", "outdated"] as const) {
    let finish!: (value: { state: string; message: string; diagnostics: string }) => void;
    const h = harness("darwin", async () => "/opt/homebrew/bin/brew");
    h.modal.inspectDeveloperTools = () => new Promise((resolve) => { finish = resolve; });
    h.modal.onOpen();
    await settle();
    await openHomebrewOptions(h);
    const button = h.content.button("Copy install command");
    assert.equal(button.disabled, true, "Do not allow install copying while the first tool check is pending");
    finish({ state, message: "Tool check completed.", diagnostics: "" });
    await settle();
    assert.equal(button.disabled, state === "outdated");
  }
});

test("a tool recheck disables an allowed install command until its new result", async () => {
  for (const previousState of ["ready", "unknown"] as const) {
    const h = harness("darwin", async () => "/opt/homebrew/bin/brew");
    h.modal.inspectDeveloperTools = async () => ({ state: previousState, message: "Tool check completed.", diagnostics: "" });
    h.modal.onOpen();
    await settle();
    await openHomebrewOptions(h);
    const button = h.content.button("Copy install command");
    assert.equal(button.disabled, false);

    let finish!: (value: { state: string; message: string; diagnostics: string }) => void;
    h.modal.inspectDeveloperTools = () => new Promise((resolve) => { finish = resolve; });
    const pending = h.content.button("Check tools again").action();
    assert.equal(button.disabled, true, `Do not allow install copying during a recheck after ${previousState}`);
    finish({ state: "outdated", message: "Tools need an update.", diagnostics: "" });
    await pending;
    assert.equal(button.disabled, true);
  }
});

test("copying never installs OMD and only a successful capability check enables Capture", async () => {
  const h = harness("darwin", async () => "/opt/homebrew/bin/brew");
  h.modal.onOpen();
  await settle();
  await openHomebrewOptions(h);
  await h.content.button("Copy install command").action();
  assert.deepEqual(h.copied, ["brew install omd-local/omd/omd"]);
  h.checks.push(false, true);
  await h.content.button("Check OMD connection").action();
  assert.ok(h.content.all().some((element) => element.text === "OMD installation is incomplete."));
  await h.content.button("Check OMD connection").action();
  await h.content.button("Capture URL or file").action();
  assert.equal(h.captured(), true);
});

test("closing during Homebrew detection prevents stale modal updates", async () => {
  let finish!: (value: string | null) => void;
  const h = harness("darwin", () => new Promise((resolve) => { finish = resolve; }));
  h.modal.onOpen();
  await settle();
  await openHomebrewOptions(h);
  h.modal.onClose();
  finish(null);
  await settle();
  assert.equal(h.content.all().some((element) => element.href === "https://brew.sh/"), false);
});

test("other desktop systems use the CLI route without probing Homebrew", async () => {
  const h = harness("linux", async () => { assert.fail("Unexpected Homebrew detection"); });
  h.modal.onOpen();
  await settle();
  assert.ok(h.content.all().some((element) => element.href.endsWith("markdown-everything#quick-start")));
});


test("the verification command is copyable without changing the installation state", async () => {
  const h = harness("darwin", async () => "/opt/homebrew/bin/brew");
  h.modal.onOpen();
  await settle();
  await openHomebrewOptions(h);
  await h.content.button("Copy version command").action();
  assert.deepEqual(h.copied, ["omd --version"]);
  assert.ok(h.content.button("Copy version command"), "the button keeps its purpose after copying");
  assert.ok(h.content.button("Check OMD connection"));
  assert.equal(h.captured(), false);
});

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
  attr: Record<string, string> = {};
  createEl(tag: string, options = {}): Element {
    const element = Object.assign(new Element(), { tag }, options);
    this.children.push(element);
    return element;
  }
  createDiv(options = {}): Element { return this.createEl("div", options); }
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

function harness(check: () => Promise<boolean>, copy: () => Promise<void> = async () => {}) {
  const source = ts.createSourceFile("modal.ts", readFileSync("src/omd-setup-modal.ts", "utf8"), ts.ScriptTarget.Latest, true);
  const declaration = source.statements.find(ts.isClassDeclaration);
  assert.ok(declaration);
  const compiled = ts.transpileModule(declaration.getText(source).replace("export class", "class"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  const notices: string[] = [];
  const plugin = { app: {}, enrichmentCapability: { message: "OMD installation is incomplete." }, checkEnrichmentCapability: check };
  const modal = new Function("Modal", "Notice", "Setting", "findHomebrew", "spawnProcess", "process", "navigator", "OMD_INSTALL_GUIDE_URL", "ButtonComponent",
    compiled + "\nreturn new OmdSetupModal(arguments[9]);")(
    class { contentEl = new Element(); modalEl = { addClass() {} }; setTitle() {} }, class { constructor(message: string) { notices.push(message); } },
    class {
      private readonly container: Element;
      constructor(container: Element) { this.container = container; }
      setName(): this { return this; }
      addButton(callback: (button: Button) => void): this {
        const button = new Button(); this.container.buttons.push(button); callback(button); return this;
      }
    },
    async () => "/opt/homebrew/bin/brew", () => { assert.fail("Unexpected process launch"); },
    { platform: "darwin" }, { clipboard: { writeText: copy } }, "", Button, plugin,
  );
  return { modal, content: modal.contentEl as Element, notices };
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

test("a pending engine check announces progress and prevents duplicate clicks", async () => {
  let finish!: (value: boolean) => void;
  const h = harness(() => new Promise((resolve) => { finish = resolve; }));
  h.modal.onOpen();
  const button = h.content.button("Checking…");
  await button.action();
  assert.equal(button.text, "Checking…");
  assert.equal(button.disabled, true);
  assert.ok(h.content.all().some((element) => element.text === "Checking OMD…" && element.attr["aria-live"] === "polite"));
  finish(false);
  await settle();
  assert.equal(button.text, "Check OMD connection");
  assert.equal(button.disabled, false);
  assert.ok(h.content.all().some((element) => element.text === "OMD installation is incomplete."));
});

test("a failed engine check replaces progress with recovery instructions and enables retry", async () => {
  const h = harness(async () => { throw new Error("check failed"); });
  h.modal.onOpen();
  await settle();
  await h.content.button("Check OMD connection").action();
  assert.equal(h.content.button("Check OMD connection").disabled, false);
  assert.ok(h.content.all().some((element) => element.text.includes("Could not check OMD.")));
  assert.equal(h.content.all().some((element) => element.text === "Checking OMD…"), false);
});

test("clipboard success and failure produce visible feedback without claiming installation", async () => {
  for (const fail of [false, true]) {
    const h = harness(async () => false, async () => { if (fail) throw new Error("clipboard unavailable"); });
    h.modal.onOpen();
    await settle();
    await openHomebrewOptions(h);
    assert.equal(h.content.button("Copy install command").disabled, false);
    await h.content.button("Copy install command").action();
    const expected = fail ? "Copy failed. Select and copy the command above." : "Command copied. Paste it into Terminal and press Return.";
    assert.ok(h.content.all().some((element) => element.text === expected && element.attr.role === "status"));
    assert.equal(h.content.button("Copy install command").disabled, false);
    assert.deepEqual(h.notices, [], "copy feedback stays local rather than adding a second toast");
    assert.ok(h.content.button("Check OMD connection"));
    assert.equal(h.content.all().some((element) => element.text.startsWith("OMD ready.")), false);
  }
});


test("a closed window ignores an in-flight connection result", async () => {
  let finish!: (value: boolean) => void;
  const h = harness(() => new Promise((resolve) => { finish = resolve; }));
  h.modal.onOpen();
  const button = h.content.button("Checking…");
  h.modal.onClose();
  finish(true);
  await settle();
  assert.equal(button.text, "Checking…", "closed UI must not become a capture action");
  assert.equal(h.content.all().some((element) => element.text.startsWith("OMD ready.")), false);
});

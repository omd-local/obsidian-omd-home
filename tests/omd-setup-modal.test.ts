import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

class Element {
  children: Element[] = [];
  buttons: Button[] = [];
  text = "";
  href = "";
  constructor(options: { text?: string; href?: string } = {}) { Object.assign(this, options); }
  createEl(_tag: string, options = {}): Element {
    const element = new Element(options);
    this.children.push(element);
    return element;
  }
  createDiv(): Element { return this.createEl("div"); }
  empty(): void { this.children = []; this.buttons = []; }
  setText(text: string): void { this.text = text; }
  all(): Element[] { return [this, ...this.children.flatMap((element) => element.all())]; }
  button(label: string): Button {
    const button = this.all().flatMap((element) => element.buttons).find((item) => item.text === label);
    assert.ok(button, "Missing " + label + " button");
    return button;
  }
}
class Button {
  text = "";
  disabled = false;
  action: () => unknown = () => {};
  setButtonText(value: string): this { this.text = value; return this; }
  setDisabled(value: boolean): this { this.disabled = value; return this; }
  setCta(): this { return this; }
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
  const modal = new Function("Modal", "Notice", "Setting", "findHomebrew", "spawnProcess", "process", "navigator", "OMD_INSTALL_GUIDE_URL",
    compiled + "\nreturn new OmdSetupModal(arguments[8]);")(
    class {
      contentEl = new Element();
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
    "https://github.com/omd-local/markdown-everything#quick-start", plugin,
  );
  return { modal, content: modal.contentEl as Element, copied, checks, captured: () => captured };
}

test("missing Homebrew offers its official installer before enabling the OMD command", async () => {
  let available = false;
  const h = harness("darwin", async () => available ? "/usr/local/bin/brew" : null);
  h.modal.onOpen();
  await Promise.resolve();
  assert.ok(h.content.all().some((element) => element.href === "https://brew.sh/"));
  assert.equal(h.content.button("Copy install command").disabled, true);
  available = true;
  h.content.button("Check Homebrew").action();
  await Promise.resolve();
  assert.equal(h.content.button("Copy install command").disabled, false);
});

test("copying never installs OMD and only a successful capability check enables Capture", async () => {
  const h = harness("darwin", async () => "/opt/homebrew/bin/brew");
  h.modal.onOpen();
  await Promise.resolve();
  await h.content.button("Copy install command").action();
  assert.deepEqual(h.copied, ["brew install omd-local/omd/omd"]);
  h.checks.push(false, true);
  await h.content.button("Check again").action();
  assert.ok(h.content.all().some((element) => element.text === "OMD installation is incomplete."));
  await h.content.button("Check again").action();
  await h.content.button("Capture URL or file").action();
  assert.equal(h.captured(), true);
});

test("closing during Homebrew detection prevents stale modal updates", async () => {
  let finish!: (value: string | null) => void;
  const h = harness("darwin", () => new Promise((resolve) => { finish = resolve; }));
  h.modal.onOpen();
  h.modal.onClose();
  finish(null);
  await Promise.resolve();
  assert.equal(h.content.all().some((element) => element.href === "https://brew.sh/"), false);
});

test("other desktop systems use the CLI route without probing Homebrew", () => {
  const h = harness("linux", async () => { assert.fail("Unexpected Homebrew detection"); });
  h.modal.onOpen();
  assert.ok(h.content.all().some((element) => element.href.endsWith("markdown-everything#quick-start")));
});

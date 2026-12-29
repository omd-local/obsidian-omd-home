import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import ts from "typescript";
import { looksCapturable, registeredCommandRefs } from "../src/omnibox-utils.ts";

type Harness = Record<string, any>;
type ElementOptions = { text?: string; attr?: Record<string, string> };

function loadMethods(file: string, names: string[], dependencies: Record<string, unknown> = {}): Harness {
  const source = ts.createSourceFile(file, readFileSync(resolve(file), "utf8"), ts.ScriptTarget.Latest, true);
  const members = source.statements.flatMap((node) => ts.isClassDeclaration(node) ? [...node.members] : []);
  const methods = names.map((name) => {
    const member = members.find((node) => node.name?.getText(source) === name);
    assert.ok(member, `Missing production member ${name}`);
    return member.getText(source);
  });
  const compiled = ts.transpileModule(`class Harness { ${methods.join("\n")} }`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  return new Function(...Object.keys(dependencies), `${compiled}\nreturn new Harness();`)(
    ...Object.values(dependencies),
  ) as Harness;
}

class FakeElement {
  hidden = false;
  text = "";
  children: FakeElement[] = [];
  attributes: Record<string, string> = {};
  listeners = new Map<string, () => void>();

  empty(): void { this.children = []; this.text = ""; }

  contains(other: FakeElement): boolean {
    return this === other || this.children.some((child) => child.contains(other));
  }

  createDiv(options: ElementOptions = {}): FakeElement { return this.createEl("div", options); }
  createSpan(options: ElementOptions = {}): FakeElement { return this.createEl("span", options); }

  createEl(_tag: string, options: ElementOptions = {}): FakeElement {
    const child = new FakeElement();
    child.text = options.text ?? "";
    child.attributes = options.attr ?? {};
    this.children.push(child);
    return child;
  }

  addEventListener(event: string, action: () => void): void { this.listeners.set(event, action); }

  append(text: string): void {
    const child = new FakeElement();
    child.text = text;
    this.children.push(child);
  }

  visibleText(): string[] {
    return this.hidden ? [] : [this.text, ...this.children.flatMap((child) => child.visibleText())].filter(Boolean);
  }
}

function previewHarness(): Harness {
  const box = loadMethods("src/omnibox.ts", ["preview", "showRows", "setResultsVisible"], {
    looksCapturable,
    registeredCommandRefs,
  });
  const results = new FakeElement();
  const resultPanel = new FakeElement();
  resultPanel.children.push(results);
  Object.assign(box, {
    input: { value: "" },
    results,
    resultPanel,
    commands: { commands: {}, executeCommandById: () => true },
    app: {
      workspace: { openLinkText() {} },
      vault: { getFileByPath: (path: string) => box.searchVault("").find((file: { path: string }) => file.path === path) ?? null },
    },
    searchVault: () => [],
    createPinButton() {},
  });
  return box;
}

test("unmatched note searches explain both the empty result and what Enter does", async () => {
  const box = previewHarness();
  box.input.value = "missing note";
  await box.preview();

  assert.equal(box.resultPanel.hidden, false);
  assert.ok(box.results.visibleText().includes("No matching notes"));
  assert.match(box.results.visibleText().join(" "), /Enter to ask your vault/u);
});

test("note search previews distinguish opening a result from asking with Enter", async () => {
  const box = previewHarness();
  const opened: string[] = [];
  const file = { basename: "Orchid care", path: "Inbox/Orchid care.md" };
  box.app.workspace.openLinkText = (path: string) => { opened.push(path); };
  box.searchVault = () => [file];
  box.input.value = "orchid";
  await box.preview();

  assert.match(box.results.visibleText().join(" "), /Choose a note to open it/u);
  assert.match(box.results.visibleText().join(" "), /Enter to ask your vault/u);
  assert.deepEqual(opened, []);
  const row = box.results.children.flatMap((child: FakeElement) => child.children)
    .find((child: FakeElement) => child.listeners.has("click"));
  assert.ok(row);
  row.listeners.get("click")?.();
  assert.deepEqual(opened, [file.path]);
  assert.equal(box.resultPanel.hidden, true);
});

test("command previews describe command execution and never suggest asking the vault", async () => {
  const box = previewHarness();
  const executed: string[] = [];
  box.commands = {
    commands: { sync: { id: "omd:sync", name: "Sync calendar" } },
    executeCommandById(id: string) { executed.push(id); return true; },
  };
  box.input.value = ">sync";
  await box.preview();

  assert.match(box.results.visibleText().join(" "), /Enter to run the first matching command/u);
  assert.doesNotMatch(box.results.visibleText().join(" "), /ask your vault/u);
  assert.deepEqual(executed, []);
  box.results.children.find((child: FakeElement) => child.listeners.has("click"))?.listeners.get("click")?.();
  assert.deepEqual(executed, ["omd:sync"]);
});

test("unmatched commands keep an actionable empty result visible", async () => {
  const box = previewHarness();
  box.input.value = ">missing command";
  await box.preview();

  assert.equal(box.resultPanel.hidden, false);
  assert.ok(box.results.visibleText().includes("No matching commands"));
  assert.match(box.results.visibleText().join(" "), /Try another command name/u);
  assert.doesNotMatch(box.results.visibleText().join(" "), /ask your vault/u);
});

test("capture, quick-note and explicit question inputs retain their suppressed search preview", async () => {
  const box = previewHarness();
  box.searchVault = () => { assert.fail("Structured input must not run the note preview"); };
  for (const value of ["", "+New note", "@Question", "https://example.com", "/Users/test/file.pdf"]) {
    box.input.value = value;
    await box.preview();
    assert.equal(box.resultPanel.hidden, true, value);
  }
});

test("the empty review pane names the visible Review action in OMD Inbox", () => {
  const view = loadMethods("src/enrichment/review-view.ts", ["renderEmpty"]);
  view.contentEl = new FakeElement();
  view.renderEmpty();
  assert.match(view.contentEl.visibleText().join(" ").replace(/\s+/gu, " "), /Choose Review on an OMD Inbox note/u);
});

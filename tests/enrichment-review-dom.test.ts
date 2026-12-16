import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = ts.createSourceFile("review-view.ts", readFileSync("src/enrichment/review-view.ts", "utf8"), ts.ScriptTarget.Latest, true);
const declaration = source.statements.find(ts.isClassDeclaration);
assert.ok(declaration);
const helpers = source.statements.filter(ts.isFunctionDeclaration).map((statement) => statement.getText(source));
const compiled = ts.transpileModule([...helpers, declaration.getText(source).replace("export class", "class")].join("\n"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;

// Each call has distinct constructors, like separate Obsidian pop-out windows.
function createDocument() {
  const Element = runInNewContext(`(class HTMLElement {
    nodeType = 1;
    namespaceURI = "http://www.w3.org/1999/xhtml";
    children = [];
    dataset = {};
    attributes = {};
    listeners = {};
    checked = false;
    constructor(document, tagName = "div", options = {}) {
      this.ownerDocument = document;
      this.tagName = tagName.toUpperCase();
      Object.assign(this, options);
    }
    instanceOf(type) {
      return this.namespaceURI === "http://www.w3.org/1999/xhtml" &&
        (type.name === "HTMLElement" || this.tagName === (type.name === "HTMLInputElement" ? "INPUT" : "BUTTON"));
    }
    createEl(tagName, options) {
      const child = new this.constructor(this.ownerDocument, tagName, options);
      this.children.push(child);
      return child;
    }
    createDiv(options) { return this.createEl("div", options); }
    createSpan(options) { return this.createEl("span", options); }
    setAttribute(name, value) { this.attributes[name] = value; }
    getAttribute(name) { return name === "data-omd-focus-key" ? this.dataset.omdFocusKey ?? null : this.attributes[name] ?? null; }
    addEventListener(name, listener) { this.listeners[name] = listener; }
    contains(element) { return this === element || this.children.some(child => child.contains(element)); }
    querySelectorAll() { return this.children.flatMap(child => [child, ...child.querySelectorAll()]).filter(child => child.dataset.omdFocusKey); }
    all() { return [this, ...this.children.flatMap(child => child.all())]; }
  })`);
  const document = { activeElement: null as unknown, defaultView: { HTMLElement: Element } };
  return { document, Element, element: (tagName = "div") => new Element(document, tagName) };
}

function harness(copy: (text: string) => Promise<void> = async () => {}) {
  const notices: string[] = [];
  const View = new Function("ItemView", "Notice", "navigator", "toggleEnrichmentSelection", "HTMLElement", "HTMLInputElement", "HTMLButtonElement",
    `${compiled}\nreturn EnrichmentReviewView;`)(
    class {},
    class { constructor(message: string) { notices.push(message); } },
    { clipboard: { writeText: copy } },
    (selection: { selectedIds: Record<string, boolean> }, id: string, selected: boolean) => ({
      ...selection, selectedIds: { ...selection.selectedIds, [id]: selected },
    }),
    class HTMLElement {}, class HTMLInputElement {}, class HTMLButtonElement {},
  );
  const view = Object.create(View.prototype);
  view.state = { phase: "review" };
  view.selection = { selectedIds: { suggestion: false }, summaryDraft: "A reviewed summary." };
  view.render = () => { view.renders = (view.renders ?? 0) + 1; };
  return { view, notices };
}

test("suggestion controls toggle once and links remain independent in either window", () => {
  for (const realm of [createDocument(), createDocument()]) {
    const { view } = harness();
    const parent = realm.element();
    let opened = "";
    view.callbacks = { onOpenPath: (path: string) => { opened = path; } };
    view.renderSuggestionSection(parent, "Related notes", [{ id: "suggestion", kind: "existing-link", label: "Related", path: "Related.md" }]);
    const nodes = parent.all();
    const row = nodes.find((node: { cls?: string }) => node.cls?.includes("is-selectable"));
    const checkbox = nodes.find((node: { tagName: string }) => node.tagName === "INPUT");
    const button = nodes.find((node: { tagName: string }) => node.tagName === "BUTTON");
    const label = nodes.find((node: { cls?: string }) => node.cls === "omd-enrichment-item-label");
    row.listeners.click({ target: label });
    assert.equal(view.selection.selectedIds.suggestion, true);
    checkbox.checked = false;
    checkbox.listeners.change();
    row.listeners.click({ target: checkbox });
    assert.equal(view.selection.selectedIds.suggestion, false, "checkbox bubbling must not toggle a second time");
    row.listeners.click({ target: button });
    assert.equal(view.selection.selectedIds.suggestion, false);
    button.listeners.click({ stopPropagation() {} });
    assert.equal(opened, "Related.md");
    assert.equal(view.renders, 2);
  }
});

test("focus survives a move between documents while outside and non-HTML targets are ignored", () => {
  const original = createDocument();
  const popup = createDocument();
  const { view } = harness();
  const parent = popup.element();
  view.contentEl = parent;
  const adopted = original.element("button");
  assert.notEqual(original.Element, popup.Element);
  assert.equal(adopted instanceof popup.Element, false);
  adopted.ownerDocument = popup.document;
  adopted.dataset.omdFocusKey = "summary:copy";
  parent.children.push(adopted);
  popup.document.activeElement = adopted;
  assert.equal(view.currentFocusKey(), "summary:copy");
  assert.equal(view.findFocusableByKey("summary:copy"), adopted);

  const outside = popup.element("button");
  outside.dataset.omdFocusKey = "outside";
  popup.document.activeElement = outside;
  assert.equal(view.currentFocusKey(), null);
  const svg = parent.createEl("svg");
  svg.namespaceURI = "http://www.w3.org/2000/svg";
  svg.dataset.omdFocusKey = "svg";
  popup.document.activeElement = svg;
  assert.equal(view.currentFocusKey(), null);
  assert.equal(view.findFocusableByKey("svg"), null);
  popup.document.activeElement = null;
  assert.equal(view.currentFocusKey(), null);
});

test("summary copy keeps the complete draft and reports success or a recoverable failure", async () => {
  const copied: string[] = [];
  const success = harness(async (text) => { copied.push(text); });
  await success.view.copySummary();
  assert.deepEqual(copied, ["A reviewed summary."]);
  assert.deepEqual(success.notices, ["Summary copied."]);
  success.view.selection.summaryDraft = "  ";
  await success.view.copySummary();
  assert.equal(copied.length, 1);

  const failure = harness(async () => { throw new Error("clipboard denied"); });
  await failure.view.copySummary();
  assert.deepEqual(failure.notices, ["Could not copy the summary."]);
  assert.equal(failure.view.selection.summaryDraft, "A reviewed summary.");
});

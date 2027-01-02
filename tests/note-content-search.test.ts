import assert from "node:assert/strict";
import test from "node:test";
import type { TFile } from "obsidian";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import { BodySearchController, bodySearchLocatorMatches, noteBody, type BodySearchLocator, type BodySearchState } from "../src/note-content-search-model.ts";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((yes) => { resolve = yes; });
  return { promise, resolve };
}

function harness(contents: Record<string, string>, options: Partial<ConstructorParameters<typeof BodySearchController>[2]> = {}) {
  const files = new Map<string, TFile>();
  const bodies = new Map<TFile, string>();
  const states: BodySearchState[] = [];
  let reads = 0;
  let activeReads = 0;
  let maxReads = 0;
  let intercept: ((file: TFile) => Promise<string>) | null = null;
  function add(path: string, text: string) {
    const file = { path, basename: path.replace(/^.*\//u, "").replace(/\.md$/u, ""), stat: { mtime: 1, size: text.length } } as TFile;
    files.set(path, file); bodies.set(file, text); return file;
  }
  for (const [path, text] of Object.entries(contents)) add(path, text);
  const vault = {
    getMarkdownFiles: () => [...files.values()],
    getFileByPath: (path: string) => files.get(path) ?? null,
    async cachedRead(file: TFile) {
      reads += 1; activeReads += 1; maxReads = Math.max(maxReads, activeReads);
      try { return intercept ? await intercept(file) : bodies.get(file)!; }
      finally { activeReads -= 1; }
    },
  };
  const controller = new BodySearchController(vault, (state) => states.push(state), {
    debounceMs: 0, yieldControl: async () => {},
    schedule(callback, delay) { const timer = setTimeout(callback, delay); return () => clearTimeout(timer); },
    ...options,
  });
  return { files, bodies, vault, states, controller, add, setRead: (fn: typeof intercept) => { intercept = fn; },
    get reads() { return reads; }, get maxReads() { return maxReads; },
    get state() { return states.at(-1)!; },
  };
}

async function settle(h: ReturnType<typeof harness>, kind: BodySearchState["kind"] = "ready") {
  for (let i = 0; i < 100; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1));
    if (h.state?.kind === kind) return h.state;
  }
  assert.fail(`Did not reach ${kind}: ${JSON.stringify(h.state)}`);
}

async function waitUntil(predicate: () => boolean, message: string) {
  for (let i = 0; i < 100; i += 1) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 1));
  }
  assert.fail(message);
}

test("count and displayed paths share one snapshot after rename and move", async () => {
  const h = harness({ "Inbox/A.md": "Orchid station", "Reviewed/B.md": "Orchid station" });
  h.controller.setQuery("Orchid station"); await settle(h);
  assert.equal(h.state.results.length, 2);
  for (const file of [...h.files.values()]) {
    h.files.delete(file.path); file.path = `Filed/${file.basename}-renamed.md`; file.stat.mtime += 1; h.files.set(file.path, file);
  }
  h.controller.invalidate();
  assert.equal(h.state.kind, "updating"); assert.deepEqual(h.state.results, []);
  const updated = await settle(h);
  assert.equal(updated.results.length, 2);
  assert.deepEqual(updated.results.map((hit) => hit.path), ["Filed/A-renamed.md", "Filed/B-renamed.md"]);
  h.controller.dispose();
});

test("frontmatter and paths do not count as body hits, while Chinese and literal punctuation do", async () => {
  assert.equal(noteBody("\uFEFF---\r\nsource: Orchid station\r\n---\r\n兰花站 uses [literal]."), "兰花站 uses [literal].");
  assert.equal(noteBody("---\n---\nbody"), "body");
  assert.equal(noteBody("---\r\n...\r\nbody"), "body");
  assert.equal(noteBody("---\nunterminated body"), "---\nunterminated body");
  const h = harness({ "Orchid station.md": "---\nsource: Orchid station\n---\nUnrelated body", "WS4-ZH.md": "兰花站周二使用蓝色钥匙。 [literal] <script>" });
  h.controller.setQuery("Orchid station"); await settle(h); assert.equal(h.state.results.length, 0);
  h.controller.setQuery("兰花站周二使用蓝色钥匙"); await settle(h); assert.equal(h.state.results.length, 1);
  h.controller.setQuery("[literal] <script>"); await settle(h); assert.equal(h.state.results.length, 1);
  h.controller.setQuery("content:兰花站"); await settle(h); assert.equal(h.state.results.length, 0);
  h.controller.dispose();
});

test("body hits retain exact original Markdown coordinates without retaining note buffers", async () => {
  for (const markdown of ["before needle after", "\uFEFF---\r\nsource: other\r\n---\r\n中文😀 needle 后文", "\uFEFF中文😀 needle"]) {
    const h = harness({ "A.md": markdown });
    try {
      h.controller.setQuery("NEEDLE"); await settle(h);
      const hit = h.state.results[0];
      const start = markdown.indexOf("needle");
      assert.deepEqual(Reflect.get(hit, "locator"), { start, end: start + 6, quote: "needle", mtime: 1, size: markdown.length });
      assert.deepEqual(Object.keys(hit).sort(), ["file", "locator", "path", "snippet"]);
    } finally { h.controller.dispose(); }
  }
});

test("unmappable and oversized hits remain searchable without a guessed locator", async () => {
  for (const [markdown, query] of [["İ before needle", "needle"], ["n".repeat(1025), "n".repeat(1025)]]) {
    const h = harness({ "A.md": markdown });
    try {
      h.controller.setQuery(query); await settle(h);
      assert.equal(h.state.results.length, 1);
      assert.equal(Reflect.get(h.state.results[0], "locator"), undefined);
    } finally { h.controller.dispose(); }
  }
  const h = harness({ "A.md": "A needle Z" }, { bodyText: (markdown) => markdown.replace("A ", "").replace(" Z", "") });
  try {
    h.controller.setQuery("needle"); await settle(h);
    assert.equal(h.state.results.length, 1); assert.equal(Reflect.get(h.state.results[0], "locator"), undefined);
  } finally { h.controller.dispose(); }
});

test("scans retain bounded first-hit locations while fresh validation rejects ambiguous case variants", async () => {
  for (const markdown of ["needle and needle", "needle and NEEDLE"]) {
    const h = harness({ "A.md": markdown });
    try {
      h.controller.setQuery("needle"); await settle(h);
      const hit = h.state.results[0];
      assert.equal(h.state.results.length, 1); assert.ok(hit.locator);
      assert.equal(hit.locator.start, 0); assert.equal(hit.locator.quote, "needle");
      assert.equal(bodySearchLocatorMatches(markdown, hit.locator, hit.file), false);
    } finally { h.controller.dispose(); }
  }
});

test("fresh uniqueness checks do not confuse a case-fold expansion in excluded frontmatter with raw offsets", async () => {
  const markdown = "---\nsource: İ\n---\nneedle";
  const h = harness({ "A.md": markdown });
  try {
    h.controller.setQuery("needle"); await settle(h);
    const hit = h.state.results[0]; assert.ok(hit.locator);
    assert.equal(hit.locator.start, markdown.indexOf("needle"));
    assert.equal(bodySearchLocatorMatches(markdown, hit.locator, hit.file), true);
  } finally { h.controller.dispose(); }
});

test("fresh case-folded uniqueness must refer to the original raw range after contextual casing changes", async () => {
  const original = "ΟΣ\u00a0ος";
  const fresh = "ΟΣΑος";
  assert.equal(Buffer.byteLength(original), Buffer.byteLength(fresh));
  const h = harness({ "A.md": original });
  const file = h.files.get("A.md")!; file.stat.size = Buffer.byteLength(original);
  try {
    h.controller.setQuery("ΟΣ"); await settle(h);
    const hit = h.state.results[0]; assert.ok(hit.locator);
    assert.equal(fresh.slice(hit.locator.start, hit.locator.end), hit.locator.quote);
    assert.equal(bodySearchLocatorMatches(fresh, hit.locator, file), false);
  } finally { h.controller.dispose(); }
});

test("same-path replacement identity and unannounced new membership discard an in-flight snapshot", async () => {
  const h = harness({ "A.md": "obsolete" }); const old = h.files.get("A.md")!;
  const pending = deferred<string>(); let blocked = true;
  h.setRead(async (file) => file === old && blocked ? pending.promise : h.bodies.get(file)!);
  h.controller.setQuery("needle"); await new Promise((resolve) => setTimeout(resolve, 5));
  h.add("A.md", "needle"); h.add("B.md", "needle"); blocked = false; pending.resolve("obsolete");
  await settle(h); assert.deepEqual(h.state.results.map((hit) => hit.path), ["A.md", "B.md"]);
  assert.equal(h.states.filter((state) => state.kind === "ready").length, 1); h.controller.dispose();
});

test("create, modify and delete invalidations update the retained query; totals are uncapped", async () => {
  const h = harness({ "A.md": "unrelated" });
  h.controller.setQuery("needle"); await settle(h); assert.equal(h.state.results.length, 0);
  const file = h.add("B.md", "needle"); h.controller.invalidate(); await settle(h); assert.equal(h.state.results.length, 1);
  h.bodies.set(file, "unrelated"); file.stat.mtime += 1; h.controller.invalidate(); await settle(h); assert.equal(h.state.results.length, 0);
  for (let i = 0; i < 65; i += 1) h.add(`Match-${i}.md`, "needle");
  h.controller.invalidate(); await settle(h); assert.equal(h.state.results.length, 65);
  for (const [path] of h.files) if (path.startsWith("Match-")) h.files.delete(path);
  h.controller.invalidate(); await settle(h); assert.equal(h.state.results.length, 0); h.controller.dispose();
});

test("case-insensitive matching excludes hidden paths", async () => {
  const h = harness({ "A.md": "NEEDLE", ".private/B.md": "needle", "Folder/.hidden.md": "needle" });
  h.controller.setQuery("Needle"); await settle(h);
  assert.deepEqual(h.state.results.map((hit) => hit.path), ["A.md"]); assert.equal(h.state.totalFiles, 1); h.controller.dispose();
});

test("a slow obsolete query cannot replace the latest query and read concurrency stays bounded", async () => {
  const h = harness(Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`${i}.md`, i === 0 ? "latest" : "old"])));
  const pending = deferred<string>(); let blocked = true;
  h.setRead(async (file) => blocked ? pending.promise : h.bodies.get(file)!);
  h.controller.setQuery("old"); await new Promise((resolve) => setTimeout(resolve, 5));
  h.controller.setQuery("latest"); blocked = false; pending.resolve("old");
  await settle(h);
  assert.equal(h.state.query, "latest"); assert.equal(h.state.results.length, 1);
  assert.ok(h.maxReads <= 4); h.controller.dispose();
});

test("changed file metadata and deleted identities during reads cannot publish stale rows or false zero", async () => {
  const h = harness({ "A.md": "old" }); const file = h.files.get("A.md")!;
  const pending = deferred<string>(); let first = true;
  h.setRead(async () => { if (first) { first = false; return pending.promise; } return "new"; });
  h.controller.setQuery("new"); await new Promise((resolve) => setTimeout(resolve, 5));
  file.stat.mtime += 1; h.bodies.set(file, "new"); pending.resolve("old");
  await settle(h); assert.equal(h.state.results.length, 1);
  assert.equal(h.states.filter((s) => s.kind === "ready").length, 1);
  h.files.delete("A.md"); h.controller.invalidate(); assert.deepEqual(h.state.results, []);
  await settle(h); assert.equal(h.state.results.length, 0); h.controller.dispose();
});

test("read failures retain an explicit incomplete result and retry can recover", async () => {
  const h = harness({ "A.md": "needle", "B.md": "needle" });
  h.setRead(async (file) => { if (file.path === "B.md") throw new Error("offline file"); return "needle"; });
  h.controller.setQuery("needle"); await settle(h, "incomplete");
  assert.equal(h.state.failedFiles, 1); assert.equal(h.state.results.length, 1);
  h.setRead(null); h.controller.retry(); await settle(h); assert.equal(h.state.results.length, 2); h.controller.dispose();
});

test("identical trimmed queries keep queued, running and ready work while explicit retry still reads again", async () => {
  const h = harness({ "A.md": "needle" }); const pending = deferred<string>();
  h.setRead(() => pending.promise);
  try {
    h.controller.setQuery("needle"); const queued = h.state;
    h.controller.setQuery("  needle  ");
    assert.equal(h.state, queued, "Equivalent input must not replace queued work");
    await waitUntil(() => h.reads === 1, "The queued search did not start");
    h.controller.setQuery("needle "); assert.equal(h.state, queued, "Equivalent input must not cancel in-flight reads");
    pending.resolve("needle"); await settle(h); const ready = h.state; const reads = h.reads;
    h.controller.setQuery(" needle");
    assert.equal(h.state, ready); assert.equal(h.controller.isCurrent(ready), true);
    await new Promise((resolve) => setTimeout(resolve, 5)); assert.equal(h.reads, reads);
    h.controller.retry(); assert.equal(h.state.kind, "indexing"); await settle(h);
    assert.equal(h.reads, reads + 1);
  } finally { pending.resolve("needle"); h.controller.dispose(); }
});

test("cached reads yield in bounded batches instead of scheduling one yield per file", async () => {
  let yields = 0;
  const h = harness(Object.fromEntries(Array.from({ length: 128 }, (_, index) => [`${index}.md`, "needle"])), {
    now: () => 0,
    async yieldControl() { yields += 1; await new Promise((resolve) => setTimeout(resolve, 0)); },
  });
  try {
    h.controller.setQuery("needle"); await settle(h);
    assert.equal(h.state.totalFiles, 128); assert.equal(h.state.results.length, 128);
    assert.ok(yields > 0, "A hot cached scan must still let the event loop run");
    assert.ok(yields <= 16, `A cached batch must not pay for ${yields} per-file yields`);
    assert.ok(h.maxReads <= 4);
  } finally { h.controller.dispose(); }
});

test("elapsed work yields before the file batch limit and disposal cancels a paused scan", async () => {
  const paused = deferred<void>(); let clock = 0; let bodies = 0; let firstYieldAfterBodies = 0; let yields = 0;
  const h = harness(Object.fromEntries(Array.from({ length: 12 }, (_, index) => [`${index}.md`, "needle"])), {
    now: () => clock,
    bodyText(markdown) { bodies += 1; clock += 5; return noteBody(markdown); },
    async yieldControl() { yields += 1; if (!firstYieldAfterBodies) firstYieldAfterBodies = bodies; await paused.promise; },
  });
  try {
    h.controller.setQuery("needle");
    await waitUntil(() => yields > 0, "Elapsed work did not yield before completing the scan");
    assert.ok(firstYieldAfterBodies <= 3, "Expensive bodies must yield before a full file batch");
    assert.ok(h.reads < 12, "A pending shared yield must pause the remaining file queue");
    const reads = h.reads; const published = h.states.length;
    h.controller.dispose(); paused.resolve();
    await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(h.reads, reads); assert.equal(h.states.length, published); assert.ok(h.maxReads <= 4);
  } finally { h.controller.dispose(); paused.resolve(); }
});

test("blank query reads nothing and disposal prevents late publication", async () => {
  const h = harness({ "A.md": "needle" }); h.controller.setQuery("  "); assert.equal(h.reads, 0); assert.equal(h.state.kind, "idle");
  const pending = deferred<string>(); h.setRead(() => pending.promise); h.controller.setQuery("needle");
  await new Promise((resolve) => setTimeout(resolve, 5)); h.controller.dispose(); const count = h.states.length;
  pending.resolve("needle"); await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(h.states.length, count); h.controller.invalidate(); assert.equal(h.states.length, count);
});

type TestListener = (...args: unknown[]) => unknown;
class Element {
  readonly tag: string;
  readonly className: string;
  readonly attributes: Record<string, string>;
  readonly ownerDocument: { activeElement: Element | null };
  parent: Element | null = null;
  children: Element[] = [];
  rootConnected = false;
  private isHidden = false;
  disabled = false;
  value = "";
  text = "";
  readonly listeners = new Map<string, TestListener[]>();
  constructor(tag = "div", options: { cls?: string; text?: string; attr?: Record<string, string> } = {},
    ownerDocument: { activeElement: Element | null } = { activeElement: null }) {
    this.tag = tag; this.className = options.cls ?? ""; this.text = options.text ?? ""; this.attributes = options.attr ?? {};
    this.ownerDocument = ownerDocument;
  }
  get isConnected(): boolean { return this.parent ? this.parent.isConnected : this.rootConnected; }
  get hidden(): boolean { return this.isHidden; }
  set hidden(value: boolean) {
    this.isHidden = value;
    if (value && this.contains(this.ownerDocument.activeElement)) this.ownerDocument.activeElement = null;
  }
  get textContent(): string { return this.text + this.children.map((child) => child.textContent).join(""); }
  set innerHTML(_html: string) { assert.fail("note content must render as literal text"); }
  createEl(tag: string, options = {}) { const child = new Element(tag, options, this.ownerDocument); child.parent = this; this.children.push(child); return child; }
  createDiv(options = {}) { return this.createEl("div", options); }
  empty() {
    for (const child of this.children) {
      if (child.contains(this.ownerDocument.activeElement)) this.ownerDocument.activeElement = null;
      child.parent = null;
    }
    this.children = []; this.text = "";
  }
  addClass() {}
  setText(text: string) { this.empty(); this.text = text; }
  addEventListener(name: string, callback: TestListener) { this.listeners.set(name, [...(this.listeners.get(name) ?? []), callback]); }
  emit(name: string) { for (const callback of this.listeners.get(name) ?? []) callback(); }
  closest(selector: string): Element | null { assert.equal(selector, "[hidden]"); return this.hidden ? this : this.parent?.closest(selector) ?? null; }
  contains(element: Element | null): boolean {
    for (let current = element; current; current = current.parent) if (current === this) return true;
    return false;
  }
  focus() { if (this.isConnected && !this.disabled && !this.closest("[hidden]")) this.ownerDocument.activeElement = this; }
  select() {}
  descendants(): Element[] { return this.children.flatMap((child) => [child, ...child.descendants()]); }
}

function modalHarness(contents: Record<string, string>) {
  const h = harness(contents);
  const events = new Map<string, Set<{ name: string; callback: TestListener }>>();
  const opened: Array<{ file: TFile; path: string; isCurrent: () => boolean; locator?: BodySearchLocator }> = [];
  let openResult = true;
  let openHook: (() => void) | null = null;
  let openAction: ((isCurrent: () => boolean) => Promise<boolean>) | null = null;
  let lookupHook: (() => void) | null = null;
  let closed = 0;
  let frontmatterReads = 0;
  const ownerDocument: { activeElement: Element | null } = { activeElement: null };
  const outside = new Element("button", {}, ownerDocument);
  outside.rootConnected = true;
  class TFolder {
    readonly path: string;
    constructor(path: string) { this.path = path; }
  }
  const app = { vault: {
    ...h.vault,
    getFileByPath(path: string) { lookupHook?.(); return h.vault.getFileByPath(path); },
    on(name: string, callback: TestListener) {
      const event = { name, callback }; const refs = events.get(name) ?? new Set(); refs.add(event); events.set(name, refs); return event;
    },
    offref(event: { name: string; callback: TestListener }) { events.get(event.name)?.delete(event); },
  } };
  class Modal {
    readonly app = app;
    readonly modalEl = new Element("div", {}, ownerDocument);
    readonly titleEl = this.modalEl.createEl("h1");
    readonly contentEl = this.modalEl.createDiv();
    shouldRestoreSelection = true;
    constructor() { this.modalEl.rootConnected = true; }
    onOpen() {}
    onClose() {}
    open() { this.onOpen(); }
    close() { this.onClose(); this.modalEl.rootConnected = false; }
  }
  const source = readFileSync(resolve(import.meta.dirname, "../src/note-content-search.ts"), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
  const module = { exports: {} as Record<string, new (...args: any[]) => any> };
  const injectedController = class extends BodySearchController {
    constructor(vault: ConstructorParameters<typeof BodySearchController>[0], publish: ConstructorParameters<typeof BodySearchController>[1], options: ConstructorParameters<typeof BodySearchController>[2]) {
      super(vault, publish, { ...options, debounceMs: 0 });
    }
  };
  new Function("exports", "require", "window", code)(module.exports, (name: string) => {
    if (name === "obsidian") return {
      Modal, TFolder,
      getFrontMatterInfo(text: string) {
        frontmatterReads += 1;
        const body = noteBody(text);
        return { exists: body !== text, contentStart: text.length - body.length };
      },
    };
    assert.equal(name, "./note-content-search-model.ts");
    return { BodySearchController: injectedController };
  }, { setTimeout, clearTimeout });
  const modal = new module.exports.NoteContentSearchModal(app, "needle", {
    async openNote(file: TFile, path: string, isCurrent: () => boolean, locator?: BodySearchLocator) {
      opened.push({ file, path, isCurrent, locator }); openHook?.();
      return openAction ? openAction(isCurrent) : openResult && isCurrent();
    }, closed() { closed += 1; },
  });
  modal.open();
  const descendants = () => (modal.contentEl as Element).descendants();
  return { ...h, modal, opened, events, outside,
    get activeElement() { return ownerDocument.activeElement; },
    get status() { return descendants().find((el) => el.attributes.role === "status")!; },
    get input() { return descendants().find((el) => el.tag === "input")!; },
    get buttons() { return descendants().filter((el) => el.className === "omd-note-content-search-open"); },
    get frontmatterReads() { return frontmatterReads; }, get closed() { return closed; },
    setOpenResult(value: boolean) { openResult = value; }, setOpenHook(fn: typeof openHook) { openHook = fn; },
    setOpenAction(fn: typeof openAction) { openAction = fn; },
    setLookupHook(fn: typeof lookupHook) { lookupHook = fn; },
    folder(path: string) { return new TFolder(path); },
    emitVault(name: string, file: unknown = h.files.values().next().value, oldPath?: string) {
      for (const event of events.get(name) ?? []) event.callback(file, oldPath);
    },
  };
}

async function modalReady(h: ReturnType<typeof modalHarness>, expected: RegExp = /Showing/u) {
  for (let i = 0; i < 100; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1));
    if (expected.test(h.status.text)) return;
  }
  assert.fail(`Unexpected modal status: ${h.status.text}`);
}

test("actual Modal passes the original BOM/frontmatter/CRLF location instead of its normalized snippet", async () => {
  const markdown = "\uFEFF---\r\nsource: other\r\n---\r\n中文😀 needle 后文";
  const h = modalHarness({ "A.md": markdown });
  try {
    await modalReady(h); h.buttons[0].emit("click");
    assert.equal(h.opened.length, 1);
    const start = markdown.indexOf("needle");
    assert.deepEqual(h.opened[0].locator, { start, end: start + 6, quote: "needle", mtime: 1, size: markdown.length });
  } finally { h.modal.close(); }
});

test("actual Modal caps shown rows while preserving total and cleans all listeners on close", async () => {
  const h = modalHarness(Object.fromEntries(Array.from({ length: 65 }, (_, i) => [`Note-${i}.md`, "---\nsource: needle\n---\nneedle <script>"])));
  await modalReady(h);
  assert.match(h.status.text, /Showing 50 of 65 matching notes/u); assert.equal(h.buttons.length, 50);
  assert.equal(h.frontmatterReads, 65); assert.equal(h.status.attributes["aria-live"], "polite");
  assert.ok((h.modal.contentEl as Element).textContent.includes("<script>"));
  const oldButton = h.buttons[0]; h.modal.close(); h.modal.close();
  assert.equal(h.closed, 1); assert.equal([...h.events.values()].reduce((sum, set) => sum + set.size, 0), 0);
  oldButton.emit("click"); assert.equal(h.opened.length, 0);
});

test("actual Modal invalidates retained rows on events and ignores hidden or obsolete buttons", async () => {
  const h = modalHarness({ "A.md": "needle" }); await modalReady(h);
  const row = h.buttons[0]; row.parent!.hidden = true; row.emit("click"); assert.equal(h.opened.length, 0); row.parent!.hidden = false;
  h.emitVault("modify"); assert.match(h.status.text, /Updating/u); assert.equal(h.buttons.length, 0); row.emit("click"); assert.equal(h.opened.length, 0);
  await modalReady(h);
  h.setLookupHook(() => { h.setLookupHook(null); h.input.value = "different"; h.input.emit("input"); });
  h.buttons[0].emit("click"); await modalReady(h, /No notes/u);
  assert.equal(h.opened.length, 0); h.modal.close();
});

test("actual Modal ignores attachment changes without clearing verified rows or rereading notes", async () => {
  const h = modalHarness({ "A.md": "needle" });
  try {
    await modalReady(h); const row = h.buttons[0]; const status = h.status.text; const reads = h.reads;
    for (const name of ["create", "modify", "delete"]) h.emitVault(name, { path: "Attachments/photo.png" });
    h.emitVault("rename", { path: "Attachments/renamed.jpg" }, "Attachments/photo.png");
    assert.equal(h.status.text, status); assert.equal(h.buttons[0], row);
    await new Promise((resolve) => setTimeout(resolve, 5)); assert.equal(h.reads, reads);
  } finally { h.modal.close(); }
});

test("actual Modal retains rename invalidation when either the current or old path is Markdown", async () => {
  const h = modalHarness({ "A.md": "needle" });
  try {
    await modalReady(h); const file = h.files.get("A.md")!;
    h.files.delete("A.md"); file.path = "A.txt"; h.emitVault("rename", file, "A.md");
    assert.match(h.status.text, /Updating/u); assert.equal(h.buttons.length, 0);
    await modalReady(h, /No notes/u);
    file.path = "B.md"; h.files.set(file.path, file); h.emitVault("rename", file, "A.txt");
    await modalReady(h); assert.equal(h.buttons[0].text, "B.md");
  } finally { h.modal.close(); }
});

test("actual Modal retains folder create, delete and rename invalidation for Markdown descendants", async () => {
  const h = modalHarness({ "Notes/A.md": "needle" });
  try {
    await modalReady(h);
    h.add("Added/B.md", "needle"); h.emitVault("create", h.folder("Added"));
    await modalReady(h); assert.match(h.status.text, /Showing 2 of 2/u);
    h.files.delete("Added/B.md"); h.emitVault("delete", h.folder("Added"));
    await modalReady(h); assert.match(h.status.text, /Showing 1 of 1/u);
    const file = h.files.get("Notes/A.md")!; h.files.delete(file.path); file.path = "Moved/A.md"; h.files.set(file.path, file);
    h.emitVault("rename", h.folder("Moved"), "Notes");
    await modalReady(h); assert.equal(h.buttons[0].text, "Moved/A.md");
  } finally { h.modal.close(); }
});

test("actual Modal keeps canceled opens alive and closes successful opens without restoring the prior selection", async () => {
  const h = modalHarness({ "A.md": "needle" }); await modalReady(h);
  h.setOpenResult(false); h.buttons[0].emit("click"); await modalReady(h);
  assert.equal(h.closed, 0); assert.equal(h.opened.length, 1);
  h.setOpenResult(true); h.buttons[0].emit("click");
  for (let i = 0; i < 20 && !h.closed; i += 1) await new Promise((resolve) => setTimeout(resolve, 1));
  assert.equal(h.closed, 1); assert.equal(h.modal.shouldRestoreSelection, false);
});

test("actual Modal ignores an obsolete open settlement without invalidating the latest pending row", async () => {
  for (const firstToFinish of ["old", "latest"]) {
    const h = modalHarness({ "A.md": "needle first", "B.md": "needle second" });
    const first = deferred<boolean>(); const second = deferred<boolean>(); let calls = 0;
    h.setOpenAction((isCurrent) => (++calls === 1 ? first.promise : second.promise).then(() => isCurrent()));
    try {
      await modalReady(h); const [oldRow, latestRow] = h.buttons;
      oldRow.emit("click"); latestRow.emit("click");
      assert.equal(h.opened.length, 2); assert.equal(h.opened[0].isCurrent(), false); assert.equal(h.opened[1].isCurrent(), true);
      if (firstToFinish === "old") {
        first.resolve(true); await new Promise((resolve) => setTimeout(resolve, 1));
        assert.equal(h.closed, 0); assert.equal(h.buttons[1], latestRow); assert.equal(h.opened[1].isCurrent(), true);
        second.resolve(true);
      } else { second.resolve(true); }
      for (let i = 0; i < 20 && !h.closed; i += 1) await new Promise((resolve) => setTimeout(resolve, 1));
      assert.equal(h.closed, 1); assert.equal(h.modal.shouldRestoreSelection, false);
      first.resolve(true); await new Promise((resolve) => setTimeout(resolve, 1)); assert.equal(h.closed, 1);
    } finally { h.modal.close(); }
  }
});

test("actual Modal reports incomplete reads without claiming zero and retry recovers", async () => {
  const h = modalHarness({ "A.md": "needle" });
  h.setRead(async () => { throw new Error("unreadable"); });
  await modalReady(h, /Incomplete search/u);
  assert.match(h.status.text, /1 note could not be read/u); assert.doesNotMatch(h.status.text, /No notes contain/u);
  const retry = (h.modal.contentEl as Element).descendants().find((el) => el.tag === "button" && el.text === "Search again")!;
  assert.equal(retry.hidden, false); h.setRead(null); retry.emit("click"); await modalReady(h);
  assert.equal(h.buttons.length, 1); h.modal.close();
});

test("actual Modal keeps keyboard focus in the query when retry hides its focused action", async () => {
  const h = modalHarness({ "A.md": "needle" });
  h.setRead(async () => { throw new Error("unreadable"); });
  try {
    await modalReady(h, /Incomplete search/u);
    const retry = (h.modal.contentEl as Element).descendants().find((el) => el.tag === "button" && el.text === "Search again")!;
    retry.focus(); assert.equal(h.activeElement, retry);
    retry.emit("click");
    assert.equal(retry.hidden, true); assert.match(h.status.text, /Searching/u);
    assert.equal(h.activeElement, h.input, "hiding the retry action must not leave keyboard focus outside the dialog controls");
    await modalReady(h, /Incomplete search/u);
    assert.equal(h.activeElement, h.input); assert.equal(h.input.value, "needle");
    h.setRead(null); retry.focus(); retry.emit("click");
    assert.equal(h.activeElement, h.input);
    await modalReady(h);
    assert.equal(h.activeElement, h.input); assert.equal(retry.hidden, true); assert.equal(h.buttons.length, 1);
  } finally { h.modal.close(); }
});

test("actual Modal only moves focus when an update hides the focused retry control", async () => {
  const h = modalHarness({ "A.md": "needle" });
  h.setRead(async () => { throw new Error("unreadable"); });
  try {
    await modalReady(h, /Incomplete search/u);
    h.input.focus(); h.emitVault("modify"); assert.equal(h.activeElement, h.input);
    await modalReady(h, /Incomplete search/u);
    h.outside.focus(); h.emitVault("modify"); assert.equal(h.activeElement, h.outside, "background changes must not steal unrelated focus");
    await modalReady(h, /Incomplete search/u);
    const retry = (h.modal.contentEl as Element).descendants().find((el) => el.tag === "button" && el.text === "Search again")!;
    retry.focus(); h.emitVault("modify");
    assert.equal(h.activeElement, h.input);
    await modalReady(h, /Incomplete search/u); assert.equal(h.activeElement, h.input);
  } finally { h.modal.close(); }
});

test("actual Modal ignores a retained retry action after its dialog closes", async () => {
  const h = modalHarness({ "A.md": "needle" });
  h.setRead(async () => { throw new Error("unreadable"); });
  await modalReady(h, /Incomplete search/u);
  const retry = (h.modal.contentEl as Element).descendants().find((el) => el.tag === "button" && el.text === "Search again")!;
  retry.focus(); h.modal.close(); h.outside.focus(); retry.emit("click");
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(h.activeElement, h.outside); assert.equal(h.closed, 1);
});

test("actual Modal close cancels late reads and failed navigation remains retryable", async () => {
  const h = modalHarness({ "A.md": "needle" }); await modalReady(h);
  h.setOpenHook(() => { throw new Error("cannot open"); }); h.buttons[0].emit("click");
  await modalReady(h, /could not be opened/u); assert.equal(h.closed, 0); assert.equal(h.buttons[0].disabled, false);
  const pending = deferred<string>(); h.setRead(() => pending.promise); h.emitVault("modify");
  const status = h.status; const previousText = status.text;
  await new Promise((resolve) => setTimeout(resolve, 5)); h.modal.close(); pending.resolve("needle");
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(status.text, previousText); assert.equal((h.modal.contentEl as Element).children.length, 0);
});

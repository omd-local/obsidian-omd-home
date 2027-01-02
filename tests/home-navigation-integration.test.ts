import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import ts from "typescript";

type Harness = Record<string, any>;

const source = process.env.OMD_QA_SOURCE ?? resolve(import.meta.dirname, '..');
const helperRequire = createRequire(import.meta.url);
// Real production helpers and the complete Omnibox class execute below. Only
// Obsidian DOM, TFile, timers and workspace boundaries are synthetic; no native
// UI, indexing, note-body access or model behavior is claimed by these tests.
const helperSource = process.env.OMD_QA_HELPERS_SOURCE ?? source;
function loadHelper(name: string): Harness {
  const module = { exports: {} as Harness };
  const code = ts.transpileModule(readFileSync(resolve(helperSource, `src/${name}.ts`), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  new Function('exports', 'module', 'require', code)(module.exports, module, (name: string) => {
    assert.equal(name, 'node:os', 'only the existing helper builtin may load');
    return helperRequire(name);
  });
  return module.exports;
}
const utils = loadHelper('omnibox-utils');
const aiHelpers = { ...loadHelper('ai-answer'), ...loadHelper('ai-provider') };
const main = ts.createSourceFile('main.ts', readFileSync(resolve(source, 'src/main.ts'), 'utf8'), ts.ScriptTarget.Latest, true);
const mainClass = main.statements.find((node) => ts.isClassDeclaration(node) && node.name?.text === 'OmdHomePlugin');
assert.ok(mainClass && ts.isClassDeclaration(mainClass));
const methodNames = ['openNoteContentSearch', 'omdSourceOpener', 'renderAiAnswer', 'askOmd'];
const members = methodNames.map((name) => {
  const member = mainClass.members.find((node) => node.name?.getText(main) === name);
  assert.ok(member, `Missing production member ${name}`);
  return member.getText(main);
});
const methodCode = ts.transpileModule(`class NavigationHarness { ${members.join('\n')} }`, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;
const parsed = ts.createSourceFile('omnibox.ts', readFileSync(resolve(source, 'src/omnibox.ts'), 'utf8'), ts.ScriptTarget.Latest, true);
const productionClass = parsed.statements.find((node) => ts.isClassDeclaration(node) && node.name?.text === 'Omnibox');
assert.ok(productionClass, 'the actual Omnibox class must exist');
const classCode = ts.transpileModule(productionClass.getText(parsed).replace(/^export\s+/u, ''), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;

class Element {
  tag: string;
  host: Harness;
  parentElement: Element | null;
  children: Element[];
  attributes: Record<string, string>;
  className: string;
  text: string;
  value: string;
  hidden: boolean;
  disabled: boolean;
  listeners: Map<string, Array<(event: Harness) => unknown>>;
  constructor(tag = 'div', options: Harness = {}, host: Harness) {
    this.tag = tag; this.host = host; this.parentElement = null; this.children = [];
    this.attributes = { ...(options.attr ?? {}) }; this.className = options.cls ?? '';
    this.text = options.text ?? ''; this.value = ''; this.hidden = false; this.disabled = false;
    this.listeners = new Map();
  }
  get isConnected(): boolean {
    let root: Element = this;
    while (root.parentElement) root = root.parentElement;
    return this.host.connectedRoots.has(root);
  }
  get childElementCount() { return this.children.length; }
  get textContent(): string { return this.text + this.children.map((n) => n.textContent).join(''); }
  set textContent(text: string) { this.empty(); this.text = String(text); }
  set innerHTML(_value: string) { assert.fail('rendering must use literal text, not HTML'); }
  createEl(tag: string, options: Harness = {}) { return this.appendChild(new Element(tag, options, this.host)); }
  createDiv(options: Harness = {}) { return this.createEl('div', options); }
  createSpan(options: Harness = {}) { return this.createEl('span', options); }
  appendChild(child: Element) { child.remove(); child.parentElement = this; this.children.push(child); return child; }
  append(text: string) { const child = new Element('#text', { text: String(text) }, this.host); this.appendChild(child); }
  empty() { for (const child of this.children) child.parentElement = null; this.children = []; this.text = ''; }
  remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((n) => n !== this); this.parentElement = null; }
  contains(other: Element): boolean { return this === other || this.children.some((n) => n.contains(other)); }
  setAttribute(name: string, value: string) { this.attributes[name] = String(value); }
  getAttribute(name: string) { return this.attributes[name] ?? null; }
  removeAttribute(name: string) { delete this.attributes[name]; }
  toggleClass(name: string, enabled: boolean) { const c = new Set(this.className.split(/\s+/u).filter(Boolean)); if (enabled) c.add(name); else c.delete(name); this.className = [...c].join(' '); }
  addEventListener(name: string, action: (event: Harness) => unknown) { const list = this.listeners.get(name) ?? []; list.push(action); this.listeners.set(name, list); }
  emit(name: string, event: Harness = {}) { for (const action of [...(this.listeners.get(name) ?? [])]) action({ preventDefault() {}, currentTarget: this, target: this, ...event }); }
  focus() { this.host.focusCalls += 1; this.host.activeElement = this; }
  setSelectionRange() {}
  descendants(): Element[] { return this.children.flatMap((n) => [n, ...n.descendants()]); }
  visible(): boolean { return !this.hidden && (!this.parentElement || this.parentElement.visible()); }
}

function file(path: string, mtime = 1) {
  const basename = path.split('/').at(-1)!.replace(/\.md$/u, '');
  return { path, basename, extension: 'md', stat: { mtime, ctime: 0, size: 0 } };
}
function matches(n: number) { return Array.from({ length: n }, (_, i) => file(`Inbox/needle ${i}.md`, i)); }
function harness(initial: Harness[] = [], commands: Harness = {}): Harness {
  const h: Harness = { files: [...initial], timers: new Map(), events: new Map(), nextTimer: 0,
    focusCalls: 0, activeElement: { sentinel: true }, reads: 0, bodyReads: 0,
    asks: [], opened: [], pinned: new Set(), toggles: [], notices: [], commandsRun: [],
    visibility: [], reentrantVisibility: null, connectedRoots: new Set(), navigations: [], reveals: [], searches: [], activeView: { home: true } };
  const clock = {
    setTimeout(callback: () => void) { const id = ++h.nextTimer; h.timers.set(id, callback); return id; },
    clearTimeout(id: number) { h.timers.delete(id); },
  };
  const app: Harness = {
    commands: { commands, executeCommandById(id: string) { h.commandsRun.push(id); return true; } },
    vault: {
      getMarkdownFiles() { h.reads += 1; return [...h.files]; },
      getFileByPath(path: string) { return h.files.find((f: Harness) => f.path === path) ?? null; },
      read() { h.bodyReads += 1; assert.fail('keyword preview must not read note bodies'); },
      cachedRead() { h.bodyReads += 1; assert.fail('keyword preview must not read note bodies'); },
      on(name: string, callback: () => void) { const ref = { name, callback }; const refs = h.events.get(name) ?? []; refs.push(ref); h.events.set(name, refs); return ref; },
      offref(ref: Harness) { h.events.set(ref.name, (h.events.get(ref.name) ?? []).filter((item: Harness) => item !== ref)); },
    },
    workspace: { openLinkText(...args: unknown[]) { h.opened.push(args); } },
  };
  class MarkdownView {
    file: Harness; editor: Harness; mode: string;
    constructor(note: Harness, text: string, mode = 'source') {
      this.file = note; this.mode = mode;
      const offsetToPos = (offset: number) => {
        const lines = text.slice(0, offset).split('\n');
        return { line: lines.length - 1, ch: lines.at(-1)!.length };
      };
      this.editor = {
        getValue: () => text, offsetToPos,
        setSelection: (from: Harness, to: Harness) => h.selections.push({ from, to }),
        scrollIntoView: (range: Harness, center: boolean) => h.scrolls.push({ range, center }),
      };
    }
    getMode() { return this.mode; }
  }
  h.selections = []; h.scrolls = [];
  h.markdownView = (note: Harness, text: string, mode = 'source') => new MarkdownView(note, text, mode);
  const mainDeps = { ...aiHelpers, ...loadHelper('source-locator'), ...loadHelper('note-content-search-model'), MarkdownView, View: class {}, NoteContentSearchModal: class {
    query: string; actions: Harness; opened = false;
    constructor(_app: Harness, query: string, actions: Harness) { this.query = query; this.actions = actions; h.searches.push(this); }
    open() { this.opened = true; h.onSearchOpen?.(this); }
    close() { this.opened = false; this.actions.closed?.(); }
  }, Notice: class { constructor(message: string) { h.notices.push(message); } } };
  const navigation = new Function(...Object.keys(mainDeps), `${methodCode}\nreturn new NavigationHarness();`)(...Object.values(mainDeps));
  navigation.app = app;
  navigation.unloaded = false;
  navigation.noteNavigationIntent = null;
  navigation.noteContentSearchModals = new Set();
  navigation.copyAiAnswer = () => assert.fail('copy is outside this integration');
  navigation.renderRetrievalDiagnostics = () => {};
  app.workspace.getLeaf = (kind: string | boolean) => ({
    async setViewState(state: Harness) { h.navigations.push({ kind, state }); },
    async openFile(file: Harness) { h.opened.push(file); },
  });
  h.activated = [];
  app.workspace.getActiveViewOfType = () => h.activeView;
  app.workspace.setActiveLeaf = (leaf: Harness, options: Harness) => { h.activated.push({ leaf, options }); h.activeLeaf = leaf; h.activeView = leaf.view; };
  app.workspace.revealLeaf = (leaf: Harness) => { h.reveals.push(leaf); };
  h.navigation = navigation;
  h.app = app;
  const plugin: Harness = {
    manifest: { id: 'omd-home' }, settings: {},
    openNoteContentSearch: navigation.openNoteContentSearch.bind(navigation),
    isNotePinned(path: string) { return h.pinned.has(path); },
    async toggleNotePinned(path: string) { h.toggles.push(path); if (h.pinned.has(path)) h.pinned.delete(path); else h.pinned.add(path); return h.pinned.has(path); },
    async askOmd(query: string, output: Element, signal: AbortSignal) { h.asks.push({ query, signal }); output.createDiv({ text: `answer:${query}` }); },
    openCaptureModal() { assert.fail('preview must not start capture'); },
    captureWithOmd() { assert.fail('preview must not capture'); },
  };
  const dependencies = { createDiv: (options: Harness) => new Element('div', options, h), window: clock,
    Notice: class { constructor(message: string) { h.notices.push(message); } }, setIcon() {},
    captureRequestFromSettings() { assert.fail('keyword tests must not construct capture requests'); }, ...utils };
  const Omnibox = new Function(...Object.keys(dependencies), `${classCode}\nreturn Omnibox;`)(...Object.values(dependencies));
  const box = new Omnibox(app, plugin, (visible: boolean) => { h.visibility.push(visible); h.reentrantVisibility?.(visible); });
  box.render();
  h.connectedRoots.add(box.root);
  h.plugin = plugin; h.box = box; h.root = box.root; h.input = box.input; h.results = box.results; h.panel = box.resultPanel;
  h.emitVault = (name: string) => { for (const ref of [...(h.events.get(name) ?? [])]) ref.callback(); };
  h.flush = async () => {
    let count = 0;
    while (h.timers.size) { assert.ok(++count < 20, 'timers must settle'); const [id, callback] = h.timers.entries().next().value; h.timers.delete(id); callback(); }
    await Promise.resolve(); await Promise.resolve();
  };
  h.query = async (value: string) => { h.input.value = value; h.input.emit('input'); await h.flush(); };
  return h;
}
const byClass = (h: Harness, cls: string): Element[] => h.results.descendants().filter((n: Element) => n.className.split(/\s+/u).includes(cls));
const rows = (h: Harness) => byClass(h, 'omd-result-row').filter((n) => n.textContent !== 'Search note contents');
const bodySearch = (h: Harness) => {
  const button = byClass(h, 'omd-result-row').find((n) => n.textContent === 'Search note contents');
  assert.ok(button, 'the content-search action must exist');
  return button;
};
const pins = (h: Harness) => byClass(h, 'omd-pin-action');
const status = (h: Harness) => h.results.descendants().filter((n: Element) => n.getAttribute('role') === 'status' && n.visible());
function countStatus(h: Harness, text: string) {
  const nodes = status(h); assert.equal(nodes.length, 1, 'exactly one visible live status');
  const node = nodes[0]; assert.equal(node.textContent, text); assert.equal(node.getAttribute('aria-live'), 'polite'); assert.equal(node.getAttribute('aria-atomic'), 'true');
  assert.notEqual(node.tag, 'button'); assert.equal(node.descendants().filter((n: Element) => n.tag === 'button').length, 0, 'live count must not wrap result or pin buttons');
  for (const button of h.results.descendants().filter((n: Element) => n.tag === 'button')) { assert.notEqual(button.getAttribute('role'), 'status'); assert.equal(button.getAttribute('aria-live'), null); }
  assert.equal(h.panel.getAttribute('role'), null); assert.equal(h.results.getAttribute('aria-live'), null);
}
function deferred() {
  let resolve!: (value?: unknown) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<unknown>((yes, no) => { resolve = (value) => yes(value); reject = no; });
  return { promise, resolve, reject };
}
async function settle() { for (let i = 0; i < 8; i += 1) await Promise.resolve(); }
async function fixture(n = 1) {
  const h = harness(matches(n)); await h.query('needle'); return h;
}


function answer(h: Harness, evidence: Harness[] = [{ path: h.files[0]?.path ?? 'Inbox/source.md' }]) {
  const output = new Element('div', {}, h);
  h.connectedRoots.add(output);
  h.navigation.renderAiAnswer(output, {
    provider: 'ollama', model: 'synthetic-model', text: 'Synthetic answer', evidence,
  }, 120, 'synthetic://offline', new Map(h.files.map((note: Harness) => [note.path, note])));
  return output;
}

test('grouped Ask evidence labels two notes as one original source and keeps both real navigation callbacks', async () => {
  const paths = ['A/Clip.md', 'B/Clip.md'];
  const h = harness(paths.map((path) => file(path)));
  const evidence = paths.map((path) => ({ path, title: 'Clip', score: 1, evidence: path, source_group: 'g1' }));
  const output = answer(h, evidence);
  assert.match(output.textContent, /2 notes · 1 source/u);
  const buttons = output.descendants().filter((n) => n.className === 'omd-source-link');
  assert.deepEqual(buttons.map((button) => button.textContent), paths);
  for (const button of buttons) { button.emit('click'); await settle(); }
  assert.deepEqual(h.opened, h.files);
  assert.match(output.textContent, /Source links open notes only/u);
});

test('legacy ungrouped Ask evidence retains the independent source count', async () => {
  const paths = ['A/Clip.md', 'B/Clip.md'];
  const h = harness(paths.map((path) => file(path)));
  const output = answer(h, paths.map((path) => ({ path })));
  assert.match(output.textContent, /2 sources/u);
  assert.doesNotMatch(output.textContent, /2 notes · 1 source/u);
});

test('grouped citation keeps original file identity through rename and refuses a same-name replacement', async () => {
  const original = file('A/Clip.md');
  const other = file('B/Clip.md');
  const h = harness([original, other]);
  const output = answer(h, [original, other].map(({ path }) => ({ path, source_group: 'g1' })));
  const buttons = output.descendants().filter((n) => n.className === 'omd-source-link');
  original.path = 'Moved/Clip.md';
  h.files.push(file('A/Clip.md'));
  buttons[0].emit('click'); await settle();
  assert.deepEqual(h.opened, [original], 'rename may follow only the captured original identity');
  h.files = h.files.filter((candidate: Harness) => candidate !== original);
  h.files.push(file('Moved/Clip.md'));
  buttons[0].emit('click'); await settle();
  assert.deepEqual(h.opened, [original], 'neither old-path nor moved-path replacements may open');
  assert.deepEqual(h.notices, ['This source note is no longer available. Search again to find its current source.']);
});

test('grouped citation rechecks identity after workspace getLeaf reentry', async () => {
  const original = file('A/Clip.md');
  const h = harness([original, file('B/Clip.md')]);
  const output = answer(h, h.files.map(({ path }: Harness) => ({ path, source_group: 'g1' })));
  h.app.workspace.getLeaf = () => {
    h.files = h.files.map((candidate: Harness) => candidate === original ? file(original.path) : candidate);
    return { async openFile(item: Harness) { h.opened.push(item); } };
  };
  sourceButton(output).emit('click'); await settle();
  assert.deepEqual(h.opened, []);
  assert.deepEqual(h.notices, ['This source note is no longer available. Search again to find its current source.']);
});
const sourceButton = (output: Element) => {
  const button = output.descendants().find((n) => n.className === 'omd-source-link');
  assert.ok(button, 'the rendered answer source must exist');
  return button;
};

const quoteButton = (output: Element) => {
  const button = output.descendants().find((n) => n.className === 'omd-source-quote');
  assert.ok(button, 'the explicit original-quote choice must exist');
  return button;
};

test('formal citation selects the fresh raw quote after properties and a captured-file move', async () => {
  const note = file('Inbox/source.md');
  const h = harness([note]);
  const quote = '中文原文 🌱 uses a blue key.';
  const markdown = `---\nstatus: reviewed\n---\n\nBefore.\n\n${quote}\n\nAfter.`;
  const source_anchor = { version: 1, quote, before: 'Before.\n\n', after: '\n\nAfter.' };
  const output = answer(h, [{ path: note.path, source_anchor }]);
  note.path = 'Reviewed/Renamed.md';
  h.files.push(file('Inbox/source.md'));
  h.app.vault.read = async (f: Harness) => { assert.equal(f, note); return markdown; };
  const view = h.markdownView(note, markdown);
  h.app.workspace.getLeaf = () => ({ view, async openFile(f: Harness) { h.opened.push(f); } });
  quoteButton(output).emit('click'); await settle();
  assert.deepEqual(h.opened, [note]);
  assert.deepEqual(h.selections, [{ from: { line: 6, ch: 0 }, to: { line: 6, ch: quote.length } }]);
  assert.equal(h.scrolls.length, 1);
  assert.deepEqual(h.notices, []);
});

test('formal duplicate, edited and reading-mode citations open the source and explain the fallback', async () => {
  const quote = 'Same raw quote.';
  for (const [kind, markdown, mode, reason] of [
    ['duplicate', `${quote}\n\n${quote}`, 'source', /more than once|ambiguous/u],
    ['edited', 'Changed quote.', 'source', /changed|no longer/u],
    ['reading', quote, 'preview', /reading mode/u],
  ]) {
    const note = file('No-manifest/source.md'); const h = harness([note]);
    const output = answer(h, [{ path: note.path, source_anchor: { version: 1, quote, before: '', after: '' } }]);
    h.app.vault.read = async () => markdown;
    const view = h.markdownView(note, markdown, mode);
    h.app.workspace.getLeaf = () => ({ view, async openFile(f: Harness) { h.opened.push(f); } });
    quoteButton(output).emit('click'); await settle();
    assert.deepEqual(h.opened, [note], String(kind));
    assert.deepEqual(h.selections, [], String(kind));
    assert.match(h.notices.join('\n'), reason as RegExp, String(kind));
  }
});

test('formal citation maps raw CRLF and emoji columns into an equivalent normalized editor buffer', async () => {
  const note = file('Raw.md'); const h = harness([note]);
  const quote = '😀原文\r\nSecond line.';
  const markdown = `\uFEFF---\r\nstatus: inbox\r\n---\r\n\r\n${quote}\r\n`;
  const output = answer(h, [{ path: note.path, source_anchor: { version: 1, quote, before: '\uFEFF---\r\nstatus: inbox\r\n---\r\n\r\n', after: '\r\n' } }]);
  h.app.vault.read = async () => markdown;
  const view = h.markdownView(note, markdown.replace(/\r\n/gu, '\n'));
  h.app.workspace.getLeaf = () => ({ view, async openFile(f: Harness) { h.opened.push(f); } });
  quoteButton(output).emit('click'); await settle();
  assert.deepEqual(h.selections, [{ from: { line: 4, ch: 0 }, to: { line: 5, ch: 12 } }]);
  assert.deepEqual(h.notices, []);
});

test('formal citation refuses changed metadata, divergent editor and unreadable source without guessing', async () => {
  for (const scenario of ['metadata', 'editor', 'read-error']) {
    const note = file('Raw.md'); const h = harness([note]); const quote = 'Original raw fact.';
    const output = answer(h, [{ path: note.path, source_anchor: { version: 1, quote, before: '', after: '' } }]);
    h.app.vault.read = async () => { if (scenario === 'read-error') throw new Error('unreadable'); return quote; };
    const view = h.markdownView(note, scenario === 'editor' ? 'Unsaved replacement.' : quote);
    h.app.workspace.getLeaf = () => ({ view, async openFile(f: Harness) {
      h.opened.push(f); if (scenario === 'metadata') f.stat.mtime++;
    } });
    quoteButton(output).emit('click'); await settle();
    assert.deepEqual(h.opened, [note], scenario); assert.deepEqual(h.selections, [], scenario);
    assert.match(h.notices.join('\n'), /could not be checked|changed while/u, scenario);
  }
});

test('the latest formal citation click owns a pending source read and does not activate the old note', async () => {
  const oldNote = file('Old.md'); const newNote = file('New.md'); const h = harness([oldNote, newNote]);
  const source_anchor = { version: 1, quote: 'Fact.', before: '', after: '' };
  const output = answer(h, h.files.map(({ path }: Harness) => ({ path, source_anchor })));
  const buttons = output.descendants().filter((n) => n.className === 'omd-source-quote');
  const pending = deferred();
  h.app.vault.read = async (note: Harness) => note === oldNote ? await pending.promise : 'Fact.';
  const view = h.markdownView(newNote, 'Fact.');
  h.app.workspace.getLeaf = () => ({ view, async openFile(f: Harness) { h.opened.push(f); } });
  buttons[0].emit('click'); await settle();
  buttons[1].emit('click'); await settle();
  pending.resolve('Fact.'); await settle();
  assert.deepEqual(h.opened, [newNote]); assert.equal(h.activated.length, 1);
  assert.equal(h.selections.length, 1); assert.deepEqual(h.notices, []);
});

test('retired formal answers, plugin unload, new searches and replaced files suppress late activation and feedback', async () => {
  for (const scenario of ['retired', 'unload', 'search', 'replacement']) {
    const note = file('Old.md'); const h = harness([note]); const quote = 'Fact.';
    const output = answer(h, [{ path: note.path, source_anchor: { version: 1, quote, before: '', after: '' } }]);
    h.app.vault.read = async () => quote;
    const pending = deferred(); let entered = false;
    const view = h.markdownView(note, quote);
    h.app.workspace.getLeaf = () => ({ view, async openFile(f: Harness, options: Harness) {
      assert.deepEqual(options, { active: false }); h.opened.push(f); entered = true; await pending.promise;
    } });
    quoteButton(output).emit('click'); await settle(); assert.equal(entered, true);
    if (scenario === 'retired') output.empty();
    if (scenario === 'unload') h.navigation.unloaded = true;
    if (scenario === 'search') await h.navigation.openNoteContentSearch('new search');
    if (scenario === 'replacement') h.files = [file(note.path)];
    pending.resolve(); await settle();
    assert.deepEqual(h.activated, [], scenario); assert.deepEqual(h.selections, [], scenario); assert.deepEqual(h.notices, [], scenario);
  }
});

test('the production Ask request binds original file identity before delayed retrieval and model generation', async () => {
  for (const stage of ['retrieval', 'generation']) {
    for (const scenario of ['replacement', 'rename']) {
      const original = file('Original.md'); const h = harness([original]); const quote = 'Original raw fact.';
      const source_anchor = { version: 1, quote, before: '', after: '' };
      const gate = deferred(); let entered = false;
      const preview = { endpoint: 'http://localhost:11434', preview: { evidence: [{ path: original.path }], warnings: [] } };
      const evidence = [{ path: original.path, title: 'Original', score: 1, evidence: quote, source_anchor }];
      Object.assign(h.navigation, {
        settings: { aiProvider: 'ollama', aiModel: 'fixture', aiModels: { ollama: 'fixture' } },
        requireReadyOmdExecutable: async () => '/owned/omd',
        previewLocalAnswer: async () => { if (stage === 'retrieval') { entered = true; await gate.promise; } return preview; },
        executeLocalAnswer: async () => { if (stage === 'generation') { entered = true; await gate.promise; } return { provider: 'ollama', model: 'fixture', text: 'Fact.', evidence }; },
        clearIssue() {},
        reportLocalAiWorkflowIssue(error: Error) { throw error; },
      });
      h.app.vault.read = async () => quote;
      const output = new Element('div', {}, h); h.connectedRoots.add(output);
      const asking = h.navigation.askOmd('Question?', output);
      await settle(); assert.equal(entered, true);
      if (scenario === 'rename') { original.path = 'Moved/Renamed.md'; h.files.push(file('Original.md')); }
      else { h.files = [file('Original.md')]; }
      gate.resolve(); await asking;
      const view = h.markdownView(original, quote);
      h.app.workspace.getLeaf = () => ({ view, async openFile(note: Harness) { h.opened.push(note); } });
      sourceButton(output).emit('click'); await settle();
      assert.deepEqual(h.opened, scenario === 'rename' ? [original] : [], `${stage}/${scenario}`);
      assert.equal(h.selections.length, 0, `${stage}/${scenario}: path links remain note-only`);
      if (scenario === 'replacement') assert.match(h.notices.join('\n'), /no longer available/u);
      if (scenario === 'rename') {
        quoteButton(output).emit('click'); await settle();
        assert.equal(h.selections.length, 1, `${stage}/${scenario}: the chosen raw quote follows the original file`);
      }
    }
  }
});

test('one source with two raw excerpts offers explicit choices instead of selecting a representative passage', async () => {
  const note = file('Two paragraphs.md'); const h = harness([note]);
  const first = 'Orchid station uses a blue key.';
  const second = 'Amber station uses a red card.';
  const markdown = `${first}\n\n${second}`;
  const source_anchors = [
    { version: 1, quote: first, before: '', after: `\n\n${second}` },
    { version: 1, quote: second, before: `${first}\n\n`, after: '' },
  ];
  const output = answer(h, [{ path: note.path, source_anchors, source_anchor: source_anchors[0] }]);
  h.app.vault.read = async () => markdown;
  const view = h.markdownView(note, markdown);
  h.app.workspace.getLeaf = () => ({ view, async openFile(f: Harness) { h.opened.push(f); } });
  sourceButton(output).emit('click'); await settle();
  assert.deepEqual(h.selections, [], 'the path identifies a source, not a model claim-to-paragraph mapping');
  const choices = output.descendants().filter((node) => node.className === 'omd-source-quote');
  assert.deepEqual(choices.map((node) => node.textContent), [`Original quote: ${first}`, `Original quote: ${second}`]);
  choices[1].emit('click'); await settle();
  assert.deepEqual(h.selections, [{ from: { line: 2, ch: 0 }, to: { line: 2, ch: second.length } }]);
});

test('capped title counts, note rows, Pin actions and the body-search action compose without body reads', async () => {
  const h = await fixture(12);
  countStatus(h, 'Showing 7 of 12 title/path matches.');
  assert.equal(rows(h).length, 7); assert.equal(pins(h).length, 7);
  assert.ok(bodySearch(h)); assert.equal(h.reads, 1);
  assert.equal(bodySearch(h).getAttribute('title'), 'Search literal text in Markdown bodies locally. No AI is used.');
  assert.equal(h.bodyReads, 0); assert.deepEqual(h.asks, []); assert.equal(h.focusCalls, 0);
});

test('empty and singular title previews retain one independent body-search action', async () => {
  const h = harness([]); await h.query('needle');
  countStatus(h, 'No matching notes'); assert.equal(rows(h).length, 0); assert.ok(bodySearch(h));
  h.files.push(file('needle.md')); await h.query('needle');
  countStatus(h, 'Showing 1 title/path match.'); assert.equal(rows(h).length, 1); assert.equal(pins(h).length, 1);
});

test('the actual content-search method opens a local search without changing the active leaf', async () => {
  const h = await fixture(2); const button = bodySearch(h);
  button.emit('click'); button.emit('click');
  assert.equal(h.searches.length, 1); assert.equal(button.disabled, true);
  assert.equal(h.searches[0].query, 'needle'); assert.equal(h.searches[0].opened, true);
  await settle();
  assert.equal(h.panel.hidden, false); assert.equal(h.input.value, 'needle');
  assert.deepEqual(h.navigations, []); assert.deepEqual(h.reveals, []);
  assert.equal(h.bodyReads, 0); assert.deepEqual(h.asks, []);
  h.searches[0].close(); assert.equal(h.navigation.noteContentSearchModals.size, 0);
});

test('closing local content search keeps its unchanged Home query and action usable', async () => {
  const h = await fixture(1); const button = bodySearch(h);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    button.emit('click'); await settle();
    assert.equal(h.searches.length, attempt + 1);
    h.searches[attempt].close();
    assert.equal(h.navigation.noteContentSearchModals.size, 0);
    assert.equal(h.input.value, 'needle');
    assert.equal(button.disabled, false);
    assert.equal(button.visible(), true, 'the modal return target must remain visible');
    assert.equal(h.activeElement === button, true, 'cancellation returns keyboard focus to the current action');
    countStatus(h, 'Showing 1 title/path match.');
  }
  assert.deepEqual(h.asks, []); assert.deepEqual(h.navigations, []);
});

test('vault changes retire the old Home action while a local modal is open', async () => {
  for (const event of ['rename', 'delete']) {
    const h = await fixture(1); const oldButton = bodySearch(h);
    oldButton.emit('click'); await settle();
    if (event === 'rename') h.files[0].path = 'Moved/needle.md';
    else h.files = [];
    h.emitVault(event);
    oldButton.emit('click'); await settle();
    assert.equal(h.searches.length, 1, `${event}: a retired action cannot launch`);
    await h.flush();
    h.searches[0].close();
    const currentButton = bodySearch(h);
    assert.equal(h.activeElement === h.input, true, `${event}: a retired trigger returns focus to the query`);
    assert.notEqual(currentButton, oldButton);
    assert.equal(currentButton.visible(), true);
    assert.equal(h.input.value, 'needle');
    currentButton.emit('click'); await settle();
    assert.equal(h.searches.length, 2, `${event}: the current action can reopen`);
    assert.deepEqual(h.asks, []);
    h.searches[1].close();
  }
});

test('closing content search after navigation or Home disposal does not steal focus', async () => {
  for (const scenario of ['opened-note', 'different-view', 'disposed', 'changed-query']) {
    const h = await fixture(1); bodySearch(h).emit('click'); await settle();
    if (scenario === 'opened-note') await h.searches[0].actions.openNote(h.files[0], h.files[0].path, () => true);
    if (scenario === 'different-view') h.activeView = { other: true };
    if (scenario === 'disposed') h.box.dispose();
    if (scenario === 'changed-query') h.input.value = 'changed';
    const activeElement = h.activeElement;
    h.searches[0].close();
    assert.equal(h.activeElement, activeElement, scenario);
    assert.equal(h.focusCalls, 0, scenario);
  }
});

test('closing an older content modal does not move focus behind a remaining modal', async () => {
  const h = await fixture(1); let returns = 0;
  await h.navigation.openNoteContentSearch('needle', () => { returns += 1; });
  await h.navigation.openNoteContentSearch('needle', () => { returns += 1; });
  h.searches[0].close();
  assert.equal(returns, 0);
  h.searches[1].close();
  assert.equal(returns, 1);
});

test('local search launch failure preserves the query and title count while allowing retry', async () => {
  const h = await fixture(1); h.onSearchOpen = () => { throw new Error('synthetic modal failure'); };
  const button = bodySearch(h); button.emit('click'); await settle();
  assert.equal(button.disabled, false); assert.equal(h.panel.hidden, false); assert.equal(h.input.value, 'needle');
  countStatus(h, 'Showing 1 title/path match.');
  assert.deepEqual(h.notices, ['Could not open note-content search. Your query is still available; try again.']);
  assert.equal(h.navigation.noteContentSearchModals.size, 0);
});

test('retained title, Pin and body-search callbacks all reject a changed query before refresh', async () => {
  const h = await fixture(1); const row = rows(h)[0]; const pin = pins(h)[0]; const search = bodySearch(h);
  h.input.value = 'different'; row.emit('click'); pin.emit('click'); search.emit('click'); await settle();
  assert.deepEqual(h.opened, []); assert.deepEqual(h.toggles, []); assert.deepEqual(h.navigations, []);
});

test('a local result opens a current note in a new tab and refuses a replaced identity', async () => {
  const h = await fixture(1); bodySearch(h).emit('click'); await settle();
  const search = h.searches[0]; const note = h.files[0];
  await search.actions.openNote(note, note.path, () => true);
  assert.deepEqual(h.opened, [note]);
  h.files = [file(note.path, 5)];
  await search.actions.openNote(note, note.path, () => true);
  assert.deepEqual(h.opened, [note]);
});

function localLocator(note: Harness, text: string, quote = 'needle') {
  const start = text.indexOf(quote);
  return { start, end: start + quote.length, quote, mtime: note.stat.mtime, size: note.stat.size };
}
async function localPassageFixture(text = '前文😀\nneedle 后文', mode = 'source') {
  const h = await fixture(1); const note = h.files[0]; note.stat.size = text.length;
  bodySearch(h).emit('click'); await settle();
  const view = h.markdownView(note, text, mode);
  h.app.vault.read = async () => { h.bodyReads += 1; return text; };
  h.app.workspace.getLeaf = () => ({ view, async openFile(file: Harness) { h.opened.push(file); } });
  return { h, note, view, text, search: h.searches[0], locator: localLocator(note, text) };
}

test('local body result selects its revalidated original quote in the reached editor', async () => {
  const { h, note, search, locator } = await localPassageFixture();
  assert.equal(await search.actions.openNote(note, note.path, () => true, locator), true);
  assert.equal(h.bodyReads, 1); assert.deepEqual(h.opened, [note]);
  assert.deepEqual(h.selections, [{ from: { line: 1, ch: 0 }, to: { line: 1, ch: 6 } }]);
  assert.deepEqual(h.scrolls, [{ range: h.selections[0], center: true }]);
});

test('local body result opens normally when the quote, metadata, editor or reading mode cannot validate', async () => {
  for (const kind of ['quote', 'duplicate', 'metadata', 'editor', 'reading', 'read-error']) {
    const { h, note, view, search, locator, text } = await localPassageFixture();
    if (kind === 'quote') h.app.vault.read = async () => text.replace('needle', 'other!');
    if (kind === 'duplicate') h.app.vault.read = async () => `${text} needle`;
    if (kind === 'metadata') note.stat.mtime += 1;
    if (kind === 'editor') view.editor.getValue = () => `${text} unsaved`;
    if (kind === 'reading') view.mode = 'preview';
    if (kind === 'read-error') h.app.vault.read = async () => { throw new Error('unreadable'); };
    assert.equal(await search.actions.openNote(note, note.path, () => true, locator), true, kind);
    assert.deepEqual(h.opened, [note], kind); assert.deepEqual(h.selections, [], kind);
  }
});

test('fresh repeated literal or case-variant body quotes open the note without selecting', async () => {
  for (const text of ['needle and needle', 'needle and NEEDLE']) {
    const { h, note, search, locator } = await localPassageFixture(text);
    assert.equal(await search.actions.openNote(note, note.path, () => true, locator), true);
    assert.deepEqual(h.opened, [note]); assert.deepEqual(h.selections, []); assert.deepEqual(h.scrolls, []);
  }
});

test('a unique contextual case-folded match elsewhere cannot validate the old raw passage', async () => {
  const original = 'ΟΣ\u00a0ος'; const fresh = 'ΟΣΑος';
  assert.equal(Buffer.byteLength(original), Buffer.byteLength(fresh));
  const { h, note, search } = await localPassageFixture(fresh);
  const locator = localLocator(note, original, 'ΟΣ');
  assert.equal(await search.actions.openNote(note, note.path, () => true, locator), true);
  assert.deepEqual(h.opened, [note]); assert.deepEqual(h.selections, []); assert.deepEqual(h.scrolls, []);
});

test('CRLF normalized editor buffers and a missing Markdown editor fall back to normal opening', async () => {
  for (const kind of ['normalized-crlf', 'other-view']) {
    const { h, note, view, search, locator, text } = await localPassageFixture('前文😀\r\nneedle 后文');
    if (kind === 'normalized-crlf') view.editor.getValue = () => text.replace(/\r\n/gu, '\n');
    else h.app.workspace.getLeaf = () => ({ view: {}, async openFile(file: Harness) { h.opened.push(file); } });
    assert.equal(await search.actions.openNote(note, note.path, () => true, locator), true, kind);
    assert.deepEqual(h.opened, [note]); assert.deepEqual(h.selections, []);
  }
});

test('the latest local click owns navigation regardless of fresh-read completion order', async () => {
  for (const firstToFinish of ['old', 'latest']) {
    const { h, note, search, locator, text } = await localPassageFixture();
    const first = deferred(); const second = deferred(); let reads = 0;
    h.app.vault.read = () => ++reads === 1 ? first.promise : second.promise;
    const oldOpening = search.actions.openNote(note, note.path, () => true, locator);
    const latestOpening = search.actions.openNote(note, note.path, () => true, locator);
    if (firstToFinish === 'old') {
      first.resolve(text);
      assert.equal(await oldOpening, false); assert.deepEqual(h.opened, []);
      second.resolve(text);
      assert.equal(await latestOpening, true);
    } else {
      second.resolve(text);
      assert.equal(await latestOpening, true);
      first.resolve(text);
      assert.equal(await oldOpening, false);
    }
    assert.deepEqual(h.opened, [note]); assert.equal(h.selections.length, 1);
  }
});

test('only the latest completed local open may activate its tab, regardless of completion order', async () => {
  for (const firstToFinish of ['old', 'latest']) {
    const h = await fixture(2); bodySearch(h).emit('click'); await settle();
    const [oldNote, latestNote] = h.files; const search = h.searches[0];
    const text = new Map([[oldNote, 'old needle body'], [latestNote, 'latest needle body']]);
    oldNote.stat.size = text.get(oldNote)!.length; latestNote.stat.size = text.get(latestNote)!.length;
    h.app.vault.read = async (note: Harness) => text.get(note);
    const pending = [deferred(), deferred()]; const leaves: Harness[] = []; const openOptions: Harness[] = [];
    h.app.workspace.getLeaf = () => {
      const index = leaves.length;
      const leaf: Harness = { view: null, async openFile(note: Harness, options: Harness = {}) {
        openOptions.push(options); await pending[index].promise;
        leaf.view = h.markdownView(note, text.get(note)); h.opened.push(note);
        if (options.active !== false) h.app.workspace.setActiveLeaf(leaf, { focus: true });
      } };
      leaves.push(leaf); return leaf;
    };
    const oldOpening = search.actions.openNote(oldNote, oldNote.path, () => true, localLocator(oldNote, text.get(oldNote)!));
    await settle();
    const latestOpening = search.actions.openNote(latestNote, latestNote.path, () => true, localLocator(latestNote, text.get(latestNote)!));
    await settle(); assert.equal(leaves.length, 2);
    if (firstToFinish === 'old') {
      pending[0].resolve(); assert.equal(await oldOpening, false); assert.deepEqual(h.activated, []);
      pending[1].resolve(); assert.equal(await latestOpening, true);
    } else {
      pending[1].resolve(); assert.equal(await latestOpening, true);
      pending[0].resolve(); assert.equal(await oldOpening, false);
    }
    assert.deepEqual(openOptions, [{ active: false }, { active: false }]);
    assert.equal(h.activeLeaf, leaves[1]); assert.equal(h.activeLeaf.view.file, latestNote);
    assert.deepEqual(h.activated, [{ leaf: leaves[1], options: { focus: true } }]);
    assert.equal(h.selections.length, 1); assert.equal(h.scrolls.length, 1);
  }
});

test('workspace activation reentry cannot select an older local passage', async () => {
  const { h, note, search, locator } = await localPassageFixture();
  h.app.workspace.setActiveLeaf = () => { void h.navigation.openNoteContentSearch('newer'); };
  assert.equal(await search.actions.openNote(note, note.path, () => true, locator), false);
  assert.deepEqual(h.selections, []); assert.deepEqual(h.scrolls, []);
});

test('synchronous editor reentry cannot select or scroll an obsolete passage', async () => {
  for (const boundary of ['value', 'position', 'selection']) {
    const { h, note, view, search, locator, text } = await localPassageFixture();
    if (boundary === 'value') view.editor.getValue = () => { void h.navigation.openNoteContentSearch('newer'); return text; };
    if (boundary === 'position') view.editor.offsetToPos = () => { void h.navigation.openNoteContentSearch('newer'); return { line: 0, ch: 0 }; };
    if (boundary === 'selection') view.editor.setSelection = () => { h.selections.push('selected before new intent'); void h.navigation.openNoteContentSearch('newer'); };
    assert.equal(await search.actions.openNote(note, note.path, () => true, locator), false, boundary);
    assert.equal(h.selections.length, boundary === 'selection' ? 1 : 0, boundary);
    assert.deepEqual(h.scrolls, [], boundary);
  }
});

test('local body result cannot navigate after its fresh read becomes stale', async () => {
  for (const kind of ['query', 'close', 'unload', 'replacement', 'newer-search']) {
    const { h, note, search, locator, text } = await localPassageFixture();
    const pending = deferred(); let current = true;
    h.app.vault.read = () => pending.promise;
    const opening = search.actions.openNote(note, note.path, () => current, locator);
    if (kind === 'query') current = false;
    if (kind === 'close') search.close();
    if (kind === 'unload') h.navigation.unloaded = true;
    if (kind === 'replacement') h.files = [file(note.path)];
    if (kind === 'newer-search') await h.navigation.openNoteContentSearch('newer');
    pending.resolve(text);
    assert.equal(await opening, false, kind); assert.deepEqual(h.opened, [], kind); assert.deepEqual(h.selections, [], kind);
  }
});

test('late local opens cannot select after newer navigation, closure, unload or file replacement', async () => {
  for (const kind of ['newer-search', 'close', 'unload', 'replacement']) {
    const { h, note, view, search, locator } = await localPassageFixture();
    const pending = deferred(); let reached = false;
    h.app.workspace.getLeaf = () => ({ view, async openFile(file: Harness) { h.opened.push(file); reached = true; await pending.promise; } });
    const opening = search.actions.openNote(note, note.path, () => true, locator);
    await settle(); assert.equal(reached, true);
    if (kind === 'newer-search') await h.navigation.openNoteContentSearch('newer');
    if (kind === 'close') search.close();
    if (kind === 'unload') h.navigation.unloaded = true;
    if (kind === 'replacement') h.files = [file(note.path)];
    pending.resolve();
    assert.equal(await opening, false, kind); assert.deepEqual(h.selections, [], kind);
  }
});

test('local result rechecks query ownership after workspace reentry', async () => {
  const h = await fixture(1); bodySearch(h).emit('click'); await settle();
  const search = h.searches[0]; const note = h.files[0]; let current = true;
  h.app.workspace.getLeaf = () => {
    current = false;
    return { async openFile(file: Harness) { h.opened.push(file); } };
  };
  assert.equal(await search.actions.openNote(note, note.path, () => current), false);
  assert.deepEqual(h.opened, []);
});

test('hidden or retired local result and unloaded plugin cannot navigate', async () => {
  const h = await fixture(1); bodySearch(h).emit('click'); await settle();
  const search = h.searches[0]; const note = h.files[0];
  await search.actions.openNote(note, note.path, () => false);
  h.navigation.unloaded = true;
  await search.actions.openNote(note, note.path, () => true);
  assert.deepEqual(h.opened, []);
});

test('a newer local search cancels an older source-note opening during workspace reentry', async () => {
  const h = await fixture(1); let reentered = false;
  h.app.workspace.getLeaf = () => {
    if (!reentered) { reentered = true; void h.navigation.openNoteContentSearch('newer query'); }
    return { async openFile(note: Harness) { h.opened.push(note); } };
  };
  sourceButton(answer(h)).emit('click'); await settle();
  assert.deepEqual(h.opened, []); assert.equal(h.searches[0].query, 'newer query');
});

test('the reached answer renderer states note-only navigation and omits fallback text without evidence', async () => {
  const h = await fixture(1); const output = answer(h); const button = sourceButton(output);
  assert.match(output.textContent, /Source links open notes only\. Exact passage locations are unavailable for these results\./u);
  assert.equal(button.textContent, h.files[0].path);
  assert.equal(button.getAttribute('title'), 'Open source note; exact passage location unavailable');
  assert.equal(button.getAttribute('aria-label'), `${h.files[0].path}. Open source note; exact passage location unavailable`);
  assert.doesNotMatch(answer(h, []).textContent, /Exact passage locations/u);
});

test('hidden ancestor ownership blocks a retained source callback while renamed original identity remains usable', async () => {
  const h = await fixture(1); const output = answer(h); const button = sourceButton(output);
  const owner = new Element('div', {}, h); h.connectedRoots.add(owner); owner.appendChild(output); owner.hidden = true;
  button.emit('click'); await settle(); assert.deepEqual(h.opened, []); assert.deepEqual(h.notices, []);
  owner.hidden = false; h.files[0].path = 'Renamed/needle.md'; button.emit('click'); await settle();
  assert.deepEqual(h.opened, [h.files[0]]);
});

test('same-path replacement refuses source and Pin actions without changing another row', async () => {
  const h = await fixture(2); const old = h.files.find((f: Harness) => f.path === 'Inbox/needle 1.md');
  const output = answer(h, [{ path: old.path }]); const stalePin = pins(h)[0];
  h.files = h.files.map((f: Harness) => f === old ? file(old.path, 5) : f);
  stalePin.emit('click'); sourceButton(output).emit('click'); await settle();
  assert.deepEqual(h.toggles, []); assert.deepEqual(h.opened, []);
  assert.deepEqual(h.notices, ['This source note is no longer available. Search again to find its current source.']);
  pins(h)[1].emit('click'); await settle(); assert.equal(h.toggles.length, 1);
});

test('pending Pin settlement cannot rewrite a replaced preview or interfere with its body-search action', async () => {
  const h = await fixture(2); const gate = deferred(); h.plugin.toggleNotePinned = () => gate.promise;
  const oldPin = pins(h)[0]; oldPin.emit('click'); assert.equal(oldPin.disabled, true);
  await h.query('needle'); const newPin = pins(h)[0]; const search = bodySearch(h);
  const before = { text: oldPin.textContent, pressed: oldPin.getAttribute('aria-pressed'), disabled: oldPin.disabled };
  gate.resolve(true); await settle();
  assert.deepEqual({ text: oldPin.textContent, pressed: oldPin.getAttribute('aria-pressed'), disabled: oldPin.disabled }, before);
  assert.equal(newPin.disabled, false); assert.equal(newPin.getAttribute('aria-pressed'), 'false'); assert.equal(search.disabled, false);
  countStatus(h, 'Showing 2 title/path matches.');
});

test('failed Pin persistence reports the current state while count and independent body search remain available', async () => {
  const h = await fixture(1); const path = h.files[0].path;
  h.plugin.toggleNotePinned = () => { h.pinned.add(path); throw new Error('synthetic persistence failure'); };
  const pin = pins(h)[0]; pin.emit('click'); await settle();
  assert.equal(pin.textContent, 'Unpin'); assert.equal(pin.disabled, false); assert.equal(bodySearch(h).disabled, false);
  countStatus(h, 'Showing 1 title/path match.');
  assert.deepEqual(h.notices, ['OMD Home could not save the pinned note. The current pin state may be temporary.']);
});

for (const boundary of [1, 2]) test(`identity lookup ${boundary} reentry preserves the newer body search and retires source notices`, async () => {
  const h = await fixture(1); const output = answer(h); const button = sourceButton(output);
  const lookup = h.app.vault.getFileByPath.bind(h.app.vault); let calls = 0;
  h.app.vault.getFileByPath = (path: string) => {
    calls += 1;
    if (calls === boundary) void h.navigation.openNoteContentSearch(`newer lookup ${boundary}`);
    return lookup(path);
  };
  button.emit('click'); await settle();
  assert.deepEqual(h.opened, []); assert.deepEqual(h.notices, []);
  assert.equal(h.searches[0].query, `newer lookup ${boundary}`);
  assert.deepEqual(h.reveals, []);
});

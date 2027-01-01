import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const HOME_VIEW_TYPE = "omd-home-view";
class HomeView {
  readonly leaf: Leaf;
  readonly plugin: Harness;
  constructor(leaf: Leaf, plugin: Harness) { this.leaf = leaf; this.plugin = plugin; }
  getViewType() { return HOME_VIEW_TYPE; }
  getIcon() { return "layout-dashboard"; }
  getDisplayText() { return "OMD Home"; }
}

type Harness = Record<string, any>;
type Leaf = ReturnType<typeof makeLeaf>;
function makeLeaf(type: string, view: unknown = {
  getViewType: () => type, getIcon: () => "lucide-ghost", getDisplayText: () => type,
}) {
  const state: { type: string; state: Record<string, unknown>; pinned: boolean } = {
    type, state: { selectedWidget: "inbox" }, pinned: true,
  };
  const ephemeral = { scroll: 84 };
  const leaf = {
    view,
    isDeferred: false,
    detached: false,
    opened: [] as unknown[],
    restored: [] as unknown[],
    async loadIfDeferred() {},
    getViewState: () => state,
    getEphemeralState: () => ephemeral,
    async open(next: unknown) { leaf.opened.push(next); leaf.view = next; },
    async setViewState(next: unknown, transient: unknown) { leaf.restored.push({ next, transient }); },
    detach() { leaf.detached = true; },
  };
  return leaf;
}

function loadHarness(): Harness {
  const file = ts.createSourceFile("main.ts", readFileSync("src/main.ts", "utf8"), ts.ScriptTarget.Latest, true);
  const members = file.statements.flatMap((node) => ts.isClassDeclaration(node) ? [...node.members] : []);
  const names = ["homeViewRecovery", "homeViewOpening", "nativeSearchRecovery", "restoreHomeViews", "openHome", "onunload"];
  const selected = names.flatMap((name) => {
    const member = members.find((node) => node.name?.getText(file) === name);
    if (name === "openHome") assert.ok(member, "Missing production openHome");
    return member ? [member.getText(file)] : [];
  });
  const compiled = ts.transpileModule(`class Harness { ${selected.join("\n")} }`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  return new Function("HOME_VIEW_TYPE", "OmdHomeView", "View", `${compiled}; return new Harness();`)(HOME_VIEW_TYPE, HomeView, class {});
}

function workspace(leaves: Leaf[]) {
  let newLeaves = 0;
  const revealed: Leaf[] = [];
  const ws = {
    leaves, revealed,
    activeLeaf: null as Leaf | null,
    getActiveViewOfType: (_viewType: unknown) => ws.activeLeaf ? { leaf: ws.activeLeaf } : null,
    get newLeaves() { return newLeaves; },
    getLeavesOfType: (type: string) => leaves.filter((leaf) => !leaf.detached && (leaf.view as { getViewType(): string }).getViewType() === type),
    getLeaf: () => {
      newLeaves += 1;
      const leaf = makeLeaf(HOME_VIEW_TYPE);
      leaf.setViewState = async () => { leaf.view = new HomeView(leaf, {}); };
      leaves.push(leaf);
      return leaf;
    },
    revealLeaf: async (leaf: Leaf) => { revealed.push(leaf); },
    setActiveLeaf: (leaf: Leaf, _options: unknown) => { ws.activeLeaf = leaf; },
  };
  return ws;
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => { resolve = done; });
  return { promise, resolve };
}

test("Open Home recovers a same-type unknown view in place without touching Markdown leaves", async () => {
  const plugin = loadHarness();
  const home = makeLeaf(HOME_VIEW_TYPE);
  const markdown = makeLeaf("markdown");
  const ws = workspace([home, markdown]);
  plugin.app = { workspace: ws };
  plugin.settings = { openOnLaunch: false };

  assert.equal(await plugin.openHome(false), home);

  assert.equal(home.view instanceof HomeView, true);
  assert.equal(home.opened.length, 1);
  assert.deepEqual(home.restored, [{ next: { ...home.getViewState(), active: false }, transient: home.getEphemeralState() }]);
  assert.deepEqual(ws.leaves, [home, markdown]);
  assert.equal(markdown.opened.length, 0);
  assert.equal(markdown.restored.length, 0);
  assert.equal(ws.newLeaves, 0);
  assert.equal(ws.revealed.length, 0);
});

test("deferred Home is loaded through the host without replacing an already restored view", async () => {
  const plugin = loadHarness();
  const leaf = makeLeaf(HOME_VIEW_TYPE);
  leaf.isDeferred = true;
  let loads = 0;
  leaf.loadIfDeferred = async () => { loads += 1; leaf.view = new HomeView(leaf, plugin); };
  plugin.app = { workspace: workspace([leaf]) };

  await plugin.restoreHomeViews();

  assert.equal(loads, 1);
  assert.equal(leaf.opened.length, 0);
  assert.equal(leaf.restored.length, 0);
});

test("a tab changed to Markdown while deferred loading is not replaced by late recovery", async () => {
  const plugin = loadHarness();
  const leaf = makeLeaf(HOME_VIEW_TYPE);
  leaf.loadIfDeferred = async () => { leaf.getViewState = () => ({ type: "markdown", state: {}, pinned: false }); };
  plugin.app = { workspace: workspace([leaf]) };

  await plugin.restoreHomeViews();

  assert.equal(leaf.opened.length, 0);
  assert.equal(leaf.restored.length, 0);
});

test("concurrent recovery calls do not rebuild the same Home twice", async () => {
  const plugin = loadHarness();
  const leaf = makeLeaf(HOME_VIEW_TYPE);
  const pending = deferred();
  let opens = 0;
  leaf.open = async (view: unknown) => { opens += 1; await pending.promise; leaf.view = view; };
  plugin.app = { workspace: workspace([leaf]) };

  const first = plugin.restoreHomeViews();
  const second = plugin.restoreHomeViews();
  await Promise.resolve();
  assert.equal(opens, 1);
  pending.resolve();
  await Promise.all([first, second]);
  assert.equal(opens, 1);
  assert.equal(leaf.view instanceof HomeView, true);
});

test("simultaneous Open Home requests create one leaf and retain the requested focus", async () => {
  const plugin = loadHarness();
  const ws = workspace([]);
  const pending = deferred();
  const getLeaf = ws.getLeaf;
  ws.getLeaf = () => {
    const leaf = getLeaf();
    leaf.setViewState = async () => { await pending.promise; leaf.view = new HomeView(leaf, plugin); };
    return leaf;
  };
  plugin.app = { workspace: ws };

  const background = plugin.openHome(false);
  const foreground = plugin.openHome(true);
  await Promise.resolve();
  await Promise.resolve();
  pending.resolve();
  const [first, second] = await Promise.all([background, foreground]);

  assert.equal(first, second);
  assert.equal(ws.newLeaves, 1);
  assert.deepEqual(ws.revealed, [first]);
});

test("unloading during deferred recovery prevents a late Home reconstruction", async () => {
  const plugin = loadHarness();
  const leaf = makeLeaf(HOME_VIEW_TYPE);
  const pending = deferred();
  leaf.loadIfDeferred = () => pending.promise;
  plugin.app = { workspace: workspace([leaf]) };

  const recovering = plugin.restoreHomeViews();
  plugin.unloaded = true;
  pending.resolve();
  await recovering;

  assert.equal(leaf.opened.length, 0);
  assert.equal(leaf.restored.length, 0);
  await assert.rejects(plugin.openHome(), /unloaded/iu);
});

test("recovery errors release the shared task so the existing tab can be retried", async () => {
  const plugin = loadHarness();
  const leaf = makeLeaf(HOME_VIEW_TYPE);
  let attempts = 0;
  leaf.open = async (view: unknown) => {
    attempts += 1;
    if (attempts === 1) throw new Error("temporary view failure");
    leaf.view = view;
  };
  plugin.app = { workspace: workspace([leaf]) };

  await assert.rejects(plugin.openHome(false), /temporary view failure/u);
  assert.equal(await plugin.openHome(false), leaf);
  assert.equal(attempts, 2);
  assert.equal(leaf.view instanceof HomeView, true);
});

test("layout-ready restores saved Home tabs and owns Search recovery until unload", async () => {
  const plugin = loadHarness();
  const leaf = makeLeaf(HOME_VIEW_TYPE);
  const ws = workspace([leaf]);
  let initialWorkspaceAttempts = 0;
  Object.assign(plugin, {
    app: { workspace: ws }, settings: { openOnLaunch: false }, unloaded: false,
    checkOllamaCli() {}, refreshCalendarEvents: async () => {}, recordIssue() {}, refreshOpenViews() {},
    checkEnrichmentCapability() {}, ensureLocalAiCatalog() {}, scheduleMarkdownViewActions() {},
    async openInitialWorkspace() { initialWorkspaceAttempts += 1; },
  });
  const source = ts.createSourceFile("main.ts", readFileSync("src/main.ts", "utf8"), ts.ScriptTarget.Latest, true);
  let callback: ts.ArrowFunction | undefined;
  function find(node: ts.Node) {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)
      && node.expression.name.text === "onLayoutReady" && ts.isArrowFunction(node.arguments[0])) {
      callback = node.arguments[0];
    }
    ts.forEachChild(node, find);
  }
  find(source);
  assert.ok(callback);
  const compiled = ts.transpileModule(`function run() { return (${callback.getText(source)})(); }`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  const recoveries: NativeSearchRecoveryStub[] = [];
  class NativeSearchRecoveryStub {
    readonly app: unknown;
    readonly isUnloaded: () => boolean;
    disposeCalls = 0;
    unloadedWhenDisposed = false;

    constructor(app: unknown, options: { isUnloaded: () => boolean }) {
      this.app = app;
      this.isUnloaded = options.isUnloaded;
      recoveries.push(this);
    }

    dispose() {
      this.disposeCalls += 1;
      this.unloadedWhenDisposed = this.isUnloaded();
    }
  }
  const run = new Function("Platform", "isHostedApiProvider", "Notice", "NativeSearchRecovery", `${compiled}; return run;`)(
    { isMacOS: false }, () => false, class {}, NativeSearchRecoveryStub,
  );

  assert.equal(plugin.nativeSearchRecovery, null, "Recovery must wait for layout-ready");
  run.call(plugin);
  for (let i = 0; i < 8; i += 1) await Promise.resolve();

  assert.equal(leaf.view instanceof HomeView, true);
  assert.equal(initialWorkspaceAttempts, 1);
  assert.equal(ws.newLeaves, 0);
  assert.equal(recoveries.length, 1);
  const recovery = recoveries[0];
  assert.equal(plugin.nativeSearchRecovery, recovery);
  assert.equal(recovery.app, plugin.app);
  assert.equal(recovery.isUnloaded(), false);

  // Exercise the real unload method with its other services idle, rather than
  // replacing the production lifecycle with a Search-specific cleanup mock.
  Object.assign(plugin, {
    calendarLifecycleGeneration: 0, localAiActionToken: 0, omdCapabilityGeneration: 0,
    invalidateCloudAnswerConsent() {}, cancelHostedAiAction() {},
    captureModals: new Set(), markdownFormattingModals: new Set(),
    markdownViewActionGeneration: 0, calendarRefreshTimer: null,
    calendarWriteOverrides: new Map(), localAiControllers: new Set(),
    omdCapabilityService: { dispose() {} }, omdEnrichmentRunner: { dispose() {} },
    localAiSummaries: new Map(),
  });
  plugin.onunload();
  assert.equal(recovery.disposeCalls, 1);
  assert.equal(recovery.unloadedWhenDisposed, true);
  assert.equal(plugin.nativeSearchRecovery, null);

  run.call(plugin);
  assert.equal(recoveries.length, 1, "A late layout-ready callback cannot restart recovery after unload");
  assert.equal(initialWorkspaceAttempts, 1);
});

test("legacy placeholder is removed beside existing live Home without replacing or unpinning live tabs", async () => {
  const plugin = loadHarness();
  const ghost = makeLeaf(HOME_VIEW_TYPE);
  const live = makeLeaf(HOME_VIEW_TYPE);
  live.view = new HomeView(live, plugin);
  const markdown = makeLeaf("markdown");
  const ws = workspace([ghost, live, markdown]);
  ws.activeLeaf = markdown;
  plugin.app = { workspace: ws };

  await plugin.restoreHomeViews();

  assert.deepEqual(ws.getLeavesOfType(HOME_VIEW_TYPE), [live]);
  assert.equal(ghost.detached, true);
  assert.equal(live.opened.length, 0);
  assert.equal(live.getViewState().pinned, true);
  assert.equal(ws.activeLeaf, markdown);
  assert.equal(markdown.detached, false);
});

test("multiple legacy placeholders recover one active leaf and retain its position and state", async () => {
  const plugin = loadHarness();
  const first = makeLeaf(HOME_VIEW_TYPE);
  const active = makeLeaf(HOME_VIEW_TYPE);
  const markdown = makeLeaf("markdown");
  const ws = workspace([first, markdown, active]);
  ws.activeLeaf = active;
  plugin.app = { workspace: ws };

  await plugin.restoreHomeViews();

  assert.deepEqual(ws.getLeavesOfType(HOME_VIEW_TYPE), [active]);
  assert.equal(first.detached, true);
  assert.equal(active.opened.length, 1);
  assert.equal(ws.leaves.indexOf(active), 2);
  assert.equal(ws.activeLeaf, active);
  assert.deepEqual(active.restored, [{ next: { ...active.getViewState(), active: false }, transient: active.getEphemeralState() }]);
});

test("legacy placeholders prefer a pinned leaf when an unrelated Markdown leaf is active", async () => {
  const plugin = loadHarness();
  const first = makeLeaf(HOME_VIEW_TYPE);
  first.getViewState().pinned = false;
  const pinned = makeLeaf(HOME_VIEW_TYPE);
  const markdown = makeLeaf("markdown");
  const ws = workspace([first, pinned, markdown]);
  ws.activeLeaf = markdown;
  plugin.app = { workspace: ws };

  await plugin.restoreHomeViews();

  assert.deepEqual(ws.getLeavesOfType(HOME_VIEW_TYPE), [pinned]);
  assert.equal(first.detached, true);
  assert.equal(ws.activeLeaf, markdown);
});

test("legacy deferred ghost provenance survives host loading without deleting legitimate multiple live Homes", async () => {
  const plugin = loadHarness();
  const ghost = makeLeaf(HOME_VIEW_TYPE);
  ghost.isDeferred = true;
  ghost.loadIfDeferred = async () => { ghost.isDeferred = false; ghost.view = new HomeView(ghost, plugin); };
  const live = makeLeaf(HOME_VIEW_TYPE);
  live.view = new HomeView(live, plugin);
  const secondLive = makeLeaf(HOME_VIEW_TYPE);
  secondLive.view = new HomeView(secondLive, plugin);
  const ws = workspace([ghost, live, secondLive]);
  ws.activeLeaf = secondLive;
  plugin.app = { workspace: ws };

  await plugin.restoreHomeViews();

  assert.equal(ghost.detached, true);
  assert.deepEqual(ws.getLeavesOfType(HOME_VIEW_TYPE), [live, secondLive]);
  assert.equal(ws.activeLeaf, secondLive);
  assert.equal(live.opened.length, 0);
  assert.equal(secondLive.opened.length, 0);
});

test("closing an active legacy placeholder transfers selection to the retained live Home", async () => {
  const plugin = loadHarness();
  const ghost = makeLeaf(HOME_VIEW_TYPE);
  const live = makeLeaf(HOME_VIEW_TYPE);
  live.view = new HomeView(live, plugin);
  const ws = workspace([ghost, live]);
  ws.activeLeaf = ghost;
  plugin.app = { workspace: ws };

  await plugin.restoreHomeViews();

  assert.equal(ghost.detached, true);
  assert.equal(ws.activeLeaf, live);
  assert.equal(live.opened.length, 0);
});

test("a legacy tab changed to Markdown during another tab's recovery is never detached", async () => {
  const plugin = loadHarness();
  const target = makeLeaf(HOME_VIEW_TYPE);
  const changed = makeLeaf(HOME_VIEW_TYPE);
  const pending = deferred();
  let opening = false;
  target.open = async (view: unknown) => { target.view = view; opening = true; await pending.promise; };
  const ws = workspace([target, changed]);
  plugin.app = { workspace: ws };

  const recovering = plugin.restoreHomeViews();
  for (let i = 0; i < 5 && !opening; i += 1) await Promise.resolve();
  assert.equal(opening, true);
  changed.getViewState = () => ({ type: "markdown", state: {}, pinned: false });
  changed.view = { getViewType: () => "markdown" };
  pending.resolve();
  await recovering;

  assert.equal(changed.detached, false);
  assert.equal(changed.opened.length, 0);
  assert.deepEqual(ws.getLeavesOfType("markdown"), [changed]);
});

test("the host ghost icon alias identifies deferred legacy tabs without matching ordinary Home titles alone", async () => {
  const plugin = loadHarness();
  const ghost = makeLeaf(HOME_VIEW_TYPE, {
    getViewType: () => HOME_VIEW_TYPE, getIcon: () => "ghost", getDisplayText: () => HOME_VIEW_TYPE,
  });
  ghost.isDeferred = true;
  ghost.loadIfDeferred = async () => { ghost.isDeferred = false; ghost.view = new HomeView(ghost, plugin); };
  const normal = makeLeaf(HOME_VIEW_TYPE, {
    getViewType: () => HOME_VIEW_TYPE, getIcon: () => "layout-dashboard", getDisplayText: () => HOME_VIEW_TYPE,
  });
  normal.isDeferred = true;
  normal.loadIfDeferred = async () => { normal.isDeferred = false; normal.view = new HomeView(normal, plugin); };
  const ws = workspace([ghost, normal]);
  plugin.app = { workspace: ws };

  await plugin.restoreHomeViews();

  assert.equal(ghost.detached, true);
  assert.equal(normal.detached, false);
  assert.deepEqual(ws.getLeavesOfType(HOME_VIEW_TYPE), [normal]);
});

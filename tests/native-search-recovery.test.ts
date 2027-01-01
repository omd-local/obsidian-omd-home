import assert from "node:assert/strict";
import test from "node:test";
import type { App, ViewState, WorkspaceLeaf } from "obsidian";
import { NativeSearchRecovery } from "../src/native-search-recovery.ts";

// These tests verify public-API orchestration, not Obsidian Search internals,
// native result counts, input commits or index recovery.
type Listener = (...args: any[]) => void;
class Events {
  readonly refs = new Set<{ name: string; callback: Listener }>();
  on(name: string, callback: Listener) { const ref = { name, callback }; this.refs.add(ref); return ref; }
  offref(ref: { name: string; callback: Listener }) { this.refs.delete(ref); }
  emit(name: string, ...args: any[]) {
    for (const ref of [...this.refs]) if (ref.name === name) ref.callback(...args);
  }
}

class DomEvents {
  readonly listeners = new Map<string, Set<Listener>>();
  addEventListener(name: string, callback: Listener) {
    const listeners = this.listeners.get(name) ?? new Set(); listeners.add(callback); this.listeners.set(name, listeners);
  }
  removeEventListener(name: string, callback: Listener) { this.listeners.get(name)?.delete(callback); }
  emit(name: string) { for (const callback of [...this.listeners.get(name) ?? []]) callback(); }
  get listenerCount() { return [...this.listeners.values()].reduce((sum, listeners) => sum + listeners.size, 0); }
}

class DocumentEvents extends DomEvents {
  readonly defaultView = Object.assign(new DomEvents(), { closed: false });
}

function deferred() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

interface TestLeaf {
  isDeferred: boolean;
  readonly view: { getViewType: () => string; containerEl: { ownerDocument: DocumentEvents } };
  readonly applied: ViewState[];
  readonly getStateCalls: number;
  readonly state: ViewState;
  getViewState(): ViewState;
  setViewState(state: ViewState): Promise<void>;
  setState(state: ViewState): void;
  setApply(callback: (state: ViewState) => Promise<void>): void;
  setType(type: string): void;
  setReadHook(callback: (() => void) | null): void;
}

function harness() {
  const vault = new Events();
  const workspace = new Events();
  const document = new DocumentEvents();
  const leaves: TestLeaf[] = [];
  const linkedLeaf = { id: "linked-searches" } as unknown as WorkspaceLeaf;
  let now = 0;
  let unloaded = false;
  let errors = 0;
  let token = 0;
  const scheduled = new Map<number, { at: number; callback: () => void }>();
  const app = {
    vault,
    workspace: Object.assign(workspace, {
      getLeavesOfType(type: string) { assert.equal(type, "search"); return leaves; },
      getLeaf() { assert.fail("recovery cannot create or navigate leaves"); },
      revealLeaf() { assert.fail("recovery cannot change focus"); },
      setActiveLeaf() { assert.fail("recovery cannot activate a leaf"); },
    }),
  };
  function addLeaf(ownerDocument = document): TestLeaf {
    const applied: ViewState[] = [];
    let getStateCalls = 0;
    let viewType = "search";
    let state: ViewState = { type: "search", active: true, pinned: true, group: linkedLeaf, state: { query: "content:\"Orchid station\"", sortOrder: "alphabetical", expandAll: true, unknown: { retained: 1 } } };
    let apply: (state: ViewState) => Promise<void> = async () => {};
    let readHook: (() => void) | null = null;
    const leaf = {
      isDeferred: false,
      view: { getViewType: () => viewType, containerEl: { ownerDocument } },
      getViewState() { getStateCalls += 1; readHook?.(); return state; },
      setViewState(value: ViewState) { applied.push(value); return apply(value); },
      applied,
      get getStateCalls() { return getStateCalls; },
      setState(value: ViewState) { state = value; },
      setApply(fn: typeof apply) { apply = fn; },
      setType(value: string) { viewType = value; },
      setReadHook(fn: typeof readHook) { readHook = fn; },
      get state() { return state; },
    };
    leaves.push(leaf);
    return leaf;
  }
  const first = addLeaf();
  const recovery = new NativeSearchRecovery(app as unknown as App, {
    isUnloaded: () => unloaded,
    onError: () => { errors += 1; },
    now: () => now,
    schedule(callback, delay) {
      const id = ++token; scheduled.set(id, { at: now + delay, callback }); return () => { scheduled.delete(id); };
    },
  });
  async function tick(ms: number) {
    const until = now + ms;
    for (;;) {
      const next = [...scheduled].filter(([, task]) => task.at <= until).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      now = next[1].at; scheduled.delete(next[0]); next[1].callback();
      await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    }
    now = until;
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  }
  function removeLeaf(leaf: ReturnType<typeof addLeaf>) { const index = leaves.indexOf(leaf); if (index >= 0) leaves.splice(index, 1); }
  return { vault, workspace, document, first, leaves, recovery, addLeaf, removeLeaf, tick, scheduled,
    setUnloaded() { unloaded = true; }, get errors() { return errors; },
  };
}

test("rename/delete bursts reapply each loaded Search once without a startup scan or activation", async () => {
  const h = harness(); const second = h.addLeaf();
  assert.equal(h.first.getStateCalls, 0); await h.tick(1000); assert.equal(h.first.applied.length, 0);
  h.vault.emit("create"); h.vault.emit("modify"); await h.tick(1000); assert.equal(h.first.applied.length, 0);
  h.vault.emit("rename"); await h.tick(100); h.vault.emit("delete"); h.vault.emit("rename");
  await h.tick(199); assert.equal(h.first.applied.length, 0);
  await h.tick(1); assert.equal(h.first.applied.length, 1); assert.equal(second.applied.length, 1);
  assert.deepEqual(h.first.applied[0], { ...h.first.state, active: false });
  assert.equal(h.first.applied[0].state, h.first.state.state);
  assert.equal(h.first.applied[0].pinned, true); assert.equal(h.first.applied[0].group, h.first.state.group);
  h.recovery.dispose();
});

test("input delays recovery and state is read only after the quiet period", async () => {
  const h = harness(); h.vault.emit("rename"); await h.tick(150);
  h.document.emit("input");
  const latest = { ...h.first.state, state: { query: "content:\"兰花站\"", sortOrder: "relevance", unknown: ["latest"] } };
  h.first.setState(latest);
  await h.tick(499); assert.equal(h.first.getStateCalls, 0);
  await h.tick(1); assert.deepEqual(h.first.applied, [{ ...latest, active: false }]);
  h.recovery.dispose();
});

test("keydown and ongoing composition postpone recovery until composition ends", async () => {
  const h = harness(); h.vault.emit("delete"); h.document.emit("keydown");
  await h.tick(300); h.document.emit("compositionstart"); await h.tick(2000);
  assert.equal(h.first.applied.length, 0); assert.equal(h.scheduled.size, 0);
  h.document.emit("compositionend"); await h.tick(499); assert.equal(h.first.applied.length, 0);
  await h.tick(1); assert.equal(h.first.applied.length, 1); h.recovery.dispose();
});

test("blur and focusout release canceled composition instead of blocking future recovery", async () => {
  for (const useWindowBlur of [true, false]) {
    const h = harness(); h.vault.emit("delete"); h.document.emit("compositionstart"); await h.tick(1000);
    if (useWindowBlur) h.document.defaultView.emit("blur"); else h.document.emit("focusout");
    await h.tick(500); assert.equal(h.first.applied.length, 1); h.recovery.dispose();
  }
});

test("detached, changed-type and deferred leaves are skipped without loading them", async () => {
  const h = harness(); const changed = h.addLeaf(); const deferredLeaf = h.addLeaf();
  h.vault.emit("rename"); h.removeLeaf(h.first); changed.setType("markdown"); deferredLeaf.isDeferred = true;
  await h.tick(200);
  for (const leaf of [h.first, changed, deferredLeaf]) assert.equal(leaf.getStateCalls, 0);
  deferredLeaf.isDeferred = false; h.workspace.emit("layout-change"); await h.tick(1000);
  assert.equal(deferredLeaf.applied.length, 0, "a later loaded view owns its initial search");
  h.vault.emit("delete"); await h.tick(200); assert.equal(deferredLeaf.applied.length, 1);
  h.recovery.dispose();
});

test("unload and dispose cancel queued work and release all event listeners", async () => {
  const h = harness(); h.vault.emit("rename"); h.setUnloaded(); await h.tick(200);
  assert.equal(h.first.getStateCalls, 0); h.recovery.dispose(); h.recovery.dispose();
  assert.equal(h.vault.refs.size, 0); assert.equal(h.workspace.refs.size, 0);
  assert.equal(h.document.listenerCount, 0); assert.equal(h.document.defaultView.listenerCount, 0);
  assert.equal(h.scheduled.size, 0); h.vault.emit("rename"); await h.tick(1000); assert.equal(h.first.applied.length, 0);
});

test("a leaf detached during state capture is not restored into the workspace", async () => {
  const h = harness(); h.first.setReadHook(() => h.removeLeaf(h.first)); h.vault.emit("rename"); await h.tick(200);
  assert.equal(h.first.getStateCalls, 1); assert.equal(h.first.applied.length, 0); h.recovery.dispose();
});

test("mutations during one in-flight application rerun with the newest state", async () => {
  const h = harness(); const slow = deferred(); h.first.setApply(() => slow.promise);
  h.vault.emit("rename"); await h.tick(200); assert.equal(h.first.applied.length, 1);
  h.vault.emit("delete"); h.vault.emit("rename"); await h.tick(200); assert.equal(h.first.applied.length, 1);
  const latest = { ...h.first.state, state: { query: "different current query" } }; h.first.setState(latest);
  slow.resolve(); await h.tick(0); await h.tick(200);
  assert.equal(h.first.applied.length, 2); assert.equal(h.first.applied[1].state, latest.state);
  h.recovery.dispose();
});

test("an in-flight rerun still waits for new input quiet time after another mutation", async () => {
  const h = harness(); const slow = deferred(); h.first.setApply(() => slow.promise);
  h.vault.emit("rename"); await h.tick(200);
  assert.equal(h.first.applied.length, 1);
  h.vault.emit("delete"); await h.tick(100); h.document.emit("input");
  h.first.setState({ ...h.first.state, state: { query: "unfinished input" } });
  slow.resolve(); await h.tick(0);
  await h.tick(200);
  assert.equal(h.first.getStateCalls, 1, "Completion cannot bypass the pending input quiet period");

  await h.tick(100); h.vault.emit("rename"); h.document.emit("input");
  const latest = { ...h.first.state, state: { query: "latest completed input", unknown: { preserved: true } } };
  h.first.setState(latest);
  await h.tick(499);
  assert.equal(h.first.getStateCalls, 1, "Another mutation cannot shorten the latest input quiet period");
  await h.tick(1);
  assert.equal(h.first.getStateCalls, 2);
  assert.deepEqual(h.first.applied[1], { ...latest, active: false });
  await h.tick(1000); assert.equal(h.first.applied.length, 2);
  h.recovery.dispose();
});

test("failed batches report once, do not spin, and retry only after a later mutation", async () => {
  const h = harness(); const second = h.addLeaf();
  for (const leaf of [h.first, second]) leaf.setApply(async () => { throw new Error("native state rejected"); });
  h.vault.emit("rename"); await h.tick(200); await h.tick(5000);
  assert.equal(h.errors, 1); assert.equal(h.first.applied.length, 1); assert.equal(second.applied.length, 1); assert.equal(h.scheduled.size, 0);
  h.first.setApply(async () => {}); second.setApply(async () => {});
  h.vault.emit("delete"); await h.tick(200); assert.equal(h.first.applied.length, 2); assert.equal(second.applied.length, 2);
  h.recovery.dispose();
});

test("a synchronous state-apply failure lets other leaves recover and retries on a later mutation", async () => {
  const h = harness(); const second = h.addLeaf();
  h.first.setApply(() => { throw new Error("native apply threw synchronously"); });
  h.vault.emit("rename"); await h.tick(200);
  assert.equal(h.errors, 1); assert.equal(h.first.applied.length, 1); assert.equal(second.applied.length, 1);
  await h.tick(5000);
  assert.equal(h.first.getStateCalls, 1); assert.equal(h.errors, 1); assert.equal(h.scheduled.size, 0);

  h.first.setApply(async () => {});
  const latest = { ...h.first.state, state: { query: "fresh state after native apply failure" } };
  h.first.setState(latest); h.vault.emit("delete"); await h.tick(200);
  assert.equal(h.first.applied.length, 2); assert.equal(second.applied.length, 2);
  assert.deepEqual(h.first.applied[1], { ...latest, active: false });
  assert.equal(h.errors, 1);
  h.recovery.dispose();
});

test("a synchronous state-read failure cannot prevent other Search views from recovering", async () => {
  const h = harness(); const second = h.addLeaf(); h.first.setReadHook(() => { throw new Error("closed view"); });
  h.vault.emit("rename"); await h.tick(200);
  assert.equal(h.errors, 1); assert.equal(h.first.applied.length, 0); assert.equal(second.applied.length, 1);
  h.first.setReadHook(null); h.vault.emit("delete"); await h.tick(200); assert.equal(h.first.applied.length, 1); h.recovery.dispose();
});

test("new popout Search documents get input guards and closed-window composition cannot block others", async () => {
  const h = harness(); const popoutDocument = new DocumentEvents(); const popout = h.addLeaf(popoutDocument);
  h.workspace.emit("window-open"); assert.ok(popoutDocument.listenerCount > 0);
  h.vault.emit("rename"); popoutDocument.emit("compositionstart"); await h.tick(1000);
  assert.equal(h.first.applied.length, 0);
  h.workspace.emit("window-close", {}, { document: popoutDocument }); await h.tick(500);
  assert.equal(h.first.applied.length, 1); assert.equal(popout.applied.length, 0);
  assert.equal(popoutDocument.listenerCount, 0); assert.equal(popoutDocument.defaultView.listenerCount, 0);
  h.recovery.dispose();
});

test("layout changes detach unused document guards without requesting an extra search", async () => {
  const h = harness(); h.removeLeaf(h.first); h.workspace.emit("layout-change");
  assert.equal(h.document.listenerCount, 0); assert.equal(h.document.defaultView.listenerCount, 0);
  await h.tick(1000); assert.equal(h.first.getStateCalls, 0); h.recovery.dispose();
});

test("late native completion after disposal cannot schedule another recovery or diagnostic", async () => {
  const h = harness(); const slow = deferred(); h.first.setApply(() => slow.promise);
  h.vault.emit("rename"); await h.tick(200); h.vault.emit("delete"); h.recovery.dispose();
  slow.reject(new Error("late native rejection")); await h.tick(1000);
  assert.equal(h.first.applied.length, 1); assert.equal(h.errors, 0); assert.equal(h.scheduled.size, 0);
});

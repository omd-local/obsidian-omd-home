import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import ts from "typescript";
import { GRID_COLUMNS, movePlacement } from "../src/layout.ts";
import type { WidgetPlacement } from "../src/model.ts";

type PointerInput = {
  type: string;
  pointerId: number;
  button: number;
  clientX: number;
  clientY: number;
  preventDefault(): void;
};

class PointerTarget {
  readonly listeners = new Map<string, Set<(event: PointerInput) => void>>();

  addEventListener(type: string, callback: (event: PointerInput) => void): void {
    const listeners = this.listeners.get(type) ?? new Set();
    listeners.add(callback);
    this.listeners.set(type, listeners);
  }

  removeEventListener(type: string, callback: (event: PointerInput) => void): void {
    this.listeners.get(type)?.delete(callback);
  }

  emit(type: string, pointerId = 1, clientX = 0, clientY = 0): void {
    const event = { type, pointerId, button: 0, clientX, clientY, preventDefault() {} };
    for (const callback of [...this.listeners.get(type) ?? []]) callback(event);
  }

  listenerCount(): number {
    return [...this.listeners.values()].reduce((total, listeners) => total + listeners.size, 0);
  }

  clearTimeout(): void {}
  clearInterval(): void {}
}

class PointerElement extends PointerTarget {
  readonly classes = new Set<string>();
  readonly captures = new Set<number>();
  readonly ownerDocument: { defaultView: PointerTarget };
  readonly displaced: PointerElement[] = [];
  clientWidth = 1200;

  constructor(ownerWindow: PointerTarget) {
    super();
    this.ownerDocument = { defaultView: ownerWindow };
  }

  addClass(...classes: string[]): void { classes.forEach((value) => this.classes.add(value)); }
  removeClass(...classes: string[]): void { classes.forEach((value) => this.classes.delete(value)); }
  setPointerCapture(id: number): void { this.captures.add(id); }
  hasPointerCapture(id: number): boolean { return this.captures.has(id); }
  releasePointerCapture(id: number): void {
    this.captures.delete(id);
    this.emit("lostpointercapture", id);
  }
  querySelectorAll(): PointerElement[] { return this.displaced; }
}

type ViewHarness = {
  grid: PointerElement;
  render(): void;
  applyPreviewLayout(layout: WidgetPlacement[], movingId: string): void;
  bindPointerTransform(handle: PointerElement, widget: PointerElement, id: string, mode: "move" | "resize"): void;
  onClose(): Promise<void>;
};

function pointerHarness(mode: "move" | "resize" = "move", popout = true) {
  const mainWindow = new PointerTarget();
  const ownerWindow = popout ? new PointerTarget() : mainWindow;
  const grid = new PointerElement(ownerWindow);
  const widget = new PointerElement(ownerWindow);
  const handle = new PointerElement(ownerWindow);
  const displaced = new PointerElement(ownerWindow);
  displaced.addClass("is-displaced");
  grid.displaced.push(displaced);
  const saves: WidgetPlacement[][] = [];
  const previews: WidgetPlacement[][] = [];
  let renders = 0;
  let saveCompletion = Promise.resolve();
  const plugin = {
    deviceLayout: [{ id: "recent", x: 0, y: 0, w: 3, h: 2 }] as WidgetPlacement[],
    async saveDeviceLayout(layout: WidgetPlacement[]) {
      saves.push(layout);
      await saveCompletion;
    },
  };
  // Run the actual class with only desktop boundaries replaced. Keeping the
  // production constructor/fields catches lifecycle regressions across methods.
  const file = ts.createSourceFile("src/home-view.ts", readFileSync(resolve("src/home-view.ts"), "utf8"), ts.ScriptTarget.Latest, true);
  const declaration = file.statements.find((node) => ts.isClassDeclaration(node) && node.name?.text === "OmdHomeView");
  assert.ok(declaration);
  const compiled = ts.transpileModule(declaration.getText(file).replace(/^export /u, ""), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  const view = new Function("ItemView", "window", "GRID_COLUMNS", "ROW_HEIGHT", "movePlacement", "Notice", "plugin", `${compiled}\nreturn new OmdHomeView({}, plugin);`)(
    class {}, mainWindow, GRID_COLUMNS, 48, movePlacement, class {}, plugin,
  ) as ViewHarness;
  view.grid = grid;
  view.render = () => { renders += 1; };
  view.applyPreviewLayout = (layout) => { previews.push(layout); };
  view.bindPointerTransform(handle, widget, "recent", mode);
  return {
    view, grid, widget, handle, displaced, mainWindow, ownerWindow, saves, previews,
    renders: () => renders,
    delaySave(promise: Promise<void>) { saveCompletion = promise; },
  };
}

async function flushPointerWork(): Promise<void> {
  await new Promise<void>((done) => setImmediate(done));
}

for (const mode of ["move", "resize"] as const) {
  test(`pop-out widget ${mode} follows its own window and saves once`, async () => {
    const h = pointerHarness(mode);
    h.handle.emit("pointerdown");
    assert.equal(h.mainWindow.listenerCount(), 0, "pop-out interactions must not bind the main window");
    h.ownerWindow.emit("pointermove", 2, 300, 96);
    assert.equal(h.previews.length, 0, "ignore another pointer");
    h.ownerWindow.emit("pointermove", 1, 100, 48);
    assert.equal(h.previews.length, 1);
    const recent = h.previews[0]?.find((item) => item.id === "recent");
    assert.deepEqual(recent, mode === "move"
      ? { id: "recent", x: 1, y: 1, w: 3, h: 2, hidden: false }
      : { id: "recent", x: 0, y: 0, w: 4, h: 3, hidden: false });
    h.ownerWindow.emit("pointerup");
    h.ownerWindow.emit("pointerup");
    await flushPointerWork();
    assert.equal(h.saves.length, 1);
    assert.equal(h.renders(), 1);
    assert.equal(h.ownerWindow.listenerCount(), 0);
    assert.equal(h.handle.listeners.get("lostpointercapture")?.size ?? 0, 0);
    assert.equal(h.handle.captures.size, 0);
    assert.equal(h.widget.classes.size, 0);
    assert.equal(h.grid.classes.size, 0);
    assert.equal(h.displaced.classes.size, 0);
  });
}

test("closing Home mid-drag releases listeners and capture without saving or rendering", async () => {
  const h = pointerHarness("move", false);
  h.handle.emit("pointerdown");
  h.ownerWindow.emit("pointermove", 1, 100, 48);
  await h.view.onClose();
  assert.equal(h.ownerWindow.listenerCount(), 0);
  assert.equal(h.handle.listeners.get("lostpointercapture")?.size ?? 0, 0);
  assert.equal(h.handle.captures.size, 0);
  assert.equal(h.widget.classes.size, 0);
  assert.equal(h.grid.classes.size, 0);
  assert.equal(h.displaced.classes.size, 0);
  h.ownerWindow.emit("pointermove", 1, 200, 96);
  h.ownerWindow.emit("pointerup");
  await flushPointerWork();
  assert.equal(h.previews.length, 1);
  assert.equal(h.saves.length, 0);
  assert.equal(h.renders(), 0);
});

for (const ending of ["pointercancel", "lostpointercapture"] as const) {
  test(`${ending} cancels a widget transform without saving`, async () => {
    const h = pointerHarness("resize", false);
    h.handle.emit("pointerdown");
    h.ownerWindow.emit("pointermove", 1, 100, 48);
    if (ending === "lostpointercapture") h.handle.releasePointerCapture(1);
    else h.ownerWindow.emit(ending);
    await flushPointerWork();
    assert.equal(h.ownerWindow.listenerCount(), 0);
    assert.equal(h.handle.listeners.get("lostpointercapture")?.size ?? 0, 0);
    assert.equal(h.handle.captures.size, 0);
    assert.equal(h.widget.classes.size, 0);
    assert.equal(h.grid.classes.size, 0);
    assert.equal(h.displaced.classes.size, 0);
    assert.equal(h.saves.length, 0);
    assert.equal(h.renders(), 1, "restore the stored layout after cancellation");
  });
}

test("a new widget transform cancels the old pointer session", async () => {
  const h = pointerHarness("move", false);
  h.handle.emit("pointerdown", 1);
  h.ownerWindow.emit("pointermove", 1, 100, 48);
  h.handle.emit("pointerdown", 2);
  assert.equal(h.handle.captures.has(1), false);
  assert.equal(h.ownerWindow.listenerCount(), 3);
  h.ownerWindow.emit("pointerup", 1);
  assert.equal(h.saves.length, 0);
  h.ownerWindow.emit("pointermove", 2, 200, 96);
  h.ownerWindow.emit("pointerup", 2);
  await flushPointerWork();
  assert.equal(h.saves.length, 1);
  assert.equal(h.ownerWindow.listenerCount(), 0);
});

test("a pending layout save does not render Home after it closes", async () => {
  const h = pointerHarness("move", false);
  let finishSave!: () => void;
  h.delaySave(new Promise<void>((done) => { finishSave = done; }));
  h.handle.emit("pointerdown");
  h.ownerWindow.emit("pointerup");
  await h.view.onClose();
  finishSave();
  await flushPointerWork();
  assert.equal(h.saves.length, 1);
  assert.equal(h.renders(), 0);
  assert.equal(h.ownerWindow.listenerCount(), 0);
});

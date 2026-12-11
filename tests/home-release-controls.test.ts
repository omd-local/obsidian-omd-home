import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { transformSync } from "esbuild";
import * as calendarUi from "../src/calendar-ui.ts";
import * as inbox from "../src/inbox.ts";
import * as homeNoteList from "../src/home-note-list.ts";
import * as displayTime from "../src/display-time.ts";
import * as layout from "../src/layout.ts";
import * as processing from "../src/processing-state.ts";
import * as redditCapture from "../src/reddit-capture.ts";
import type { WidgetPlacement } from "../src/model.ts";

const documentStub = { activeElement: null as ElementStub | null };
class ElementStub {
  children: ElementStub[] = [];
  listeners = new Map<string, (event: any) => void>();
  attributes: Record<string, string> = {};
  dataset: Record<string, string> = {};
  style = { setProperty() {} };
  textContent = "";
  tagName = "";
  type = "";
  className = "";
  isConnected = true;
  ownerDocument = documentStub;
  lastFocusOptions?: FocusOptions;
  clientWidth = 1200;
  createEl(_tag: string, options: any = {}): ElementStub {
    const child = new ElementStub();
    child.tagName = _tag;
    child.textContent = options.text ?? "";
    child.attributes = options.attr ?? {};
    child.className = options.cls ?? "";
    child.type = options.type ?? "";
    this.children.push(child);
    return child;
  }
  createDiv(options?: any) { return this.createEl("div", options); }
  createSpan(options?: any) { return this.createEl("span", options); }
  appendChild(child: ElementStub) {
    if (child.contains(documentStub.activeElement)) documentStub.activeElement = null;
    this.children = this.children.filter((element) => element !== child);
    this.children.push(child);
  }
  empty() { this.children = []; }
  contains(element: ElementStub | null): boolean { return element !== null && (element === this || this.descendants().includes(element)); }
  focus(options?: FocusOptions) { documentStub.activeElement = this; this.lastFocusOptions = options; }
  setText(text: string) { this.textContent = text; }
  addEventListener(type: string, handler: (event: any) => void) { this.listeners.set(type, handler); }
  removeEventListener(type: string) { this.listeners.delete(type); }
  addClass(...values: string[]) { this.className = [...new Set([...this.className.split(" ").filter(Boolean), ...values])].join(" "); }
  removeClass(...values: string[]) { this.className = this.className.split(" ").filter((value) => !values.includes(value)).join(" "); }
  toggleClass(value: string, active: boolean) { if (active) this.addClass(value); else this.removeClass(value); }
  setAttribute(name: string, value: string) { this.attributes[name] = value; }
  setPointerCapture() {}
  hasPointerCapture() { return false; }
  querySelector(selector: string) {
    if (!selector.startsWith(".")) return null;
    const className = selector.slice(1);
    return this.descendants().find((element) => element.className.split(" ").includes(className)) ?? null;
  }
  querySelectorAll() { return []; }
  descendants(): ElementStub[] { return this.children.flatMap((child) => [child, ...child.descendants()]); }
}

class ModalStub {
  modalEl = new ElementStub();
  contentEl = new ElementStub();
  opened = false;
  closeCount = 0;
  constructor(_app: unknown) {}
  open() {
    this.opened = true;
    (this as unknown as { onOpen?: () => void }).onOpen?.();
  }
  close() {
    if (!this.opened) return;
    this.opened = false;
    this.closeCount += 1;
    (this as unknown as { onClose?: () => void }).onClose?.();
  }
}

const source = readFileSync(new URL("../src/home-view.ts", import.meta.url), "utf8");
const compiled = transformSync(`${source}\nexport { upcomingEventTiming };`, {
  loader: "ts", format: "cjs", target: "es2022",
}).code;
const module = { exports: {} };
Function("require", "module", "exports", compiled)((id: string) => {
  if (id === "obsidian") return {
    ItemView: class {
      contentEl = new ElementStub();
      app: unknown;
      constructor(leaf: { app?: unknown }) { this.app = leaf.app; }
      registerEvent() {}
    },
    Modal: ModalStub,
    Notice: class {}, TFile: class {}, setIcon() {},
  };
  if (id === "./layout") return layout;
  if (id === "./display-time.ts") return displayTime;
  if (id === "./calendar-ui") return calendarUi;
  if (id === "./inbox.ts") return inbox;
  if (id === "./home-note-list.ts") return homeNoteList;
  if (id === "./ollama-app") return { canOpenOllamaDesktopApp: () => false };
  if (id === "./processing-state") return processing;
  if (id === "./reddit-capture.ts") return redditCapture;
  return {};
}, module, module.exports);

interface HomeStub {
  grid: ElementStub;
  contentEl: ElementStub;
  widgetBodies: Map<string, ElementStub>;
  omniboxExpanded: boolean;
  render(): void;
  onOpen(): Promise<void>;
  onClose(): Promise<void>;
  syncWidgets(): void;
  refreshWidgets(): void;
  applyPreviewLayout(): void;
  createWidget(placement: WidgetPlacement): ElementStub;
  renderWidgetBody(id: string, body: ElementStub): void;
  buildShell(): void;
  noteSnapshot: homeNoteList.HomeNoteRow[];
  renderInbox(body: ElementStub, files: unknown[]): void;
  renderFileList(body: ElementStub, files: unknown[], empty: string, showWorkflowStatus?: boolean): void;
  renderLastIssue(body: ElementStub, issueId: number): void;
  renderIndependentCaptureFailure(body: ElementStub, failure: unknown): void;
  renderLocalAiAttention(body: ElementStub): void;
  eventSourceKeyModal?: ModalStub;
  openEventSourceKeyModal(): void;
  bindPointerTransform(handle: ElementStub, widget: ElementStub, id: string, mode: string): void;
  readonly captureActive: boolean;
}
const Home = (module.exports as { OmdHomeView: new (...args: unknown[]) => HomeStub }).OmdHomeView;
const upcomingEventTiming = (module.exports as {
  upcomingEventTiming: (event: { start: string; end: string; allDay: boolean }, now: number) => string;
}).upcomingEventTiming;
function makeHome() {
  const saved: WidgetPlacement[][] = [];
  const placement = { id: "today", x: 0, y: 2, w: 6, h: 6 } as const;
  const plugin = {
    deviceLayout: [{ ...placement }] as WidgetPlacement[], captureActive: false, enrichmentActive: true,
    enrichmentPhase: "review", processingEvents: [],
    isNotePinned: () => false,
    async saveDeviceLayout(next: WidgetPlacement[]) { saved.push(next); plugin.deviceLayout = next; },
  };
  const home = new Home({}, plugin);
  home.grid = new ElementStub();
  home.render = () => {};
  home.applyPreviewLayout = () => {};
  return { home, saved, placement, plugin };
}

test("widget Move grip supports ArrowRight without a pointer", async () => {
  const { home, saved, placement } = makeHome();
  const widget = home.createWidget(placement);
  const move = widget.descendants().find((element) => element.attributes["aria-label"]?.startsWith("Move Today"));
  assert.ok(move);
  move.listeners.get("keydown")?.({ key: "ArrowRight", preventDefault() {} });
  await Promise.resolve();
  assert.equal(saved.at(-1)?.find((item) => item.id === "today")?.x, 1);
});

test("repeated keyboard moves keep the grip focused after widget reparenting", async () => {
  const { home, saved, placement } = makeHome();
  const widget = home.createWidget(placement);
  const move = widget.descendants().find((element) => element.attributes["aria-label"]?.startsWith("Move Today"));
  assert.ok(move);
  home.render = () => home.syncWidgets();
  move.focus();
  for (let press = 0; press < 2; press++) {
    documentStub.activeElement?.listeners.get("keydown")?.({ key: "ArrowRight", preventDefault() {} });
    await Promise.resolve();
    assert.equal(documentStub.activeElement, move, "reparenting must not drop keyboard focus");
  }
  assert.equal(saved.at(-1)?.find((item) => item.id === "today")?.x, 2);
  assert.deepEqual(move.lastFocusOptions, { preventScroll: true });
});

test("Home clock keeps one Today & Upcoming timeline in day-first order across midnight", async (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: new Date(2026, 8, 16, 23, 59).getTime() });
  const previousWindow = globalThis.window;
  const intervals = new Map<number, () => void>();
  let nextId = 0;
  const windowStub = {
    setInterval(callback: () => void, delay: number) {
      assert.equal(delay, 60_000);
      intervals.set(++nextId, callback);
      return nextId;
    },
    clearInterval(id: number) { intervals.delete(id); },
    clearTimeout() {},
  };
  Object.defineProperty(globalThis, "window", { configurable: true, value: windowStub });
  try {
    const app = { vault: { on() {} }, metadataCache: { on() {} } };
    const event = (title: string, day: number, hour: number, minute: number, endMinute: number) => ({
      title, source: "vault", start: new Date(2026, 8, day, hour, minute).toISOString(),
      end: new Date(2026, 8, day, hour, endMinute).toISOString(),
    });
    const home = new Home({ app }, {
      deviceLayout: [],
      calendarEvents: [
        event("Earlier today", 16, 12, 0, 30),
        event("Yesterday's event", 16, 23, 50, 59),
        event("Today's event", 17, 12, 0, 30),
        event("New upcoming event", 24, 0, 0, 30),
      ],
    });
    const today = new ElementStub();
    const omnibox = new ElementStub();
    const draft = omnibox.createEl("input", { text: "研究 / بحث" });
    home.widgetBodies.set("today", today);
    home.widgetBodies.set("omnibox", omnibox);
    const titles = (body: ElementStub) => body.descendants().filter((el) => el.attributes.dir === "auto").map((el) => el.textContent);
    let fullRefreshes = 0;
    home.syncWidgets = () => {};
    home.refreshWidgets = () => {
      fullRefreshes++;
      today.empty();
      home.renderWidgetBody("today", today);
    };
    await home.onOpen();
    draft.focus();
    assert.deepEqual(titles(today), ["Earlier today", "Yesterday's event", "Today's event"]);
    const heading = home.contentEl.descendants().find((element) => element.tagName === "h1");
    const date = home.contentEl.querySelector(".omd-home-date");
    assert.ok(heading && date);
    assert.equal(heading.textContent, "Good evening");
    const previousDate = date.textContent;
    const firstTodayRow = today.children[0];
    context.mock.timers.tick(30_000);
    for (const tick of intervals.values()) tick();
    assert.equal(today.children[0], firstTodayRow, "a same-day clock tick must not rebuild event rows");
    context.mock.timers.tick(90_000);
    assert.equal(intervals.size, 1, "the Home view needs an owned clock interval");
    for (const tick of intervals.values()) tick();
    assert.equal(heading.textContent, "Good morning");
    assert.notEqual(date.textContent, previousDate);
    assert.equal(date.textContent, new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long" }).format(new Date()));
    assert.deepEqual(titles(today), ["Today's event", "New upcoming event"]);
    assert.equal(fullRefreshes, 1, "the clock must not rebuild the full dashboard");
    assert.equal(omnibox.children[0], draft);
    assert.equal(draft.textContent, "研究 / بحث");
    assert.equal(documentStub.activeElement, draft);
    await home.onClose();
    assert.equal(intervals.size, 0);
    await home.onOpen();
    assert.equal(intervals.size, 1);
    await home.onClose();
    assert.equal(intervals.size, 0);
  } finally {
    Object.defineProperty(globalThis, "window", { configurable: true, value: previousWindow });
  }
});

test("Today & Upcoming rows explain source and sync state while keeping the shape marker decorative", () => {
  const start = new Date(Date.now() + 60_000).toISOString();
  const end = new Date(Date.now() + 3_600_000).toISOString();
  const home = new Home({ app: { workspace: { openLinkText() {} } } }, {
    calendarEvents: [{
      id: "linked-conflict",
      title: "CAL-03 conflict fixture",
      source: "linked",
      start,
      end,
      allDay: false,
      syncState: "conflict",
      notePath: "Calendar/CAL-03.md",
    }],
  });
  const body = new ElementStub();
  home.renderWidgetBody("today", body);
  const row = body.descendants().find((element) => element.className.split(" ").includes("omd-event-row"));
  assert.ok(row);
  assert.match(row.attributes["aria-label"], /Source: Linked\. Note synced with Calendar\./u);
  assert.match(row.attributes["aria-label"], /Status: Conflict\./u);
  assert.equal(row.attributes.title, row.attributes["aria-label"]);
  const marker = row.descendants().find((element) => element.className.includes("omd-source-mark"));
  assert.equal(marker?.attributes["aria-hidden"], "true");
});

test("event source key owns one modal and closes it with the Home view", async () => {
  const home = new Home({ app: {} }, { deviceLayout: [] });

  home.openEventSourceKeyModal();
  const first = home.eventSourceKeyModal;
  assert.ok(first?.opened);

  home.openEventSourceKeyModal();
  const second = home.eventSourceKeyModal;
  assert.ok(second?.opened);
  assert.notEqual(second, first);
  assert.equal(first?.closeCount, 1, "reopening the key must close the previous modal");

  second?.close();
  const released = home.eventSourceKeyModal;
  assert.equal(released, undefined, "a user close must release the owner reference");

  home.openEventSourceKeyModal();
  const final = home.eventSourceKeyModal;
  await home.onClose();
  assert.equal(final?.closeCount, 1, "closing Home must close its open source key");
  assert.equal(home.eventSourceKeyModal, undefined);
});

test("all-day date-only bounds use local midnight and exclude the end date across timezones", { concurrency: false }, (context) => {
  const previousTimeZone = process.env.TZ;
  process.env.TZ = "Pacific/Auckland";
  try {
    const now = new Date(2026, 9, 19, 0, 30).getTime();
    context.mock.method(Date, "now", () => now);
    const home = new Home({ app: { workspace: { openLinkText() {} } } }, {
      calendarEvents: [
        {
          id: "ended-all-day", title: "Ended yesterday", source: "vault", calendar: "Vault",
          start: "2026-10-18", end: "2026-10-19", allDay: true,
        },
        {
          id: "current-all-day", title: "Current local day", source: "vault", calendar: "Vault",
          start: "2026-10-19", end: "2026-10-20", allDay: true,
        },
      ],
    });
    const body = new ElementStub();
    home.renderWidgetBody("today", body);
    const titles = body.descendants()
      .filter((element) => element.className === "omd-event-title")
      .map((element) => element.textContent);
    assert.deepEqual(titles, ["Current local day"]);
  } finally {
    if (previousTimeZone === undefined) delete process.env.TZ;
    else process.env.TZ = previousTimeZone;
  }
});

test("all-day date-only bounds do not expire early west of UTC", { concurrency: false }, (context) => {
  const previousTimeZone = process.env.TZ;
  process.env.TZ = "America/Los_Angeles";
  try {
    const now = new Date(2026, 9, 18, 18).getTime();
    context.mock.method(Date, "now", () => now);
    const home = new Home({ app: { workspace: { openLinkText() {} } } }, {
      calendarEvents: [{
        id: "west-of-utc", title: "Still today locally", source: "vault", calendar: "Vault",
        start: "2026-10-18", end: "2026-10-19", allDay: true,
      }],
    });
    const body = new ElementStub();
    home.renderWidgetBody("today", body);
    const titles = body.descendants()
      .filter((element) => element.className === "omd-event-title")
      .map((element) => element.textContent);
    assert.deepEqual(titles, ["Still today locally"]);
  } finally {
    if (previousTimeZone === undefined) delete process.env.TZ;
    else process.env.TZ = previousTimeZone;
  }
});

test("Today & Upcoming renders timed cross-day ranges and inclusive all-day ranges", { concurrency: false }, (context) => {
  const previousTimeZone = process.env.TZ;
  process.env.TZ = "Pacific/Auckland";
  try {
    const now = new Date(2026, 9, 18, 9).getTime();
    context.mock.method(Date, "now", () => now);
    const sameDayStart = new Date(2026, 9, 18, 15).toISOString();
    const sameDayEnd = new Date(2026, 9, 18, 16).toISOString();
    const crossDayStart = new Date(2026, 9, 18, 23, 30).toISOString();
    const crossDayEnd = new Date(2026, 9, 19, 0, 30).toISOString();
    const localTime = (value: string) => new Intl.DateTimeFormat(undefined, {
      hour: "numeric", minute: "2-digit",
    }).format(new Date(value));
    const home = new Home({ app: { workspace: { openLinkText() {} } } }, {
      calendarEvents: [
        {
          id: "same-day-timed", title: "Same local day", source: "vault", calendar: "Vault",
          start: sameDayStart, end: sameDayEnd, allDay: false,
        },
        {
          id: "cross-day-timed", title: "Across local midnight", source: "vault", calendar: "Vault",
          start: crossDayStart, end: crossDayEnd, allDay: false,
        },
        {
          id: "today", title: "Today only", source: "vault", calendar: "Vault",
          start: "2026-10-18", end: "2026-10-19", allDay: true,
        },
        {
          id: "two-days", title: "Two local days", source: "vault", calendar: "Vault",
          start: "2026-10-18", end: "2026-10-20", allDay: true,
        },
        {
          id: "tomorrow", title: "Tomorrow only", source: "vault", calendar: "Vault",
          start: "2026-10-19", end: "2026-10-20", allDay: true,
        },
      ],
    });
    const body = new ElementStub();
    home.renderWidgetBody("today", body);
    const timings = new Map(body.children.map((row) => [
      row.children.find((element) => element.className === "omd-event-title")?.textContent,
      row.children.find((element) => element.className === "omd-event-time")?.textContent,
    ]));
    assert.equal(timings.get("Today only"), "Today · ALL");
    assert.equal(timings.get("Two local days"), "Today–Tomorrow · ALL");
    assert.equal(timings.get("Tomorrow only"), "Tomorrow · ALL");
    assert.equal(timings.get("Same local day"), `Today · ${localTime(sameDayStart)}`);
    assert.equal(
      timings.get("Across local midnight"),
      `Today · ${localTime(crossDayStart)}–Tomorrow · ${localTime(crossDayEnd)}`,
    );
    assert.equal(
      upcomingEventTiming({ start: sameDayStart, end: "not-a-date", allDay: false }, now),
      `Today · ${localTime(sameDayStart)}`,
      "an invalid end must safely fall back to the known start",
    );
  } finally {
    if (previousTimeZone === undefined) delete process.env.TZ;
    else process.env.TZ = previousTimeZone;
  }
});

test("invalid date-only events are omitted instead of normalizing into another day", { concurrency: false }, (context) => {
  const previousTimeZone = process.env.TZ;
  process.env.TZ = "Pacific/Auckland";
  try {
    context.mock.method(Date, "now", () => new Date(2026, 1, 28, 9).getTime());
    const home = new Home({ app: { workspace: { openLinkText() {} } } }, {
      calendarEvents: [{
        id: "invalid-date", title: "Normalized by Date", source: "vault", calendar: "Vault",
        start: "2026-02-30", end: "2026-03-03", allDay: true,
      }],
    });
    const body = new ElementStub();
    home.renderWidgetBody("today", body);
    assert.equal(body.descendants().some((element) => element.className === "omd-event-row"), false);
    assert.equal(body.descendants().some((element) => element.textContent === "No events in the next 7 days"), true);
  } finally {
    if (previousTimeZone === undefined) delete process.env.TZ;
    else process.env.TZ = previousTimeZone;
  }
});

test("pointer cancellation restores the widget layout without persisting the preview", async () => {
  const previousWindow = globalThis.window;
  const windowStub = new ElementStub();
  Object.defineProperty(globalThis, "window", { configurable: true, value: windowStub });
  try {
    const { home, saved } = makeHome();
    const handle = new ElementStub();
    home.bindPointerTransform(handle, new ElementStub(), "today", "move");
    handle.listeners.get("pointerdown")?.({ pointerId: 1, button: 0, clientX: 0, clientY: 0, preventDefault() {} });
    windowStub.listeners.get("pointermove")?.({ pointerId: 1, clientX: 200, clientY: 100 });
    windowStub.listeners.get("pointercancel")?.({ type: "pointercancel", pointerId: 1 });
    await Promise.resolve();
    assert.equal(saved.length, 0);
  } finally {
    Object.defineProperty(globalThis, "window", { configurable: true, value: previousWindow });
  }
});

test("a review-ready proposal does not present as a running OMD process", () => {
  const { home, plugin } = makeHome();
  assert.equal(home.captureActive, false);
  plugin.enrichmentPhase = "generating";
  assert.equal(home.captureActive, true);
  plugin.enrichmentPhase = "applied";
  assert.equal(home.captureActive, false);
  plugin.captureActive = true;
  assert.equal(home.captureActive, true);
});

test("Current task describes review and apply phases without a false startup message", () => {
  const { home, plugin } = makeHome();
  const review = new ElementStub();
  home.renderWidgetBody("processing", review);
  assert.ok(review.descendants().some((element) => element.textContent === "Ready to review"));
  plugin.enrichmentPhase = "applying";
  const applying = new ElementStub();
  home.renderWidgetBody("processing", applying);
  const messages = applying.descendants().map((element) => element.textContent);
  assert.ok(messages.includes("Applying suggestions"));
  assert.ok(!messages.includes("Starting OMD"));
});

test("Capture remains reachable from the Home header with every widget hidden", () => {
  let captures = 0;
  const home = new Home({}, { deviceLayout: [], openCaptureModal: () => { captures += 1; } });
  home.buildShell();
  const capture = home.contentEl.descendants().find((element) => element.textContent === "Capture");
  assert.ok(capture);
  assert.equal(capture.attributes["aria-label"], "Capture URL or file");
  capture.listeners.get("click")?.({});
  assert.equal(captures, 1);
});

test("Processing retains completed outcomes while errors keep their recovery in Needs attention", () => {
  const home = new Home({}, {
    captureActive: false, enrichmentPhase: "idle",
    processingEvents: [
      { v: 1, event: "error", label: "Could not capture page", ts: 1 },
      { v: 1, event: "done", label: "Saved to OMD Inbox", output: "Sources/Page.md", ts: 2 },
    ],
  });
  const body = new ElementStub();
  home.renderWidgetBody("processing", body);
  const text = body.descendants().map((element) => element.textContent);
  assert.ok(text.includes("Recent activity"));
  assert.ok(text.includes("Saved to OMD Inbox"));
  assert.ok(!text.includes("Could not capture page"));
  assert.ok(!text.includes("No task running"));
});

test("Needs attention resets its compact empty state when an event needs recovery", () => {
  const plugin = {
    calendarEvents: [] as Array<{ syncState: string; title: string }>,
    enrichmentCapability: { status: "available" },
    localAiState: { daemonCode: "ready" },
    currentCaptureFailure: () => null,
    captureFailureForCurrentIssue: () => null,
  };
  const home = new Home({}, plugin);
  home.grid = new ElementStub();
  const widget = home.createWidget({ id: "attention", x: 0, y: 0, w: 6, h: 6 });
  const body = home.widgetBodies.get("attention")!;
  home.renderWidgetBody("attention", body);
  assert.ok(widget.className.split(" ").includes("is-empty"));
  assert.ok(body.descendants().some((element) => element.textContent === "Nothing needs attention"));

  plugin.calendarEvents.push({ syncState: "pending", title: "Meeting" });
  body.empty();
  home.renderWidgetBody("attention", body);
  assert.ok(!widget.className.split(" ").includes("is-empty"));
  assert.ok(body.descendants().some((element) => element.textContent === "Pending sync: Meeting"));

  plugin.calendarEvents = [];
  body.empty();
  home.renderWidgetBody("attention", body);
  assert.ok(widget.className.split(" ").includes("is-empty"));
});

test("Inbox Review opens the exact note without generating an AI proposal", () => {
  const file = { basename: "Page", path: "Sources/Page.md", parent: { path: "Sources" }, stat: { ctime: 1, mtime: 1 } };
  let reviewed: unknown;
  const home = new Home({ app: { workspace: { openLinkText() {} } } }, {
    isNotePinned: () => false,
    reviewNote: (next: unknown) => { reviewed = next; },
  });
  home.noteSnapshot = homeNoteList.buildHomeNoteSnapshot([file], () => ({ frontmatter: { omd_home_status: "inbox" } }));
  const body = new ElementStub();
  home.renderWidgetBody("inbox", body);
  const review = body.descendants().find((element) => element.textContent === "Review");
  assert.ok(review);
  assert.equal(review.attributes["aria-label"], "Review Page");
  review.listeners.get("click")?.({});
  assert.equal(reviewed, file);
});

test("long English, CJK and RTL note rows retain full paths and independent text direction", () => {
  const { home } = makeHome();
  for (const basename of ["Very long English filename ".repeat(12), "超长中文笔记标题".repeat(20), "ملاحظات البحث والمراجعة ".repeat(16)]) {
    const path = `Notes/${basename}.md`;
    const body = new ElementStub();
    home.renderFileList(body, [{ basename, path, parent: { path: "Notes" } }], "Empty");
    const elements = body.descendants();
    assert.ok(elements.some((element) => element.attributes.title === path));
    assert.ok(elements.some((element) => element.textContent === basename && element.attributes.dir === "auto"));
    assert.ok(elements.some((element) => element.attributes["aria-label"] === `Open ${basename}`));
  }
});

test("Recent notes show exact Inbox and Reviewed Properties without adding a placeholder", () => {
  const files = [
    { basename: "Captured", path: "Sources/Captured.md", parent: { path: "Sources" }, stat: { ctime: 3, mtime: 3 } },
    { basename: "Finished", path: "Notes/Finished.md", parent: { path: "Notes" }, stat: { ctime: 2, mtime: 2 } },
    { basename: "Ordinary", path: "Notes/Ordinary.md", parent: { path: "Notes" }, stat: { ctime: 1, mtime: 1 } },
  ];
  const frontmatter = new Map<object, Record<string, string>>([
    [files[0], { omd_home_status: "inbox" }],
    [files[1], { omd_home_status: "reviewed" }],
    [files[2], { omd_home_status: "pending" }],
  ]);
  const app = {
    vault: { getMarkdownFiles: () => files },
    metadataCache: { getFileCache: (file: object) => ({ frontmatter: frontmatter.get(file) }) },
    workspace: { openLinkText() {} },
  };
  const home = new Home({ app }, { isNotePinned: () => false, toggleNotePinned() {} });
  home.noteSnapshot = homeNoteList.buildHomeNoteSnapshot(files, (file) => ({ frontmatter: frontmatter.get(file) }));
  const recent = new ElementStub();

  home.renderWidgetBody("recent", recent);

  const rowFor = (basename: string) => {
    const row = recent.descendants().find((candidate) => (
      candidate.className === "omd-note-list-row"
      && candidate.descendants().some((element) => element.textContent === basename)
    ));
    assert.ok(row);
    return row;
  };
  const rowText = (basename: string) => rowFor(basename).descendants().map((element) => element.textContent);
  assert.ok(rowText("Captured").includes("Inbox"));
  assert.ok(rowText("Finished").includes("Reviewed"));
  assert.ok(!rowText("Ordinary").some((text) => text === "Inbox" || text === "Reviewed"));
  assert.equal(rowFor("Captured").children[0]?.attributes["aria-label"], "Open Captured. Status: Inbox.");
  assert.equal(rowFor("Finished").children[0]?.attributes["aria-label"], "Open Finished. Status: Reviewed.");
  assert.equal(rowFor("Ordinary").children[0]?.attributes["aria-label"], "Open Ordinary");
});

test("legacy pins move to the top of Recent before its row limit and unpin restores time order", () => {
  const files = Array.from({ length: 9 }, (_, index) => ({
    basename: `Note ${index + 1}`,
    path: `Notes/Note ${index + 1}.md`,
    parent: { path: "Notes" },
    stat: { ctime: index + 1, mtime: index + 1 },
  }));
  const legacyPinnedPath = files[0]!.path;
  const pinned = new Set([legacyPinnedPath]);
  const app = { workspace: { openLinkText() {} } };
  const plugin = {
    isNotePinned: (path: string) => pinned.has(path),
    toggleNotePinned() {},
  };
  const home = new Home({ app }, plugin);
  home.noteSnapshot = homeNoteList.buildHomeNoteSnapshot(files, () => ({}));
  const recent = new ElementStub();
  const renderedTitles = () => recent.descendants()
    .filter((element) => element.className === "omd-note-title")
    .map((element) => element.textContent);

  home.renderWidgetBody("recent", recent);

  assert.deepEqual(renderedTitles(), ["Note 1", "Note 9", "Note 8", "Note 7", "Note 6", "Note 5", "Note 4"]);
  assert.equal(new Set(renderedTitles()).size, 7, "a pinned note must not be duplicated");
  assert.equal(recent.descendants().filter((element) => element.className === "omd-note-title-pin").length, 1);

  pinned.clear();
  recent.empty();
  home.renderWidgetBody("recent", recent);

  assert.deepEqual(renderedTitles(), ["Note 9", "Note 8", "Note 7", "Note 6", "Note 5", "Note 4", "Note 3"]);
});

test("workflow status remains a Recent-only hint", () => {
  const file = { basename: "Reviewed note", path: "Notes/Reviewed.md", parent: { path: "Notes" } };
  const app = {
    metadataCache: { getFileCache: () => ({ frontmatter: { omd_home_status: "reviewed" } }) },
    workspace: { openLinkText() {} },
  };
  const home = new Home({ app }, { isNotePinned: () => false, toggleNotePinned() {} });
  const body = new ElementStub();

  home.renderFileList(body, [file], "Empty");

  assert.ok(!body.descendants().some((element) => element.textContent === "Reviewed"));
});

test("an empty Inbox points to reviewed notes in Recent notes", () => {
  const { home } = makeHome();
  const file = { basename: "Reviewed", path: "Sources/Reviewed.md", parent: { path: "Sources" }, stat: { ctime: 1, mtime: 1 } };
  home.noteSnapshot = homeNoteList.buildHomeNoteSnapshot([file], () => ({ frontmatter: { omd_home_status: "reviewed" } }));
  const body = new ElementStub();

  home.renderInbox(body, []);

  assert.ok(body.descendants().some((element) => element.textContent === "Reviewed notes remain available in Recent notes."));
});

test("a first-use Inbox offers Capture even when the vault already has ordinary notes", () => {
  let captures = 0;
  const home = new Home({}, { isNotePinned: () => false, openCaptureModal: () => { captures += 1; } });
  const file = { basename: "Existing", path: "Notes/Existing.md", parent: { path: "Notes" }, stat: { ctime: 1, mtime: 1 } };
  home.noteSnapshot = homeNoteList.buildHomeNoteSnapshot([file], () => ({}));
  const body = new ElementStub();
  home.renderWidgetBody("inbox", body);
  assert.ok(body.descendants().some((element) => element.textContent === "Your captures appear here for review"));
  const capture = body.descendants().find((element) => element.textContent === "Capture URL or file");
  assert.ok(capture);
  capture.listeners.get("click")?.({});
  assert.equal(captures, 1);
});

test("historical issue dismissal captures the exact issue ID in an accessible button", () => {
  let dismissedIssue = 0;
  const plugin = {
    lastErrorContext: "capture",
    lastErrorAt: Date.now(),
    lastErrorSource: "https://example.com/source",
    lastError: "Capture failed",
    captureFailureForCurrentIssue: () => null,
    dismissIssue: (issueId: number) => { dismissedIssue = issueId; },
  };
  const home = new Home({}, plugin);
  const body = new ElementStub();

  home.renderLastIssue(body, 41);

  const dismiss = body.descendants().find((element) => element.attributes["aria-label"] === "Dismiss Capture failed issue");
  assert.ok(dismiss);
  assert.equal(dismiss.tagName, "button");
  assert.equal(dismiss.type, "button");
  assert.equal(dismiss.attributes.title, "Dismiss Capture failed issue");
  dismiss.listeners.get("click")?.({});
  assert.equal(dismissedIssue, 41);
});

test("independent capture retry dismissal uses the exact failure ID", () => {
  let dismissedFailure = 0;
  const home = new Home({}, {
    dismissCaptureFailure: (failureId: number) => { dismissedFailure = failureId; },
    retryFailedCapture() {},
  });
  const body = new ElementStub();

  home.renderIndependentCaptureFailure(body, {
    id: 73,
    issueId: 18,
    issueContext: "capture",
    failedAt: Date.now(),
    detail: "Capture failed",
    request: { source: "https://example.com/source" },
  });

  const dismiss = body.descendants().find((element) => element.attributes["aria-label"] === "Dismiss capture retry");
  assert.ok(dismiss);
  assert.equal(dismiss.type, "button");
  dismiss.listeners.get("click")?.({});
  assert.equal(dismissedFailure, 73);
});

test("live Local AI setup state has no historical dismissal control", () => {
  const home = new Home({}, {
    localAiState: {
      daemonCode: "daemon_unreachable",
      daemonDetail: "Ollama is not reachable",
      activeAction: "",
      workflows: {},
    },
    captureFailureForCurrentIssue: () => null,
    aiSetupBusy: () => false,
    checkLocalAiConnection() {},
  });
  const body = new ElementStub();

  home.renderLocalAiAttention(body);

  assert.ok(!body.descendants().some((element) => element.attributes["aria-label"]?.startsWith("Dismiss")));
});

test("Reddit failures expose source and pasted-text recovery in both attention cards", () => {
  let pastedFailure = 0;
  const failure = { id: 81, issueId: 40, issueContext: "capture", failedAt: Date.now(), detail: "Reddit denied automatic access (HTTP 403).", request: { source: "https://www.reddit.com/r/test/comments/abc/post/" } };
  const plugin = {
    lastErrorContext: "capture", lastErrorAt: failure.failedAt, lastError: failure.detail, lastErrorSource: failure.request.source,
    captureFailureForCurrentIssue: () => failure,
    retryFailedCapture() {}, openRedditPageText: (id: number) => { pastedFailure = id; },
    captureActive: false, enrichmentActive: false,
  };
  const home = new Home({}, plugin);
  for (const independent of [false, true]) {
    const body = new ElementStub();
    if (independent) home.renderIndependentCaptureFailure(body, failure);
    else home.renderLastIssue(body, 40);
    const controls = body.descendants().filter((element) => ["Retry capture", "Open Reddit", "Paste page text"].includes(element.textContent));
    assert.equal(controls.length, 3);
    const paste = controls.find((element) => element.textContent === "Paste page text")!;
    assert.equal(paste.tagName, "button");
    paste.listeners.get("click")?.({});
    assert.equal(pastedFailure, 81);
  }
});

test("pasted-text recovery is absent for non-Reddit sources and post-capture AI failures", () => {
  const home = new Home({}, { retryFailedCapture() {} });
  for (const failure of [
    { issueContext: "capture", request: { source: "https://reddit.com.evil.example/comments/abc/" } },
    { issueContext: "ai", request: { source: "https://www.reddit.com/r/test/comments/abc/" } },
  ]) {
    const body = new ElementStub();
    home.renderIndependentCaptureFailure(body, { id: 1, failedAt: 1, detail: "Failure", ...failure });
    assert.ok(!body.descendants().some((element) => element.textContent === "Paste page text"));
  }
});

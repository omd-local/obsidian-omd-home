import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

class NativeSearchRecoveryStub {
  readonly app: unknown;
  readonly isUnloaded: () => boolean;

  constructor(app: unknown, options: { isUnloaded: () => boolean }) {
    this.app = app;
    this.isUnloaded = options.isUnloaded;
  }

  dispose() {}
}

function readSource(name: string): ts.SourceFile {
  return ts.createSourceFile(name, readFileSync(new URL(`../src/${name}`, import.meta.url), "utf8"), ts.ScriptTarget.Latest, true);
}

function nodesMatching<T extends ts.Node>(root: ts.Node, guard: (node: ts.Node) => node is T): T[] {
  const matches: T[] = [];
  function visit(node: ts.Node): void {
    if (guard(node)) matches.push(node);
    ts.forEachChild(node, visit);
  }
  visit(root);
  return matches;
}

function loadLayoutReady(platform: { isMacOS: boolean }): (this: Record<string, unknown>) => void {
  const source = readSource("main.ts");
  const registration = nodesMatching(source, ts.isCallExpression).find((node) =>
    ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "onLayoutReady",
  );
  assert.ok(registration, "The production startup must register its layout-ready callback");
  const callback = registration.arguments[0];
  assert.ok(callback && ts.isArrowFunction(callback));
  const compiled = ts.transpileModule(`function run() { return (${callback.getText(source)})(); }`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  return new Function("Platform", "isHostedApiProvider", "Notice", "NativeSearchRecovery", `${compiled}; return run;`)(
    platform, () => false, class {}, NativeSearchRecoveryStub,
  );
}

async function runStartup(options: { isMacOS: boolean; selectedCalendarIds: string[]; helperAvailable: boolean }): Promise<boolean[]> {
  const refreshCalls: boolean[] = [];
  const plugin = {
    app: {},
    nativeSearchRecovery: null as NativeSearchRecoveryStub | null,
    settings: { aiProvider: "ollama", selectedCalendarIds: options.selectedCalendarIds },
    unloaded: false,
    checkOllamaCli() {},
    async refreshCalendarEvents() {},
    recordIssue() {},
    refreshOpenViews() {},
    checkEnrichmentCapability() {},
    ensureLocalAiCatalog() {},
    hasEventKitHelper: () => options.helperAvailable,
    async refreshExternalCalendars(showNotice: boolean) { refreshCalls.push(showNotice); },
    async restoreHomeViews() {},
    async openInitialWorkspace() {},
    scheduleMarkdownViewActions() {},
  };
  loadLayoutReady({ isMacOS: options.isMacOS }).call(plugin);
  assert.ok(plugin.nativeSearchRecovery instanceof NativeSearchRecoveryStub);
  assert.equal(plugin.nativeSearchRecovery.app, plugin.app);
  assert.equal(plugin.nativeSearchRecovery.isUnloaded(), false);
  for (let index = 0; index < 8; index += 1) await Promise.resolve();
  return refreshCalls;
}

function loadCalendarRefresh(): (this: Record<string, unknown>, notify?: boolean) => Promise<void> {
  const source = readSource("main.ts");
  const method = nodesMatching(source, ts.isMethodDeclaration).find((node) =>
    node.name.getText(source) === "refreshExternalCalendars",
  );
  assert.ok(method, "Exercise the production Calendar refresh method");
  const compiled = ts.transpileModule(`class CalendarRefreshHarness { ${method.getText(source)} }`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  return new Function("Platform", "EventKitHelperCompatibilityError", "reconcileCalendarSelection", "Notice",
    `${compiled}; return CalendarRefreshHarness.prototype.refreshExternalCalendars;`,
  )({ isMacOS: true }, class {}, () => { throw new Error("Rejected reads must not reconcile selections"); }, class {});
}

function deniedCalendarRefresh(previousCalendars: Array<{ id: string; title: string }>) {
  const feedback: Array<{ tone: string; message: string }> = [];
  const settings = { selectedCalendarIds: ["calendar_A"], defaultExternalCalendarId: "calendar_A" };
  let savedSettings = 0;
  let refreshedViews = 0;
  const plugin = {
    externalCalendars: previousCalendars,
    settings,
    calendarLoading: false,
    calendarHelperProtocolStatus: "compatible",
    calendarHelperProtocolVersion: 3,
    lastError: "",
    hasEventKitHelper: () => true,
    eventKitBridge: {
      async requireCompatibleProtocol() { return 3; },
      async calendars() { throw new Error("Calendar access was not granted in System Settings"); },
    },
    setCalendarFeedback(tone: string, message: string) { feedback.push({ tone, message }); },
    recordIssue(scope: string, error: unknown) {
      assert.equal(scope, "calendar");
      this.lastError = error instanceof Error ? error.message : String(error);
    },
    async saveSettings() { savedSettings += 1; },
    clearIssue() { throw new Error("Rejected reads must not clear the Calendar issue"); },
    async refreshCalendarEvents() { throw new Error("Rejected reads must not start event refresh"); },
    refreshHomeViews() { refreshedViews += 1; },
  };
  return { plugin, feedback, settings, counts: () => ({ savedSettings, refreshedViews }) };
}

test("failed Calendar refresh distinguishes retained calendars from current permission", async () => {
  const previousCalendars = [{ id: "calendar_A", title: "QA calendar" }];
  const fixture = deniedCalendarRefresh(previousCalendars);
  await loadCalendarRefresh().call(fixture.plugin, false);

  assert.equal(fixture.plugin.externalCalendars, previousCalendars);
  assert.equal(fixture.plugin.settings, fixture.settings);
  assert.deepEqual(fixture.plugin.settings.selectedCalendarIds, ["calendar_A"]);
  assert.equal(fixture.plugin.settings.defaultExternalCalendarId, "calendar_A");
  assert.equal(fixture.plugin.calendarLoading, false);
  assert.deepEqual(fixture.counts(), { savedSettings: 0, refreshedViews: 1 });
  const lastFeedback = fixture.feedback.at(-1);
  assert.equal(lastFeedback?.tone, "error");
  assert.match(lastFeedback?.message ?? "", /Calendar refresh failed/u);
  assert.match(lastFeedback?.message ?? "", /Calendar access was not granted/u);
  assert.match(lastFeedback?.message ?? "", /Previously loaded calendars are still shown; this does not confirm current macOS Calendar access\./u);
});

test("failed first Calendar refresh does not claim that previous calendars are shown", async () => {
  const fixture = deniedCalendarRefresh([]);
  await loadCalendarRefresh().call(fixture.plugin, false);

  assert.deepEqual(fixture.plugin.externalCalendars, []);
  assert.equal(fixture.plugin.settings, fixture.settings);
  assert.deepEqual(fixture.counts(), { savedSettings: 0, refreshedViews: 1 });
  assert.equal(fixture.plugin.calendarLoading, false);
  assert.deepEqual(fixture.feedback.at(-1), {
    tone: "error",
    message: "Calendar refresh failed. Calendar access was not granted in System Settings",
  });
});

test("first startup does not request Calendar access before a calendar has been selected", async () => {
  assert.deepEqual(await runStartup({ isMacOS: true, selectedCalendarIds: [], helperAvailable: true }), []);
});

test("an existing selected Calendar setup retains its quiet startup refresh", async () => {
  assert.deepEqual(await runStartup({ isMacOS: true, selectedCalendarIds: ["calendar_A"], helperAvailable: true }), [false]);
});

test("startup never probes Calendar on another platform or without a helper", async () => {
  assert.deepEqual(await runStartup({ isMacOS: false, selectedCalendarIds: ["calendar_A"], helperAvailable: true }), []);
  assert.deepEqual(await runStartup({ isMacOS: true, selectedCalendarIds: ["calendar_A"], helperAvailable: false }), []);
});

test("native Calendar permission guidance precedes the first connection button", () => {
  const source = readSource("settings.ts");
  const section = nodesMatching(source, ts.isMethodDeclaration).find((node) => node.name.getText(source) === "renderCalendarSection");
  assert.ok(section?.body);
  const permission = section.body.statements.find((statement) =>
    nodesMatching(statement, ts.isCallExpression).some((node) =>
      ts.isPropertyAccessExpression(node.expression)
      && node.expression.name.text === "setName"
      && node.arguments[0] && ts.isStringLiteral(node.arguments[0])
      && node.arguments[0].text === "Calendar permission",
    ),
  );
  assert.ok(permission, "Use a native Setting for Calendar permission before asking for access");
  const firstButton = nodesMatching(section, ts.isCallExpression).find((node) =>
    ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "addButton",
  );
  assert.ok(firstButton);
  assert.ok(permission.end < firstButton.getStart(source), "Explain Full Access before the connection control");
  const description = nodesMatching(permission, ts.isCallExpression).find((node) =>
    ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "setDesc",
  )?.arguments[0];
  assert.ok(description && ts.isStringLiteral(description));
  assert.match(description.text, /Full Access/iu);
  assert.match(description.text, /calendar names and sources/iu);
  assert.match(description.text, /display and sync/iu);
  assert.match(description.text, /linked.event checks/iu);
  assert.match(description.text, /Recreate/iu);
  assert.match(description.text, /other calendars/iu);
  assert.match(description.text, /not a macOS permission limit/iu);
});

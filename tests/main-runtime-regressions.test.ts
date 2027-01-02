import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import ts from "typescript";
import {
  aiProviderDestination,
  aiProviderEnvVar,
  aiProviderLabel,
  isHostedApiProvider,
  modelIsCloudBacked,
  modelIsVerifiedOllamaCloud,
  selectedAiModel,
} from "../src/ai-provider.ts";
import {
  aggregateLocalAiState,
  buildConnectionSummary,
  buildModelEntry,
  createWorkflowSnapshot,
  deriveLocalAiDaemonCode,
  deriveLocalAiModelCode,
  describeDaemonReadiness,
  describeLocalCompletionCatalog,
  describeModelReadiness,
  embeddingModelPullCommand,
  localModelNamesMatch,
  mergeInspectedModelEntry,
  modelSupportsEmbedding,
  normalizeLocalOllamaHost,
  providerMode,
  resolveEmbeddingModelRevision,
} from "../src/local-ai-readiness.ts";
import { executeWithLocalAiGate } from "../src/local-ai-execution.ts";
import { OllamaLocalClient } from "../src/ollama-local-client.ts";
import { omdDiscoveryEnvironment } from "../src/omd-discovery.ts";
import { LocalAiError, type LocalAiModelInfo } from "../src/ollama-local-types.ts";
import { captureSourceInputError, socialCaptureProvider } from "../src/omnibox-utils.ts";
import { createCaptureFailureRecord, createCaptureRequest } from "../src/capture-request.ts";
import { summarizeProcessingEvents } from "../src/processing-state.ts";
import {
  CALENDAR_DETACH_CONFIRMATION,
  CALENDAR_EVENT_DELETE_CONFIRMATION,
  CALENDAR_NOTE_DELETE_CONFIRMATION,
  CALENDAR_RECREATE_CONFIRMATION,
  CALENDAR_WRITE_RESULT_UNKNOWN_MESSAGE,
  CalendarPartialActionError,
  calendarFetchWindow,
  calendarIdentityKeys,
  classifyLinkedAvailability,
  classifyLinkedChange,
  detachLinkedEvent,
  eventSyncHash,
  hasUnconfirmedCalendarWrite,
  isCalendarNoteErrorRecord,
  linkedEventSaveBlockReason,
  mergeExternalIntoLinked,
  resolveCalendarWriteOverride,
  stableExternalCandidates,
  summarizeCalendarSync,
  unconfirmedCalendarWriteRecord,
} from "../src/calendar-sync.ts";
import { eventNotePath, recordFromFrontmatter, serializeEventNote, updateEventNote } from "../src/event-note.ts";
import {
  EventKitHelperCompatibilityError,
  EventKitMutationError,
  eventKitMutationDefinitelyDidNotCommit,
  normalizeEventKitEvent,
} from "../src/eventkit-bridge.ts";
import { CalendarSnapshotChangedError, calendarEventVersion } from "../src/calendar-safety.ts";
import type { CalendarEventRecord } from "../src/model.ts";
import * as markdownFormatting from "../src/markdown-formatting.ts";
import { MARKDOWN_FORMATTING_PROTECTED_CONTENT_MESSAGE } from "../src/omd-bridge.ts";

// Execute the production methods with injected Obsidian/bridge boundaries. This
// keeps async race regressions runnable without loading the desktop application.
type Harness = Record<string, any>;

function loadMethods(file: string, names: string[], dependencies: Record<string, unknown> = {}): Harness {
  const source = ts.createSourceFile(file, readFileSync(resolve(file), "utf8"), ts.ScriptTarget.Latest, true);
  const members = source.statements.flatMap((node) => ts.isClassDeclaration(node) ? [...node.members] : []);
  const methods = names.map((name) => {
    const member = members.find((node) => node.name?.getText(source) === name);
    assert.ok(member, `Missing production member ${name}`);
    return member.getText(source);
  });
  const helpers = source.statements.filter((node) => ts.isFunctionDeclaration(node)
    && [
      "buildHostedState", "humanizeRetrievalWarning", "isEmbeddingRetrievalWarning", "localAiWorkflowLabel",
      "mapHostedErrorCode", "message", "noteFormattingFailureMessage", "isAbortError", "isModelReadinessCode", "ownsLocalAiConnectionState",
      "remapLocalAiError", "retrievalWarningForError", "summarizeSmokeResponse", "waitForSharedPromise",
    ].includes(node.name?.text ?? ""));
  const compiled = ts.transpileModule(
    `${helpers.map((node) => node.getText(source)).join("\n")}\nclass Harness { ${methods.join("\n")} }`,
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } },
  ).outputText;
  const resolvedDependencies = {
    omdDiscoveryEnvironment,
    CALENDAR_DETACH_CONFIRMATION,
    CALENDAR_EVENT_DELETE_CONFIRMATION,
    CALENDAR_NOTE_DELETE_CONFIRMATION,
    CALENDAR_RECREATE_CONFIRMATION,
    CALENDAR_WRITE_RESULT_UNKNOWN_MESSAGE,
    CalendarPartialActionError,
    eventKitMutationDefinitelyDidNotCommit,
    eventSyncHash,
    hasUnconfirmedCalendarWrite,
    isCalendarNoteErrorRecord,
    stableExternalCandidates,
    unconfirmedCalendarWriteRecord,
    ...dependencies,
  };
  return new Function(...Object.keys(resolvedDependencies), `${compiled}\nreturn new Harness();`)(...Object.values(resolvedDependencies)) as Harness;
}

function readMethod(file: string, name: string): string {
  const source = ts.createSourceFile(file, readFileSync(resolve(file), "utf8"), ts.ScriptTarget.Latest, true);
  const member = source.statements
    .flatMap((node) => ts.isClassDeclaration(node) ? [...node.members] : [])
    .find((node) => node.name?.getText(source) === name);
  assert.ok(member, `Missing production member ${name}`);
  return member.getText(source);
}

function readyHostedAiDisclosureCapability(): Record<string, unknown> {
  const ready = (reviewedOn: string, expiresOn: string, policyUrl: string) => ({
    status: "ready",
    code: null,
    reason: null,
    reviewed_on: reviewedOn,
    expires_on: expiresOn,
    policy_url: policyUrl,
  });
  return {
    schema_version: 1,
    checked_on: "2026-11-18",
    max_age_days: 90,
    providers: {
      openai: ready("2026-11-02", "2027-01-31", "https://developers.openai.com/api/docs/guides/your-data"),
      anthropic: ready(
        "2026-11-02",
        "2027-01-31",
        "https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data",
      ),
      deepseek: ready("2026-11-18", "2027-02-16", "https://api-docs.deepseek.com/guides/kv_cache/"),
    },
  };
}

function mainHarness(extraMethods: string[] = [], dependencies: Record<string, unknown> = {}): Harness {
  const notices: string[] = [];
  const plugin = loadMethods("src/main.ts", [
    "currentHostedProvider", "ensureHostedCredentialState", "loadHostedCredentialState", "syncHostedAiState",
    "beginHostedAiAction", "isCurrentHostedAiAction", "finishHostedAiAction", "checkHostedAiConnection",
    "hostedAiSignal", "cancelHostedAiAction", "invalidateCloudAnswerConsent", "saveHostedApiKey",
    "deleteHostedApiKey", "assertCloudConsentStillCurrent", "withLocalAiSignal", "aiSetupBusy", "canStartAiSetupAction",
    "beginHostedCredentialMutation", "finishHostedCredentialMutation", "assertProviderDestination", "assertHostedAiDisclosureReady", "renderRetrievalDiagnostics",
    "withCloudAnswerSignal", "cancelCloudAnswerRequests", ...extraMethods,
  ], {
    Notice: class { constructor(value: string) { notices.push(value); } },
    Platform: { isWin: false },
    providerLabel: aiProviderLabel,
    providerDomain: aiProviderDestination,
    aiProviderLabel,
    aiProviderDestination,
    isHostedApiProvider,
    LocalAiError,
    embeddingModelPullCommand,
    selectedAiModel,
    ...dependencies,
  });
  Object.assign(plugin, {
    app: { vault: { getMarkdownFiles: () => [] } },
    settings: { aiProvider: "openai", aiModel: "", aiModels: { openai: "" }, omdExecutable: "omd" },
    unloaded: false,
    localAiActionToken: 0,
    localAiEmbeddingProbe: null,
    localAiControllers: new Set<AbortController>(),
    cloudAnswerControllers: new Set<AbortController>(),
    hostedCredentialHydration: null,
    hostedCredentialHydrationProvider: null,
    hostedCredentialHydrationActionToken: null,
    hostedAiController: null,
    hostedCredentialMutation: null,
    cloudAnswerConsentGeneration: 0,
    cloudAnswerConsentModals: new Set(),
    captureModals: new Set(),
    localAiState: { activeAction: "" },
    hostedAiState: null,
    enrichmentCapability: {
      status: "ready",
      message: "OMD is ready.",
      capabilities: {
        enrich_note: { supported: true, schema_versions: [1] },
        hosted_ai_disclosure: readyHostedAiDisclosureCapability(),
      },
    },
    notices,
    feedback: [] as string[],
    issues: [] as unknown[],
    refreshHomeViews() {},
    clearIssue() {},
    recordIssue(_context: string, error: unknown) { plugin.issues.push(error); },
    setLocalAiFeedback(_tone: string, detail: string) { plugin.feedback.push(detail); },
    requireReadyOmdExecutable: async () => "/Applications/OMD/bin/omd",
  });
  if (typeof plugin.reconcileEmbeddingProbe !== "function") {
    plugin.reconcileEmbeddingProbe = () => {};
  }
  plugin.syncHostedAiState("");
  return plugin;
}

test("Calendar refresh tracking follows every known type:event note, not only the managed folder", () => {
  class TestFile {
    readonly path: string;
    readonly extension: string;
    constructor(path: string) {
      this.path = path;
      this.extension = path.endsWith(".md") ? "md" : "";
    }
  }
  const frontmatter = new Map<string, Record<string, unknown>>([
    ["Projects/Launch.md", { type: "event" }],
    ["Projects/Notes.md", { type: "note" }],
  ]);
  const files = new Map([...frontmatter.keys()].map((path) => [path, new TestFile(path)]));
  const plugin = loadMethods("src/main.ts", ["isCalendarEventPath"], { TFile: TestFile });
  Object.assign(plugin, {
    calendarEvents: [{ notePath: "Archive/Known event.md" }],
    app: {
      vault: { getFileByPath: (path: string) => files.get(path) ?? null },
      metadataCache: {
        getFileCache: (file: TestFile) => ({ frontmatter: frontmatter.get(file.path) }),
      },
    },
  });

  assert.equal(plugin.isCalendarEventPath("Calendar/Events/New.md"), true);
  assert.equal(plugin.isCalendarEventPath("Archive/Known event.md"), true);
  assert.equal(plugin.isCalendarEventPath("Projects/Launch.md"), true);
  assert.equal(plugin.isCalendarEventPath("Projects/Notes.md"), false);
  assert.equal(plugin.isCalendarEventPath("Projects/image.png"), false);
});

function deferred<T>() {
  let resolveValue!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((resolve, rejectPromise) => { resolveValue = resolve; reject = rejectPromise; });
  return { promise, resolve: resolveValue, reject };
}

test("calendar sync reads current event frontmatter before classifying simultaneous edits", async () => {
  const baseline = {
    id: "evt_conflict",
    title: "CAL-03 baseline",
    start: "2026-10-06T08:00:00.000Z",
    end: "2026-10-06T09:00:00.000Z",
    allDay: false,
    calendar: "Activity",
    source: "linked" as const,
    notePath: "Calendar/Events/CAL-03.md",
    appleCalendarId: "cal_1",
    appleItemId: "item_1",
    appleExternalId: "external_1",
  };
  const syncHash = eventSyncHash(baseline);
  const staleFrontmatter = {
    type: "event", "event-id": baseline.id, title: baseline.title,
    start: baseline.start, end: baseline.end, "all-day": false,
    calendar: baseline.calendar, "event-source": "linked",
    "apple-calendar-id": baseline.appleCalendarId,
    "apple-item-id": baseline.appleItemId,
    "apple-external-id": baseline.appleExternalId,
    "sync-hash": syncHash,
  };
  const currentFrontmatter = { ...staleFrontmatter, title: "CAL-03 – Note 1" };
  const external = {
    ...baseline,
    title: "CAL-03 – Calendar 1",
    source: "external" as const,
    syncHash: undefined,
  };
  const plugin = loadMethods("src/main.ts", [
    "readCalendarNoteSnapshot", "calendarNoteErrorRecord", "performCalendarRefresh",
  ], {
    Platform: { isMacOS: true },
    getFrontMatterInfo: () => ({ exists: true, frontmatter: "current" }),
    parseYaml: () => currentFrontmatter,
    recordFromFrontmatter,
    resolveCalendarWriteOverride,
    calendarFetchWindow,
    calendarIdentityKeys,
    stableExternalCandidates,
    classifyLinkedAvailability,
    classifyLinkedChange,
    mergeExternalIntoLinked,
    summarizeCalendarSync,
  });
  let noteWrites = 0;
  let calendarWrites = 0;
  Object.assign(plugin, {
    app: {
      vault: {
        getMarkdownFiles: () => [{ path: baseline.notePath, stat: { mtime: 123 } }],
        read: async () => "---\ntitle: current\n---\n",
      },
      metadataCache: { getFileCache: () => ({ frontmatter: staleFrontmatter }) },
    },
    settings: { selectedCalendarIds: ["cal_1"] },
    eventKitBridge: { events: async () => [external] },
    hasEventKitHelper: () => true,
    calendarWriteOverrides: new Map([[baseline.notePath, {
      event: { ...baseline, title: "Stale override must not replace raw Markdown" },
      modifiedAt: 123,
    }]]),
    calendarEvents: [],
    writeCalendarNote: async () => { noteWrites += 1; },
    pushLinkedEventToCalendar: async () => { calendarWrites += 1; },
    clearIssue() {},
    recordIssue() {},
    refreshOpenViews() {},
  });

  const summary = await plugin.performCalendarRefresh(true);

  assert.deepEqual(summary, { conflicts: 1, unavailable: 0, errors: 0, pending: 0 });
  assert.equal(plugin.calendarEvents[0].title, "CAL-03 – Note 1");
  assert.equal(plugin.calendarEvents[0].conflictExternal.title, "CAL-03 – Calendar 1");
  assert.equal(plugin.calendarEvents[0].syncState, "conflict");
  assert.equal(plugin.calendarWriteOverrides.size, 0, "a parsed raw snapshot retires its metadata-lag override");
  assert.equal(noteWrites, 0);
  assert.equal(calendarWrites, 0);
});

test("calendar sync surfaces invalid YAML as a per-note error without starting Calendar writes", async () => {
  let eventKitReads = 0;
  const plugin = loadMethods("src/main.ts", [
    "readCalendarNoteSnapshot", "calendarNoteErrorRecord", "performCalendarRefresh",
  ], {
    Platform: { isMacOS: false },
    getFrontMatterInfo: () => ({ exists: true, frontmatter: "title: [" }),
    parseYaml: () => { throw new Error("bad yaml"); },
    summarizeCalendarSync,
  });
  Object.assign(plugin, {
    app: {
      vault: {
        getMarkdownFiles: () => [{ path: "Calendar/Events/broken.md", stat: { mtime: 123 } }],
        read: async () => "---\ntitle: [\n---\n",
      },
      metadataCache: { getFileCache: () => ({ frontmatter: { type: "event" } }) },
    },
    calendarWriteOverrides: new Map(),
    calendarEvents: [],
    eventKitBridge: { events: async () => { eventKitReads += 1; return []; } },
    refreshOpenViews() {},
  });

  const summary = await plugin.performCalendarRefresh(true);
  assert.deepEqual(summary, { conflicts: 0, unavailable: 0, errors: 1, pending: 0 });
  assert.match(plugin.calendarEvents[0].title, /Cannot sync broken\.md: YAML frontmatter is invalid/);
  assert.equal(plugin.calendarEvents[0].syncState, "error");
  assert.equal(eventKitReads, 0, "no Calendar read or write may start from an invalid note snapshot");
});

test("calendar sync keeps path-managed notes with missing or invalid event schema visible as errors", async () => {
  const files = [
    { path: "Calendar/Events/no-frontmatter.md", stat: { mtime: 100 } },
    { path: "Calendar/Events/bad-schema.md", stat: { mtime: 200 } },
  ];
  const markdown = new Map([
    [files[0].path, "# No frontmatter"],
    [files[1].path, "---\ntype: event\ntitle: Missing dates\n---\n"],
  ]);
  const plugin = loadMethods("src/main.ts", [
    "readCalendarNoteSnapshot", "calendarNoteErrorRecord", "performCalendarRefresh",
  ], {
    Platform: { isMacOS: false },
    getFrontMatterInfo: (value: string) => value.startsWith("---")
      ? { exists: true, frontmatter: "schema" }
      : { exists: false, frontmatter: "" },
    parseYaml: () => ({ type: "event", title: "Missing dates" }),
    recordFromFrontmatter,
    resolveCalendarWriteOverride,
    summarizeCalendarSync,
  });
  Object.assign(plugin, {
    app: {
      vault: { getMarkdownFiles: () => files, read: async (file: { path: string }) => markdown.get(file.path) },
      metadataCache: { getFileCache: () => null },
    },
    calendarWriteOverrides: new Map(),
    calendarEvents: [],
    settings: { selectedCalendarIds: [] },
    refreshOpenViews() {},
  });

  const summary = await plugin.performCalendarRefresh(false);
  assert.deepEqual(summary, { conflicts: 0, unavailable: 0, errors: 2, pending: 0 });
  assert.match(plugin.calendarEvents[0].title, /YAML frontmatter is missing/);
  assert.match(plugin.calendarEvents[1].title, /missing required event fields/);
});

test("calendar sync preserves the concrete EventKit failure instead of reporting completion", async () => {
  const plugin = loadMethods("src/main.ts", ["performCalendarRefresh"], {
    Platform: { isMacOS: true },
    calendarFetchWindow,
    summarizeCalendarSync,
  });
  Object.assign(plugin, {
    app: {
      vault: { getMarkdownFiles: () => [] },
      metadataCache: { getFileCache: () => null },
    },
    settings: { selectedCalendarIds: ["cal_1"] },
    eventKitBridge: { events: async () => { throw new Error("EventKit timed out"); } },
    hasEventKitHelper: () => true,
    calendarWriteOverrides: new Map(),
    calendarEvents: [],
    lastError: "",
    clearIssue() {},
    recordIssue(_context: string, error: Error) { plugin.lastError = error.message; },
    refreshOpenViews() {},
  });

  await assert.rejects(plugin.performCalendarRefresh(true), /EventKit timed out/);
  assert.deepEqual(plugin.calendarEvents, []);
});

for (const failedRead of ["events", "lookup"] as const) {
  test(`Calendar Sync clears a transient EventKit ${failedRead} failure and heals on retry`, async () => {
    const linked: CalendarEventRecord = {
      id: "evt_retry", title: "Retry fixture", start: "2026-10-08T10:00:00.000Z",
      end: "2026-10-08T11:00:00.000Z", allDay: false, calendar: "Activity",
      source: "linked", notePath: "Calendar/Events/retry.md", appleCalendarId: "cal_1",
      appleItemId: "item_1", appleExternalId: "external_1",
    };
    linked.syncHash = eventSyncHash(linked);
    const outside: CalendarEventRecord = {
      ...linked,
      id: "apple:item_1",
      source: "external",
      notePath: undefined,
      syncHash: undefined,
    };
    let eventReads = 0;
    let lookupReads = 0;
    let currentIssue = "";
    const plugin = loadMethods("src/main.ts", [
      "synchronizeCalendarEvents", "runCalendarRefresh", "performCalendarRefresh",
    ], {
      Platform: { isMacOS: true },
      calendarFetchWindow,
      calendarIdentityKeys,
      stableExternalCandidates,
      classifyLinkedChange,
      mergeExternalIntoLinked,
      summarizeCalendarSync,
    });
    Object.assign(plugin, {
      app: {
        vault: { getMarkdownFiles: () => [{ path: linked.notePath, stat: { mtime: 100 } }] },
        metadataCache: { getFileCache: () => ({ frontmatter: { type: "event" } }) },
      },
      readCalendarNoteSnapshot: async () => ({ event: linked, markdown: "exact" }),
      settings: { selectedCalendarIds: ["cal_1"] },
      hasEventKitHelper: () => true,
      eventKitBridge: {
        events: async () => {
          eventReads += 1;
          if (failedRead === "events" && eventReads === 1) throw new Error("EventKit transient read failure");
          return failedRead === "events" ? [outside] : [];
        },
        lookup: async () => {
          lookupReads += 1;
          if (failedRead === "lookup" && lookupReads === 1) throw new Error("EventKit transient read failure");
          return outside;
        },
      },
      calendarWriteOverrides: new Map(),
      calendarEvents: [],
      calendarRefresh: null,
      clearIssue() { currentIssue = ""; },
      recordIssue(_context: string, error: Error) { currentIssue = error.message; },
      refreshOpenViews() {},
    });

    await assert.rejects(plugin.synchronizeCalendarEvents(), /EventKit transient read failure/);
    assert.equal(plugin.calendarRefresh, null, "a rejected refresh must release the shared refresh gate");
    assert.equal(plugin.calendarEvents[0].syncState, "error");
    assert.equal(plugin.calendarEvents[0].unavailableReason, "setup-or-read-failure");
    assert.match(currentIssue, /EventKit transient read failure/);

    const summary = await plugin.synchronizeCalendarEvents();
    assert.deepEqual(summary, { conflicts: 0, unavailable: 0, errors: 0, pending: 0 });
    assert.equal(plugin.calendarRefresh, null);
    assert.equal(plugin.calendarEvents[0].syncState, "clean");
    assert.equal(plugin.calendarEvents[0].unavailableReason, undefined);
    assert.equal(currentIssue, "");
    assert.equal(eventReads, 2);
    assert.equal(lookupReads, failedRead === "lookup" ? 2 : 0);
  });
}

test("Calendar refresh queues one later pass and preserves its reconcile intent", async () => {
  const firstEntered = deferred<void>();
  const releaseFirst = deferred<void>();
  const passes: boolean[] = [];
  const plugin = loadMethods("src/main.ts", [
    "refreshCalendarEvents", "synchronizeCalendarEvents", "runCalendarRefresh",
  ]);
  Object.assign(plugin, {
    calendarRefresh: null,
    calendarRefreshQueued: null,
    calendarRefreshQueuedReconcile: false,
    performCalendarRefresh: async (reconcile: boolean) => {
      passes.push(reconcile);
      if (passes.length === 1) {
        firstEntered.resolve();
        await releaseFirst.promise;
        plugin.calendarEvents = [{ id: "deleted-stale" }];
      } else {
        plugin.calendarEvents = [];
      }
      return { conflicts: 0, unavailable: 0, errors: 0, pending: 0 };
    },
    calendarEvents: [],
  });

  const first = plugin.refreshCalendarEvents();
  await firstEntered.promise;
  const afterDelete = plugin.refreshCalendarEvents();
  const explicitSync = plugin.synchronizeCalendarEvents();
  releaseFirst.resolve();
  await Promise.all([first, afterDelete, explicitSync]);

  assert.deepEqual(passes, [false, true], "overlapping requests coalesce into one later pass with Sync intent");
  assert.deepEqual(plugin.calendarEvents, [], "the later pass must remove data restored by a stale in-flight snapshot");
});

test("a queued Calendar refresh still runs after the active pass rejects", async () => {
  const firstEntered = deferred<void>();
  const rejectFirst = deferred<void>();
  let passes = 0;
  const plugin = loadMethods("src/main.ts", ["refreshCalendarEvents", "runCalendarRefresh"]);
  Object.assign(plugin, {
    calendarRefresh: null,
    calendarRefreshQueued: null,
    calendarRefreshQueuedReconcile: false,
    performCalendarRefresh: async () => {
      passes += 1;
      if (passes === 1) {
        firstEntered.resolve();
        await rejectFirst.promise;
        throw new Error("stale pass failed");
      }
      plugin.calendarEvents = [];
      return { conflicts: 0, unavailable: 0, errors: 0, pending: 0 };
    },
    calendarEvents: [{ id: "deleted-stale" }],
  });

  const first = plugin.refreshCalendarEvents();
  const firstFailure = assert.rejects(first, /stale pass failed/);
  await firstEntered.promise;
  const queued = plugin.refreshCalendarEvents();
  rejectFirst.resolve();
  await firstFailure;
  await queued;
  assert.equal(passes, 2);
  assert.deepEqual(plugin.calendarEvents, []);
});

test("a queued Calendar Sync cannot start after OMD Home unloads", async () => {
  const firstEntered = deferred<void>();
  const releaseFirst = deferred<void>();
  const passes: boolean[] = [];
  const plugin = loadMethods("src/main.ts", [
    "refreshCalendarEvents", "synchronizeCalendarEvents", "runCalendarRefresh",
  ]);
  Object.assign(plugin, {
    unloaded: false,
    calendarLifecycleGeneration: 4,
    calendarRefresh: null,
    calendarRefreshQueued: null,
    calendarRefreshQueuedReconcile: false,
    performCalendarRefresh: async (reconcile: boolean) => {
      passes.push(reconcile);
      firstEntered.resolve();
      await releaseFirst.promise;
      return { conflicts: 0, unavailable: 0, errors: 0, pending: 0 };
    },
    calendarEvents: [{ id: "preserved-after-unload" }],
  });

  const active = plugin.refreshCalendarEvents();
  await firstEntered.promise;
  const queued = plugin.synchronizeCalendarEvents();
  plugin.unloaded = true;
  plugin.calendarLifecycleGeneration += 1;
  releaseFirst.resolve();

  await active;
  await assert.rejects(queued, /disabled.*Calendar sync stopped/);
  assert.deepEqual(passes, [false], "the queued reconcile pass must never start in an unloaded lifecycle");
  assert.deepEqual(plugin.calendarEvents, [{ id: "preserved-after-unload" }]);
  assert.equal(plugin.calendarRefresh, null);
  assert.equal(plugin.calendarRefreshQueued, null);
});

for (const direction of ["external", "vault"] as const) {
  test(`Calendar ${direction} reconciliation cannot mutate or publish after unload`, async () => {
    const baseline: CalendarEventRecord = {
      id: `evt_unload_${direction}`,
      title: "Lifecycle baseline",
      start: "2026-10-08T10:00:00.000Z",
      end: "2026-10-08T11:00:00.000Z",
      allDay: false,
      calendar: "Activity",
      source: "linked",
      notePath: `Calendar/Events/unload-${direction}.md`,
      appleCalendarId: "cal_1",
      appleItemId: `item_${direction}`,
      appleExternalId: `external_${direction}`,
      syncState: "clean",
    };
    const syncHash = eventSyncHash(baseline);
    const vault = direction === "vault"
      ? { ...baseline, title: "Changed in Vault", syncHash }
      : { ...baseline, syncHash };
    const outside: CalendarEventRecord = {
      ...baseline,
      title: direction === "external" ? "Changed in Calendar" : baseline.title,
      source: "external",
      notePath: undefined,
      syncHash: undefined,
      externalModifiedAt: "2026-10-08T09:59:00.000Z",
    };
    const mutationEntered = deferred<void>();
    const releaseMutation = deferred<void>();
    let noteWrites = 0;
    let calendarWrites = 0;
    let renders = 0;
    const plugin = loadMethods("src/main.ts", ["performCalendarRefresh"], {
      Platform: { isMacOS: true },
      calendarFetchWindow,
      calendarIdentityKeys,
      stableExternalCandidates,
      classifyLinkedChange,
      mergeExternalIntoLinked,
      summarizeCalendarSync,
      CalendarSnapshotChangedError,
    });
    Object.assign(plugin, {
      unloaded: false,
      calendarLifecycleGeneration: 8,
      app: {
        vault: { getMarkdownFiles: () => [{ path: vault.notePath, stat: { mtime: 100 } }] },
        metadataCache: { getFileCache: () => ({ frontmatter: { type: "event" } }) },
      },
      readCalendarNoteSnapshot: async () => ({ event: vault, markdown: "exact" }),
      settings: { selectedCalendarIds: ["cal_1"] },
      hasEventKitHelper: () => true,
      eventKitBridge: { events: async () => [outside] },
      calendarWriteOverrides: new Map(),
      calendarEvents: [{ id: "pre-unload-sentinel" }],
      revalidateCalendarWrite: async () => ({
        event: vault,
        external: outside,
        expectedMarkdown: "exact",
        blocked: false,
      }),
      writeCalendarNote: async (
        _event: CalendarEventRecord,
        _expected: string,
        continuationIsCurrent: () => boolean,
      ) => {
        mutationEntered.resolve();
        await releaseMutation.promise;
        if (!continuationIsCurrent()) throw new Error("This Calendar action is no longer current");
        noteWrites += 1;
        return vault;
      },
      pushLinkedEventToCalendar: async (
        _event: CalendarEventRecord,
        _expected: string,
        _outside: CalendarEventRecord,
        continuationIsCurrent: () => boolean,
      ) => {
        mutationEntered.resolve();
        await releaseMutation.promise;
        if (!continuationIsCurrent()) throw new Error("This Calendar action is no longer current");
        calendarWrites += 1;
        return vault;
      },
      clearIssue() {},
      recordIssue() {},
      refreshOpenViews() { renders += 1; },
    });

    const syncing = plugin.performCalendarRefresh(true, 8);
    await mutationEntered.promise;
    plugin.unloaded = true;
    plugin.calendarLifecycleGeneration += 1;
    releaseMutation.resolve();

    await assert.rejects(syncing, /disabled.*Calendar sync stopped/);
    assert.equal(noteWrites, 0);
    assert.equal(calendarWrites, 0);
    assert.equal(renders, 0);
    assert.deepEqual(plugin.calendarEvents, [{ id: "pre-unload-sentinel" }]);
  });
}

test("Calendar refresh cannot publish a fetched snapshot after unload", async () => {
  const eventRead = deferred<CalendarEventRecord[]>();
  let renders = 0;
  let issues = 0;
  const plugin = loadMethods("src/main.ts", ["performCalendarRefresh"], {
    Platform: { isMacOS: true },
    calendarFetchWindow,
    summarizeCalendarSync,
  });
  Object.assign(plugin, {
    unloaded: false,
    calendarLifecycleGeneration: 11,
    app: {
      vault: { getMarkdownFiles: () => [] },
      metadataCache: { getFileCache: () => null },
    },
    settings: { selectedCalendarIds: ["cal_1"] },
    hasEventKitHelper: () => true,
    eventKitBridge: { events: async () => await eventRead.promise },
    calendarWriteOverrides: new Map(),
    calendarEvents: [{ id: "visible-before-unload" }],
    clearIssue() {},
    recordIssue() { issues += 1; },
    refreshOpenViews() { renders += 1; },
  });

  const refreshing = plugin.performCalendarRefresh(false, 11);
  plugin.unloaded = true;
  plugin.calendarLifecycleGeneration += 1;
  eventRead.resolve([]);

  await assert.rejects(refreshing, /disabled.*Calendar sync stopped/);
  assert.equal(issues, 0, "a disposed bridge result must not replace the lifecycle stop reason");
  assert.equal(renders, 0);
  assert.deepEqual(plugin.calendarEvents, [{ id: "visible-before-unload" }]);
});

test("zero selected calendars need no helper, clear stale issues, and mark links deselected", async () => {
  const linked: CalendarEventRecord = {
    id: "evt_deselected", title: "Deselected fixture", start: "2026-10-08T10:00:00.000Z",
    end: "2026-10-08T11:00:00.000Z", allDay: false, calendar: "Old",
    source: "linked", notePath: "Calendar/Events/deselected.md", appleCalendarId: "cal_old",
    appleItemId: "item_old", appleExternalId: "external_1",
  };
  let clearCalls = 0;
  let bridgeCalls = 0;
  const plugin = loadMethods("src/main.ts", ["performCalendarRefresh"], {
    Platform: { isMacOS: true },
    calendarFetchWindow,
    calendarIdentityKeys,
    stableExternalCandidates,
    summarizeCalendarSync,
  });
  Object.assign(plugin, {
    app: {
      vault: { getMarkdownFiles: () => [{ path: linked.notePath, stat: { mtime: 100 } }] },
      metadataCache: { getFileCache: () => ({ frontmatter: { type: "event" } }) },
    },
    readCalendarNoteSnapshot: async () => ({ event: linked, markdown: "exact" }),
    settings: { selectedCalendarIds: [] },
    hasEventKitHelper: () => false,
    eventKitBridge: {
      events: async () => { bridgeCalls++; return []; },
      lookup: async () => { bridgeCalls++; return null; },
    },
    calendarWriteOverrides: new Map(),
    calendarEvents: [],
    clearIssue() { clearCalls++; },
    recordIssue() { assert.fail("zero selection must not report a helper failure"); },
    refreshOpenViews() {},
  });

  const summary = await plugin.performCalendarRefresh(true);
  assert.deepEqual(summary, {
    conflicts: 0,
    unavailable: 1,
    errors: 0,
    pending: 0,
    recoveryTitles: ["Deselected fixture"],
  });
  assert.equal(plugin.calendarEvents[0].unavailableReason, "calendar-deselected");
  assert.equal(clearCalls, 1);
  assert.equal(bridgeCalls, 0);
});

test("deselecting one linked Calendar cannot create a duplicate and reselecting restores clean", async () => {
  const external: CalendarEventRecord = {
    id: "apple:item_b",
    title: "CAL-03 Unselected Calendar Fixture",
    start: "2026-10-22T10:00:00.000Z",
    end: "2026-10-22T10:30:00.000Z",
    allDay: false,
    calendar: "Calendar B",
    source: "external",
    appleCalendarId: "cal_b",
    appleItemId: "item_b",
    appleExternalId: "external_b",
    externalModifiedAt: "2026-10-19T00:00:00.000Z",
  };
  const linked: CalendarEventRecord = {
    ...external,
    id: "evt_unselected_b",
    source: "linked",
    notePath: "Calendar/Events/cal-03-unselected-calendar-fixture.md",
    syncHash: eventSyncHash(external),
    syncState: "clean",
  };
  let visibleExternal: CalendarEventRecord[] = [];
  let lookups = 0;
  let noteWrites = 0;
  let calendarWrites = 0;
  const plugin = loadMethods("src/main.ts", ["performCalendarRefresh"], {
    Platform: { isMacOS: true },
    calendarFetchWindow,
    calendarIdentityKeys,
    stableExternalCandidates,
    classifyLinkedChange,
    mergeExternalIntoLinked,
    summarizeCalendarSync,
  });
  Object.assign(plugin, {
    app: {
      vault: { getMarkdownFiles: () => [{ path: linked.notePath, stat: { mtime: 100 } }] },
      metadataCache: { getFileCache: () => ({ frontmatter: { type: "event" } }) },
    },
    readCalendarNoteSnapshot: async () => ({ event: linked, markdown: "exact" }),
    settings: { defaultExternalCalendarId: "cal_a", selectedCalendarIds: ["cal_a"] },
    hasEventKitHelper: () => true,
    eventKitBridge: {
      events: async () => visibleExternal,
      lookup: async () => { lookups++; return null; },
    },
    writeCalendarNote: async (event: CalendarEventRecord) => { noteWrites++; return event; },
    pushLinkedEventToCalendar: async (event: CalendarEventRecord) => { calendarWrites++; return event; },
    calendarWriteOverrides: new Map(),
    calendarEvents: [],
    clearIssue() {},
    recordIssue() {},
    refreshOpenViews() {},
  });

  const deselected = await plugin.performCalendarRefresh(true);
  assert.deepEqual(deselected, {
    conflicts: 0,
    unavailable: 1,
    errors: 0,
    pending: 0,
    recoveryTitles: ["CAL-03 Unselected Calendar Fixture"],
  });
  assert.equal(plugin.calendarEvents.length, 1);
  assert.equal(plugin.calendarEvents[0].unavailableReason, "calendar-deselected");
  assert.equal(lookups, 0, "an unselected Calendar must not be treated as a missing event");
  assert.equal(noteWrites, 0);
  assert.equal(calendarWrites, 0, "deselection must never copy the event into the new default Calendar");

  plugin.settings.selectedCalendarIds = ["cal_a", "cal_b"];
  visibleExternal = [external];
  const restored = await plugin.performCalendarRefresh(true);
  assert.deepEqual(restored, { conflicts: 0, unavailable: 0, errors: 0, pending: 0 });
  assert.equal(plugin.calendarEvents.length, 1, "reselection must not duplicate the external event");
  assert.equal(plugin.calendarEvents[0].syncState, "clean");
  assert.equal(plugin.calendarEvents[0].unavailableReason, undefined);
  assert.equal(plugin.calendarEvents[0].appleItemId, "item_b");
  assert.equal(noteWrites, 0);
  assert.equal(calendarWrites, 0);
});

test("a stable match in a newly selected calendar rebinds even when the saved calendar is deselected", async () => {
  const linked: CalendarEventRecord = {
    id: "evt_moved", title: "Moved fixture", start: "2026-10-08T10:00:00.000Z",
    end: "2026-10-08T11:00:00.000Z", allDay: false, calendar: "Old",
    source: "linked", notePath: "Calendar/Events/moved.md", appleCalendarId: "cal_old",
    appleItemId: "item_old", appleExternalId: "stable_external",
  };
  linked.syncHash = eventSyncHash(linked);
  const outside: CalendarEventRecord = {
    ...linked,
    id: "apple:item_new", source: "external", notePath: undefined, syncHash: undefined,
    calendar: "New", appleCalendarId: "cal_new", appleItemId: "item_new",
  };
  let lookups = 0;
  const plugin = loadMethods("src/main.ts", ["performCalendarRefresh"], {
    Platform: { isMacOS: true },
    calendarFetchWindow,
    calendarIdentityKeys,
    stableExternalCandidates,
    classifyLinkedChange,
    mergeExternalIntoLinked,
    summarizeCalendarSync,
  });
  Object.assign(plugin, {
    app: {
      vault: { getMarkdownFiles: () => [{ path: linked.notePath, stat: { mtime: 100 } }] },
      metadataCache: { getFileCache: () => ({ frontmatter: { type: "event" } }) },
    },
    readCalendarNoteSnapshot: async () => ({ event: linked, markdown: "exact" }),
    settings: { selectedCalendarIds: ["cal_new"] },
    hasEventKitHelper: () => true,
    eventKitBridge: {
      events: async () => [outside],
      lookup: async () => { lookups++; return null; },
    },
    calendarWriteOverrides: new Map(),
    calendarEvents: [],
    clearIssue() {},
    recordIssue() {},
    refreshOpenViews() {},
  });

  await plugin.performCalendarRefresh(false);
  assert.equal(plugin.calendarEvents[0].syncState, "pending");
  assert.equal(plugin.calendarEvents[0].unavailableReason, undefined);
  assert.equal(plugin.calendarEvents[0].conflictExternal.appleCalendarId, "cal_new");
  assert.equal(lookups, 0);
});

test("calendar sync fails explicitly when selected calendars have no executable helper", async () => {
  let issue = "";
  const linked: CalendarEventRecord = {
    id: "evt_helper", title: "Helper fixture", start: "2026-10-08T10:00:00.000Z",
    end: "2026-10-08T11:00:00.000Z", allDay: false, calendar: "Activity",
    source: "linked", notePath: "Calendar/Events/helper.md", appleCalendarId: "cal_1",
    appleItemId: "item_1", appleExternalId: "external_1",
  };
  const plugin = loadMethods("src/main.ts", ["performCalendarRefresh"], {
    Platform: { isMacOS: true },
    calendarFetchWindow,
    calendarIdentityKeys,
    summarizeCalendarSync,
  });
  Object.assign(plugin, {
    app: {
      vault: { getMarkdownFiles: () => [{ path: linked.notePath, stat: { mtime: 100 } }] },
      metadataCache: { getFileCache: () => ({ frontmatter: { type: "event" } }) },
    },
    readCalendarNoteSnapshot: async () => ({ event: linked, markdown: "exact" }),
    settings: { selectedCalendarIds: ["cal_1"] },
    hasEventKitHelper: () => false,
    calendarWriteOverrides: new Map(),
    calendarEvents: [],
    recordIssue(_context: string, error: Error) { issue = error.message; },
    refreshOpenViews() {},
  });

  await assert.rejects(plugin.performCalendarRefresh(true), /Calendar component is unavailable/);
  assert.match(issue, /Settings → OMD Home → Calendar → Install OMD Companion/u);
  assert.match(issue, /Check setup if the component is still shown as missing/u);
  assert.doesNotMatch(issue, /Build the helper|absolute helper path/u);
  assert.equal(plugin.calendarEvents[0].syncState, "error");
  assert.equal(plugin.calendarEvents[0].unavailableReason, "setup-or-read-failure");
});

test("an imported all-day note keeps its on-disk editor baseline until explicit Sync", async (t) => {
  const file = { path: "Calendar/Events/LA spring.md", stat: { mtime: 100 } };
  const pending: CalendarEventRecord = {
    id: "apple:imported", title: "LA spring", calendar: "LA", allDay: true,
    start: "2027-03-14", end: "2027-03-15", appleCalendarId: "cal_la",
    appleItemId: "item_la", appleExternalId: "fixture_la", source: "linked",
    notePath: file.path, syncState: "pending", pendingDirection: "vault",
  };
  const outside: CalendarEventRecord = {
    ...pending, source: "external", notePath: undefined, syncState: "clean", pendingDirection: undefined,
    externalModifiedAt: "2026-12-21T00:00:00.000Z",
  };
  let persisted = pending;
  const snapshot = () => ({
    event: { ...persisted, vaultModifiedAt: new Date(file.stat.mtime).toISOString() },
    markdown: serializeEventNote(persisted),
  });
  const plugin = loadMethods("src/main.ts", [
    "performCalendarRefresh", "calendarNoteSnapshotForAction", "revalidateCalendarWrite", "readFreshExternalEvent",
  ], {
    Platform: { isMacOS: true }, calendarFetchWindow, calendarIdentityKeys, stableExternalCandidates,
    classifyLinkedChange, mergeExternalIntoLinked, summarizeCalendarSync, CalendarSnapshotChangedError,
    calendarEventVersion,
  });
  let writes = 0;
  Object.assign(plugin, {
    app: {
      vault: { getMarkdownFiles: () => [file] },
      metadataCache: { getFileCache: () => null },
    },
    settings: { selectedCalendarIds: ["cal_la"] },
    hasEventKitHelper: () => true,
    eventKitBridge: { events: async () => [outside], lookup: async () => outside },
    readCalendarNoteSnapshot: snapshot,
    readCalendarNoteSnapshotByPath: snapshot,
    pushLinkedEventToCalendar: async () => { assert.fail("establishing the baseline must not modify Apple Calendar"); },
    writeCalendarNote: async (event: CalendarEventRecord, expectedMarkdown: string) => {
      assert.equal(expectedMarkdown, snapshot().markdown);
      persisted = event;
      file.stat.mtime++;
      writes++;
      return snapshot().event;
    },
    calendarWriteOverrides: new Map(), calendarEvents: [],
    clearIssue() {}, recordIssue() {}, refreshOpenViews() {},
  });

  for (const state of ["pending", "error"] as const) {
    await t.test(state, async () => {
      persisted = state === "pending" ? pending : {
        ...pending,
        syncState: "error",
        pendingDirection: undefined,
        externalModifiedAt: outside.externalModifiedAt,
      };
      writes = 0;
      const preview = await plugin.performCalendarRefresh(false);
      assert.equal(preview.errors, state === "error" ? 1 : 0);
      assert.equal(preview.unavailable, state === "pending" ? 1 : 0);
      assert.equal(writes, 0);
      const beforeSync = plugin.calendarEvents[0];
      assert.equal(beforeSync.syncState, state === "pending" ? "unavailable" : "error");
      if (state === "pending") {
        assert.equal(beforeSync.unavailableReason, "write-result-unknown");
      } else {
        assert.equal(beforeSync.pendingDirection, undefined);
        assert.equal(beforeSync.conflictExternal, undefined);
        assert.equal(beforeSync.unavailableReason, "setup-or-read-failure");
      }
      await plugin.calendarNoteSnapshotForAction(beforeSync);
      assert.deepEqual(await plugin.performCalendarRefresh(true), { conflicts: 0, unavailable: 0, errors: 0, pending: 0 });
      assert.equal(writes, 1);
      assert.equal(persisted.syncState, "clean");
      assert.equal(persisted.syncHash, eventSyncHash(outside));
      assert.equal(persisted.externalModifiedAt, outside.externalModifiedAt);
      await assert.rejects(plugin.calendarNoteSnapshotForAction(beforeSync), CalendarSnapshotChangedError);
      await plugin.performCalendarRefresh(false);
      const reopened = plugin.calendarEvents[0];
      await plugin.calendarNoteSnapshotForAction(reopened);
      persisted = { ...persisted, title: "Concurrent note edit" };
      file.stat.mtime++;
      await assert.rejects(plugin.calendarNoteSnapshotForAction(reopened), CalendarSnapshotChangedError);
      assert.equal(writes, 1);
    });
  }
});

test("calendar refresh keeps writable notes clean and requires Sync for real Calendar changes", async () => {
  const linked: CalendarEventRecord = {
    id: "evt_token", title: "Token fixture", start: "2026-10-08T10:00:00.000Z",
    end: "2026-10-08T11:00:00.000Z", allDay: false, calendar: "Activity",
    source: "linked", notePath: "Calendar/Events/token.md", appleCalendarId: "cal_1",
    appleItemId: "item_1", appleExternalId: "external_1",
  };
  linked.syncHash = eventSyncHash(linked);
  // EventKit returns an explicit false for writable calendars. The note omits that flag.
  let outside = normalizeEventKitEvent({
    ...linked,
    id: "apple:item_1", source: "external", notePath: undefined, syncHash: undefined,
    readOnly: false,
  });
  let written: CalendarEventRecord | undefined;
  let writeCount = 0;
  const plugin = loadMethods("src/main.ts", ["performCalendarRefresh"], {
    Platform: { isMacOS: true },
    calendarFetchWindow,
    calendarIdentityKeys,
    classifyLinkedChange,
    mergeExternalIntoLinked,
    summarizeCalendarSync,
    CalendarSnapshotChangedError,
  });
  Object.assign(plugin, {
    app: {
      vault: { getMarkdownFiles: () => [{ path: linked.notePath, stat: { mtime: 100 } }] },
      metadataCache: { getFileCache: () => ({ frontmatter: { type: "event" } }) },
    },
    readCalendarNoteSnapshot: async () => ({
      event: { ...linked, vaultModifiedAt: new Date(100).toISOString() },
      markdown: "exact",
    }),
    revalidateCalendarWrite: async (event: CalendarEventRecord, external: CalendarEventRecord) => ({
      event, external, expectedMarkdown: "exact", blocked: false,
    }),
    writeCalendarNote: async (next: CalendarEventRecord) => {
      writeCount += 1;
      written = next;
      return next;
    },
    settings: { selectedCalendarIds: ["cal_1"] },
    hasEventKitHelper: () => true,
    eventKitBridge: { events: async () => [outside] },
    calendarWriteOverrides: new Map(),
    calendarEvents: [],
    clearIssue() {},
    recordIssue() {},
    refreshOpenViews() {},
  });

  for (const reconcile of [false, true, false]) {
    const summary = await plugin.performCalendarRefresh(reconcile);
    assert.equal(summary.pending, 0, "reopening an unchanged writable note should allow editing");
    assert.equal(plugin.calendarEvents[0].syncState, "clean");
  }
  assert.equal(writeCount, 0, "Sync should not rewrite an unchanged note");

  outside.title = "Apple Calendar edit";
  await plugin.performCalendarRefresh(false);
  assert.equal(plugin.calendarEvents[0].pendingDirection, "external");
  outside.title = linked.title;

  outside = normalizeEventKitEvent({ ...outside, readOnly: true });
  await plugin.performCalendarRefresh(false);
  assert.equal(plugin.calendarEvents[0].pendingDirection, "external");
  assert.equal(plugin.calendarEvents[0].readOnly, true);

  outside = normalizeEventKitEvent({
    ...outside, readOnly: false, externalModifiedAt: "2026-10-05T00:12:00.000Z",
  });
  const preview = await plugin.performCalendarRefresh(false);
  assert.deepEqual(preview, { conflicts: 0, unavailable: 0, errors: 0, pending: 1 });
  assert.equal(plugin.calendarEvents[0].pendingDirection, "external");
  assert.equal(writeCount, 0, "background refresh must wait for explicit Sync before persisting metadata");

  const summary = await plugin.performCalendarRefresh(true);
  assert.deepEqual(summary, { conflicts: 0, unavailable: 0, errors: 0, pending: 0 });
  assert.equal(writeCount, 1);
  assert.equal(written?.externalModifiedAt, outside.externalModifiedAt);
});

for (const fixture of [
  { name: "EventKit identifier churn", nextCalendarId: "cal_old" },
  { name: "a cross-Calendar move", nextCalendarId: "cal_new" },
]) {
  test(`calendar sync safely rebinds ${fixture.name} by a unique stable identifier`, async () => {
    const linked: CalendarEventRecord = {
      id: "evt_rebind", title: "Stable fixture", start: "2026-10-08T10:00:00.000Z",
      end: "2026-10-08T11:00:00.000Z", allDay: false, calendar: "Old",
      source: "linked", notePath: "Calendar/Events/stable.md", appleCalendarId: "cal_old",
      appleItemId: "old_item", appleExternalId: "stable_external",
      occurrenceDate: "2026-10-08T10:00:00.000Z",
    };
    linked.syncHash = eventSyncHash(linked);
    const outside: CalendarEventRecord = {
      ...linked,
      id: "apple:new_item", source: "external", notePath: undefined, syncHash: undefined,
      calendar: fixture.nextCalendarId === "cal_old" ? "Old" : "New",
      appleCalendarId: fixture.nextCalendarId, appleItemId: "new_item",
      externalModifiedAt: "2026-10-05T00:12:00.000Z",
    };
    let written: CalendarEventRecord | undefined;
    const plugin = loadMethods("src/main.ts", ["performCalendarRefresh"], {
      Platform: { isMacOS: true },
      calendarFetchWindow,
      calendarIdentityKeys,
      stableExternalCandidates,
      classifyLinkedChange,
      mergeExternalIntoLinked,
      summarizeCalendarSync,
      CalendarSnapshotChangedError,
    });
    Object.assign(plugin, {
      app: {
        vault: { getMarkdownFiles: () => [{ path: linked.notePath, stat: { mtime: 100 } }] },
        metadataCache: { getFileCache: () => ({ frontmatter: { type: "event" } }) },
      },
      readCalendarNoteSnapshot: async () => ({ event: linked, markdown: "exact" }),
      revalidateCalendarWrite: async (event: CalendarEventRecord, external: CalendarEventRecord) => ({
        event, external, expectedMarkdown: "exact", blocked: false,
      }),
      writeCalendarNote: async (next: CalendarEventRecord) => { written = next; return next; },
      settings: { selectedCalendarIds: ["cal_old", "cal_new"] },
      hasEventKitHelper: () => true,
      eventKitBridge: { events: async () => [outside], lookup: async () => null },
      calendarWriteOverrides: new Map(),
      calendarEvents: [],
      clearIssue() {},
      recordIssue() {},
      refreshOpenViews() {},
    });

    const summary = await plugin.performCalendarRefresh(true);
    assert.deepEqual(summary, { conflicts: 0, unavailable: 0, errors: 0, pending: 0 });
    assert.equal(written?.appleItemId, "new_item");
    assert.equal(written?.appleCalendarId, fixture.nextCalendarId);
    assert.equal(written?.appleExternalId, "stable_external");
  });
}

test("calendar sync stops when identifier churn has multiple stable candidates", async () => {
  const linked: CalendarEventRecord = {
    id: "evt_ambiguous", title: "Ambiguous fixture", start: "2026-10-08T10:00:00.000Z",
    end: "2026-10-08T11:00:00.000Z", allDay: false, calendar: "Old",
    source: "linked", notePath: "Calendar/Events/ambiguous.md", appleCalendarId: "cal_old",
    appleItemId: "old_item", appleExternalId: "stable_external",
    occurrenceDate: "2026-10-08T10:00:00.000Z",
  };
  const candidates = ["cal_new_1", "cal_new_2"].map((calendarId, index): CalendarEventRecord => ({
    ...linked,
    id: `apple:new_${index}`, source: "external", notePath: undefined,
    appleCalendarId: calendarId, appleItemId: `new_${index}`,
  }));
  let issue = "";
  const plugin = loadMethods("src/main.ts", ["performCalendarRefresh"], {
    Platform: { isMacOS: true }, calendarFetchWindow, calendarIdentityKeys,
    stableExternalCandidates, classifyLinkedChange, mergeExternalIntoLinked, summarizeCalendarSync,
  });
  Object.assign(plugin, {
    app: {
      vault: { getMarkdownFiles: () => [{ path: linked.notePath, stat: { mtime: 100 } }] },
      metadataCache: { getFileCache: () => ({ frontmatter: { type: "event" } }) },
    },
    readCalendarNoteSnapshot: async () => ({ event: linked, markdown: "exact" }),
    settings: { selectedCalendarIds: ["cal_old", "cal_new_1", "cal_new_2"] },
    hasEventKitHelper: () => true,
    eventKitBridge: { events: async () => candidates, lookup: async () => null },
    calendarWriteOverrides: new Map(), calendarEvents: [],
    clearIssue() {},
    recordIssue(_context: string, error: Error) { issue = error.message; },
    refreshOpenViews() {},
  });

  const summary = await plugin.performCalendarRefresh(true);
  assert.deepEqual(summary, { conflicts: 0, unavailable: 0, errors: 1, pending: 0 });
  assert.equal(plugin.calendarEvents[0].syncState, "error");
  assert.notEqual(plugin.calendarEvents[0].unavailableReason, "confirmed-missing");
  assert.match(issue, /multiple|2 events/i);
});

test("a deleted linked Calendar item becomes unavailable without an ordinary write", async () => {
  const frontmatter = {
    type: "event", "event-id": "evt_unavailable", title: "CAL-03 unavailable",
    start: "2026-10-08T10:00:00.000Z", end: "2026-10-08T11:00:00.000Z", "all-day": false,
    calendar: "Activity", "event-source": "linked", "apple-calendar-id": "cal_1",
    "apple-item-id": "missing_item", "apple-external-id": "missing_external", "sync-hash": "v1:baseline",
  };
  const plugin = loadMethods("src/main.ts", [
    "readCalendarNoteSnapshot", "calendarNoteErrorRecord", "performCalendarRefresh",
  ], {
    Platform: { isMacOS: true },
    getFrontMatterInfo: () => ({ exists: true, frontmatter: "event" }),
    parseYaml: () => frontmatter,
    recordFromFrontmatter,
    calendarFetchWindow,
    calendarIdentityKeys,
    stableExternalCandidates,
    classifyLinkedAvailability,
    classifyLinkedChange,
    mergeExternalIntoLinked,
    summarizeCalendarSync,
  });
  let writes = 0;
  Object.assign(plugin, {
    app: {
      vault: {
        getMarkdownFiles: () => [{ path: "Calendar/Events/CAL-03.md", stat: { mtime: 123 } }],
        read: async () => "---\ntype: event\n---\n",
      },
      metadataCache: { getFileCache: () => ({ frontmatter }) },
    },
    settings: { selectedCalendarIds: ["cal_1"] },
    eventKitBridge: { events: async () => [], lookup: async () => null },
    hasEventKitHelper: () => true,
    calendarWriteOverrides: new Map(),
    calendarEvents: [],
    writeCalendarNote: async () => { writes += 1; },
    pushLinkedEventToCalendar: async () => { writes += 1; },
    clearIssue() {},
    recordIssue() {},
    refreshOpenViews() {},
  });

  const summary = await plugin.performCalendarRefresh(true);
  assert.deepEqual(summary, {
    conflicts: 0,
    unavailable: 1,
    errors: 0,
    pending: 0,
    recoveryTitles: ["CAL-03 unavailable"],
  });
  assert.equal(plugin.calendarEvents[0].syncState, "unavailable");
  assert.equal(plugin.calendarEvents[0].unavailableReason, "unknown");
  assert.equal(writes, 0, "a window/list miss cannot authorize Recreate for a stable event");

  delete (frontmatter as Record<string, unknown>)["apple-external-id"];
  const noStableIdentity = await plugin.performCalendarRefresh(true);
  assert.deepEqual(noStableIdentity, {
    conflicts: 0,
    unavailable: 1,
    errors: 0,
    pending: 0,
    recoveryTitles: ["CAL-03 unavailable"],
  });
  assert.equal(plugin.calendarEvents[0].unavailableReason, "unknown");
  assert.equal(writes, 0, "an old EventKit identifier miss is not proof of deletion even without an external identifier");
});

test("one missing linked event does not block a later healthy event reconciliation write", async () => {
  const healthy: CalendarEventRecord = {
    id: "evt_healthy",
    title: "Healthy event",
    start: "2026-10-09T10:00:00.000Z",
    end: "2026-10-09T11:00:00.000Z",
    allDay: false,
    calendar: "Activity",
    source: "linked",
    notePath: "Calendar/Events/Healthy.md",
    appleCalendarId: "cal_1",
    appleItemId: "healthy_item",
    appleExternalId: "healthy_external",
  };
  healthy.syncHash = eventSyncHash(healthy);
  const healthyExternal: CalendarEventRecord = {
    ...healthy,
    id: "apple:healthy",
    title: "Healthy event updated in Calendar",
    source: "external",
    notePath: undefined,
    syncHash: undefined,
    externalModifiedAt: "2026-10-05T01:00:00.000Z",
  };
  const missing: CalendarEventRecord = {
    id: "evt_missing",
    title: "Missing event",
    start: "2026-10-08T10:00:00.000Z",
    end: "2026-10-08T11:00:00.000Z",
    allDay: false,
    calendar: "Activity",
    source: "linked",
    notePath: "Calendar/Events/Missing.md",
    appleCalendarId: "cal_1",
    appleItemId: "missing_item",
    appleExternalId: "missing_external",
    syncHash: "v1:missing",
  };
  const files = [missing, healthy].map((event, index) => ({ path: event.notePath!, stat: { mtime: index + 1 } }));
  const byPath = new Map([[missing.notePath, missing], [healthy.notePath, healthy]]);
  let written: CalendarEventRecord | undefined;
  let writeCount = 0;
  const plugin = loadMethods("src/main.ts", ["performCalendarRefresh"], {
    Platform: { isMacOS: true },
    calendarFetchWindow,
    calendarIdentityKeys,
    stableExternalCandidates,
    classifyLinkedChange,
    mergeExternalIntoLinked,
    summarizeCalendarSync,
    CalendarSnapshotChangedError,
  });
  Object.assign(plugin, {
    app: {
      vault: { getMarkdownFiles: () => files },
      metadataCache: { getFileCache: () => ({ frontmatter: { type: "event" } }) },
    },
    readCalendarNoteSnapshot: async (file: { path: string }) => ({
      event: byPath.get(file.path),
      markdown: file.path,
    }),
    revalidateCalendarWrite: async (event: CalendarEventRecord, external: CalendarEventRecord) => ({
      event, external, expectedMarkdown: event.notePath, blocked: false,
    }),
    writeCalendarNote: async (event: CalendarEventRecord) => {
      writeCount += 1;
      written = event;
      return event;
    },
    settings: { selectedCalendarIds: ["cal_1"] },
    hasEventKitHelper: () => true,
    eventKitBridge: {
      events: async () => [healthyExternal],
      lookup: async () => null,
    },
    calendarWriteOverrides: new Map(),
    calendarEvents: [],
    clearIssue() {},
    recordIssue() {},
    refreshOpenViews() {},
  });

  const summary = await plugin.performCalendarRefresh(true);
  assert.deepEqual(summary, {
    conflicts: 0,
    unavailable: 1,
    errors: 0,
    pending: 0,
    recoveryTitles: ["Missing event"],
  });
  assert.equal(plugin.calendarEvents.find((event: CalendarEventRecord) => event.id === missing.id)?.syncState, "unavailable");
  assert.equal(plugin.calendarEvents.find((event: CalendarEventRecord) => event.id === healthy.id)?.syncState, "clean");
  assert.equal(writeCount, 1, "the missing event must not prevent the later Calendar change from being persisted");
  assert.equal(written?.id, healthy.id);
  assert.equal(written?.title, healthyExternal.title);
});

test("an unavailable event cannot recreate without explicit confirmation and Detach remains safe", async () => {
  const event: CalendarEventRecord = {
    id: "evt_recovery", title: "CAL-03 recovery",
    start: "2026-10-08T10:00:00.000Z", end: "2026-10-08T11:00:00.000Z", allDay: false,
    calendar: "Activity", source: "linked", notePath: "Calendar/Events/CAL-03.md",
    appleCalendarId: "old_calendar", appleItemId: "missing_item",
    syncHash: "v1:old", syncState: "unavailable",
    unavailableReason: "unknown" as const,
    vaultModifiedAt: "2026-10-05T00:00:00.000Z",
  };
  const plugin = loadMethods("src/main.ts", ["recreateCalendarEvent", "detachCalendarEvent"], {
    detachLinkedEvent,
  });
  let detached: CalendarEventRecord | undefined;
  let refreshes = 0;
  const snapshot = { event, markdown: "exact markdown" };
  Object.assign(plugin, {
    settings: { defaultExternalCalendarId: "cal_new", selectedCalendarIds: ["cal_new"] },
    calendarNoteSnapshotForAction: async () => snapshot,
    isSelectedWritableCalendar: () => true,
    writeCalendarNote: async (next: CalendarEventRecord) => { detached = next; return next; },
    refreshCalendarEvents: async () => { refreshes += 1; },
    eventKitBridge: {
      lookup: async () => null,
      remove: async () => assert.fail("Detach without delete must not remove Calendar data"),
    },
  });

  await assert.rejects(plugin.recreateCalendarEvent(event), /explicit confirmation/);

  await plugin.detachCalendarEvent(event, CALENDAR_DETACH_CONFIRMATION);
  assert.equal(detached?.source, "vault");
  assert.equal(detached?.appleCalendarId, undefined);
  assert.equal(detached?.appleItemId, undefined);
  assert.equal(detached?.syncHash, undefined);
  assert.equal(refreshes, 1);
});

test("pending note staging is verified byte-for-byte before EventKit receives an update", async () => {
  const original = "---\ntype: event\n---\n\n# Before\n";
  const event: CalendarEventRecord = {
    id: "evt_stage", title: "After", start: "2026-10-08T10:00:00.000Z",
    end: "2026-10-08T11:00:00.000Z", allDay: false, calendar: "Activity",
    source: "linked", notePath: "Calendar/Events/stage.md", appleCalendarId: "cal_1",
    appleItemId: "item_1", appleExternalId: "external_1", syncHash: "v1:baseline",
    externalModifiedAt: "2026-10-05T00:00:00.000Z",
  };
  const plugin = loadMethods("src/main.ts", ["pushLinkedEventToCalendar"], {
    normalizeEventKitEvent,
    serializeEventNote,
    updateEventNote,
    CalendarSnapshotChangedError,
    calendarEventVersion,
    classifyLinkedChange,
    mergeExternalIntoLinked,
  });
  let staged: CalendarEventRecord | undefined;
  let upserts = 0;
  Object.assign(plugin, {
    writeCalendarNote: async (next: CalendarEventRecord) => {
      staged = next;
      return next;
    },
    readCalendarNoteSnapshotByPath: async () => ({
      event: staged,
      markdown: `${updateEventNote(original, staged!)}\nmanual edit`,
    }),
    eventKitBridge: { upsert: async () => { upserts += 1; return event; } },
  });

  await assert.rejects(
    plugin.pushLinkedEventToCalendar(event, original),
    (error: unknown) => error instanceof CalendarSnapshotChangedError,
  );
  assert.equal(upserts, 0, "an edited pending note must stop before EventKit");
});

for (const source of ["linked", "external"] as const) {
  test(`an unconfirmed ${source} Save shows one recovery notice and retains one request marker`, async () => {
    const draft: CalendarEventRecord = {
      id: "evt_missing_receipt", title: "OMD QA unknown result", source, calendar: "QA A",
      appleCalendarId: "cal_qa", allDay: false, start: "2027-01-06T14:00:00Z", end: "2027-01-06T15:00:00Z",
    };
    const notices: string[] = [];
    const plugin = loadMethods("src/main.ts", [
      "saveCalendarEvent", "pushLinkedEventToCalendar", "preserveAmbiguousCalendarMutation",
    ], {
      linkedEventSaveBlockReason, normalizeEventKitEvent, serializeEventNote,
      Notice: class { constructor(text: string) { notices.push(text); } },
    });
    let writes = 0;
    const path = "Calendar/Events/unknown.md";
    const notes = new Map<string, CalendarEventRecord>();
    Object.assign(plugin, {
      settings: { defaultExternalCalendarId: "cal_qa" },
      ambiguousCalendarCreateIds: new Set(),
      eventKitBridge: { upsert() {
        writes++;
        throw new EventKitMutationError("Calendar returned an incomplete response", "unknown");
      } },
      isSelectedWritableCalendar: () => true,
      writeCalendarNote(next: CalendarEventRecord) {
        const saved = { ...next, notePath: path };
        notes.set(path, saved);
        return saved;
      },
      readCalendarNoteSnapshotByPath() {
        const staged = notes.get(path)!;
        return { event: staged, markdown: serializeEventNote(staged) };
      },
      recordIssue() {},
      refreshCalendarEvents() {
        assert.equal(notices.length, 1, "show the recovery notice before waiting for Calendar refresh");
      },
    });

    await plugin.saveCalendarEvent(draft);
    assert.equal(notices.length, 1);
    assert.match(notices[0], /could not confirm.*check Apple Calendar.*sync before saving again/i);
    assert.equal(notes.size, 1);
    assert.equal(notes.get(path)?.syncState, "unavailable");
    assert.equal(notes.get(path)?.unavailableReason, "write-result-unknown");
    assert.equal(notes.get(path)?.clientRequestId, draft.id);
    await assert.rejects(plugin.saveCalendarEvent(draft), /Ordinary Save is blocked/);
    assert.equal(writes, 1);
    assert.equal(notices.length, 1);
  });
}

for (const recoveryRecord of ["unconfirmed write marker", "pending stage", "legacy recovery note"] as const) {
  test(`a restarted Calendar recovers from the ${recoveryRecord} without creating a second event`, async () => {
    class TestFile {
      readonly path: string;
      stat = { mtime: 100 };
      constructor(path: string) { this.path = path; }
    }
    const draft: CalendarEventRecord = {
      id: "evt_lost_calendar_response", title: "Lost Calendar response", source: "linked", calendar: "QA A",
      appleCalendarId: "cal_qa", allDay: false,
      start: "2027-01-06T14:00:00.000Z", end: "2027-01-06T15:00:00.000Z",
    };
    const file = new TestFile(eventNotePath(draft));
    const calendar = { id: "cal_qa", title: "QA A", writable: true };
    let markdown = "";
    let createdNotes = 0;
    let savedOutside: CalendarEventRecord | undefined;
    let visibleOutside: CalendarEventRecord | undefined;
    let hideAfterNextRead = false;
    let upserts = 0;
    let blockMarker = recoveryRecord === "pending stage";
    const app = {
      metadataCache: { getFileCache: () => null },
      vault: {
        getMarkdownFiles: () => createdNotes ? [file] : [],
        getFileByPath: (path: string) => createdNotes && path === file.path ? file : null,
        read: async () => markdown,
        create: async (path: string, content: string) => {
          assert.equal(path, file.path);
          createdNotes += 1;
          markdown = content;
          return file;
        },
        process: async (_file: TestFile, update: (content: string) => string) => {
          if (blockMarker) throw new CalendarSnapshotChangedError();
          markdown = update(markdown);
          file.stat.mtime += 1;
        },
      },
    };
    const startRuntime = () => {
      const plugin = loadMethods("src/main.ts", [
        "saveCalendarEvent", "pushLinkedEventToCalendar", "preserveAmbiguousCalendarMutation", "writeCalendarNote",
        "readCalendarNoteSnapshot", "readCalendarNoteSnapshotByPath", "calendarNoteSnapshotForAction",
        "performCalendarRefresh", "readFreshExternalEvent", "revalidateCalendarWrite", "recreateCalendarEvent",
        "resolveCalendarConflict",
      ], {
        Platform: { isMacOS: true },
        Notice: class {}, TFile: TestFile,
        CalendarSnapshotChangedError, calendarEventVersion, calendarFetchWindow, calendarIdentityKeys,
        classifyLinkedChange, linkedEventSaveBlockReason, mergeExternalIntoLinked, summarizeCalendarSync,
        normalizeEventKitEvent, eventNotePath, recordFromFrontmatter, serializeEventNote, updateEventNote,
        // Obsidian supplies the YAML parser on desktop. The note writer emits flat scalar fields here.
        getFrontMatterInfo: (content: string) => ({ exists: true, frontmatter: content.split("\n---", 1)[0]!.slice(4) }),
        parseYaml: (frontmatter: string) => Object.fromEntries(frontmatter.split("\n").map((line) => {
          const separator = line.indexOf(": ");
          const value = line.slice(separator + 2);
          return [line.slice(0, separator), /^"|^(?:true|false)$/.test(value) ? JSON.parse(value) : value];
        })),
      });
      Object.assign(plugin, {
        app,
        settings: { defaultExternalCalendarId: calendar.id, selectedCalendarIds: [calendar.id] },
        externalCalendars: [calendar],
        ambiguousCalendarCreateIds: new Set(), calendarCreatedNotePaths: new Map(), calendarWriteOverrides: new Map(),
        ensureFolder() {}, uniquePath: (path: string) => path,
        hasEventKitHelper: () => true, isSelectedWritableCalendar: (id: string) => id === calendar.id,
        recordIssue() {}, clearIssue() {}, refreshOpenViews() {},
        refreshCalendarEvents: () => plugin.performCalendarRefresh(false),
        eventKitBridge: {
          calendars: async () => [calendar],
          events: async () => {
            const outside = visibleOutside;
            if (hideAfterNextRead) {
              visibleOutside = undefined;
              hideAfterNextRead = false;
            }
            return outside ? [outside] : [];
          },
          lookup: async (id: string) => visibleOutside?.appleItemId === id ? visibleOutside : undefined,
          upsert: async (event: CalendarEventRecord) => {
            upserts += 1;
            assert.equal(upserts, 1, "the original request is the only allowed Calendar write");
            savedOutside = {
              ...event, id: "apple:lost_reply", source: "external", notePath: undefined,
              appleItemId: "lost_reply", appleExternalId: "stable_lost_reply",
              externalModifiedAt: "2027-01-06T00:00:00.000Z",
            };
            throw new EventKitMutationError("Calendar committed but the response was lost", "unknown");
          },
        },
      });
      return plugin;
    };

    await startRuntime().saveCalendarEvent(draft);
    assert.equal(createdNotes, 1);
    assert.equal(savedOutside?.clientRequestId, draft.id);
    assert.match(markdown, blockMarker ? /pending-direction: vault/ : /calendar-unavailable-reason: "?write-result-unknown/);
    if (recoveryRecord === "legacy recovery note") {
      markdown = markdown.replace(/^calendar-unavailable-reason: .*\n/m, "");
    }
    blockMarker = false;
    markdown += "\nKeep this note body after recovery.\n";
    file.stat.mtime += 1;
    const restarted = startRuntime();
    const pendingMarkdown = markdown;
    await restarted.performCalendarRefresh(false);
    assert.equal(restarted.calendarEvents[0]?.unavailableReason, "write-result-unknown");
    const missing = await restarted.performCalendarRefresh(true);
    assert.equal(missing.unavailable, 1);
    assert.equal(markdown, pendingMarkdown, "a list miss must preserve the on-disk recovery record");
    restarted.settings.selectedCalendarIds = [];
    await restarted.performCalendarRefresh(true);
    restarted.settings.selectedCalendarIds = [calendar.id];
    await restarted.performCalendarRefresh(false);
    assert.equal(restarted.calendarEvents[0]?.unavailableReason, "write-result-unknown");
    assert.equal(markdown, pendingMarkdown, "toggling Calendar selection must preserve recovery");

    const unresolved = restarted.calendarEvents[0];
    const stale = { ...unresolved, unavailableReason: undefined, syncState: "clean" };
    await assert.rejects(restarted.saveCalendarEvent(stale), /Retry(?: full)? Sync/i);
    const staleRecreate = { ...unresolved, unavailableReason: "unknown" };
    restarted.calendarEvents = [staleRecreate];
    await assert.rejects(
      restarted.recreateCalendarEvent(staleRecreate, CALENDAR_RECREATE_CONFIRMATION, calendar.id, [calendar.id]),
      /Retry(?: full)? Sync/i,
    );
    assert.equal(markdown, pendingMarkdown, "neither stale action may stage another write");

    assert.ok(savedOutside);
    visibleOutside = { ...savedOutside, clientRequestId: "other_request" };
    assert.equal((await restarted.performCalendarRefresh(true)).unavailable, 1);
    assert.equal(markdown, pendingMarkdown, "equivalent visible details do not establish event identity");
    visibleOutside = savedOutside;
    hideAfterNextRead = true;
    assert.equal((await restarted.performCalendarRefresh(true)).unavailable, 1);
    assert.equal(restarted.calendarEvents[0]?.unavailableReason, "write-result-unknown");
    assert.equal(markdown, pendingMarkdown, "a miss on revalidation must leave recovery pending");

    const differentOutside = { ...savedOutside, title: "A different Calendar title" };
    visibleOutside = differentOutside;
    assert.equal((await restarted.performCalendarRefresh(false)).unavailable, 1);
    assert.equal((await restarted.performCalendarRefresh(true)).conflicts, 1);
    const comparison = restarted.calendarEvents[0];
    assert.equal(comparison.unavailableReason, "write-result-unknown");
    assert.equal(comparison.conflictExternal?.title, differentOutside.title);
    await assert.rejects(restarted.resolveCalendarConflict(comparison, "vault"), CalendarPartialActionError);
    assert.equal(markdown, pendingMarkdown, "the comparison and rejected Vault choice must preserve recovery");
    assert.equal(upserts, 1, "Sync and the rejected Vault choice cannot overwrite Calendar");

    let expectedOutside = savedOutside;
    if (recoveryRecord === "unconfirmed write marker") {
      visibleOutside = { ...differentOutside, title: "Calendar changed after review" };
      await assert.rejects(restarted.resolveCalendarConflict(comparison, "external"), /conflict changed|review.*changed/i);
      assert.equal(markdown, pendingMarkdown, "a stale Calendar choice cannot change the recovery note");
      assert.equal((await restarted.performCalendarRefresh(true)).conflicts, 1);
      await restarted.resolveCalendarConflict(restarted.calendarEvents[0], "external");
      expectedOutside = visibleOutside;
    }
    visibleOutside = expectedOutside;
    assert.deepEqual(await restarted.performCalendarRefresh(true), { conflicts: 0, unavailable: 0, errors: 0, pending: 0 });
    const { event: clean } = await startRuntime().readCalendarNoteSnapshotByPath(file.path);
    assert.equal(clean?.syncState, "clean");
    assert.equal(clean?.title, expectedOutside.title);
    assert.equal(clean?.appleItemId, "lost_reply");
    assert.equal(clean?.clientRequestId, draft.id);
    assert.equal(clean?.syncHash, eventSyncHash(expectedOutside));
    assert.equal(clean?.unavailableReason, undefined);
    assert.equal(clean?.pendingDirection, undefined);
    assert.match(markdown, /Keep this note body after recovery/);
    assert.equal(upserts, 1);
    assert.equal(createdNotes, 1);
  });
}

test("a failed linked create removes only its temporary note so retry leaves one recoverable note", async () => {
  class TestFile {
    stat = { mtime: 100 };
    path: string;
    constructor(path: string) { this.path = path; }
  }
  const notes = new Map<string, { file: TestFile; event: CalendarEventRecord; markdown: string }>();
  let created = 0;
  let upserts = 0;
  const draft: CalendarEventRecord = {
    id: "evt_create_retry", title: "Retry fixture", start: "2026-10-08T10:00:00.000Z",
    end: "2026-10-08T11:00:00.000Z", allDay: false, calendar: "Activity",
    source: "linked", appleCalendarId: "cal_1", syncState: "clean",
  };
  const plugin = loadMethods("src/main.ts", [
    "saveCalendarEvent", "pushLinkedEventToCalendar", "discardCreatedPendingCalendarNote",
  ], {
    linkedEventSaveBlockReason,
    normalizeEventKitEvent,
    serializeEventNote,
    updateEventNote,
    CalendarSnapshotChangedError,
    calendarEventVersion,
    classifyLinkedChange,
    mergeExternalIntoLinked,
    detachLinkedEvent,
    TFile: TestFile,
  });
  Object.assign(plugin, {
    settings: { defaultExternalCalendarId: "cal_1" },
    isSelectedWritableCalendar: () => true,
    writeCalendarNote: async (next: CalendarEventRecord, expectedMarkdown?: string) => {
      const path = next.notePath ?? `Calendar/Events/retry-${++created}.md`;
      const previous = notes.get(path);
      if (expectedMarkdown !== undefined && previous?.markdown !== expectedMarkdown) {
        throw new CalendarSnapshotChangedError();
      }
      const event = { ...next, notePath: path, vaultModifiedAt: "2026-10-05T00:00:00.000Z" };
      const markdown = previous ? updateEventNote(previous.markdown, event) : serializeEventNote(event);
      notes.set(path, { file: previous?.file ?? new TestFile(path), event, markdown });
      return event;
    },
    readCalendarNoteSnapshotByPath: async (path: string) => {
      const note = notes.get(path);
      return note ? { event: note.event, markdown: note.markdown } : { event: null, markdown: "", error: "missing" };
    },
    app: {
      vault: {
        getFileByPath: (path: string) => notes.get(path)?.file ?? null,
        read: async (file: TestFile) => notes.get(file.path)?.markdown ?? "",
      },
      fileManager: {
        trashFile: async (file: TestFile) => { notes.delete(file.path); },
      },
    },
    calendarWriteOverrides: new Map(),
    calendarNoteCreateInFlight: new Set(),
    calendarCreatedNotePaths: new Map(),
    eventKitBridge: {
      upsert: async (event: CalendarEventRecord) => {
        upserts += 1;
        if (upserts === 1) throw new EventKitMutationError("helper rejected create", "not-committed");
        return {
          ...event,
          id: "apple:item_created",
          source: "external" as const,
          notePath: undefined,
          appleItemId: "item_created",
          appleExternalId: "external_created",
          externalModifiedAt: "2026-10-05T00:01:00.000Z",
        };
      },
    },
    refreshCalendarEvents: async () => {},
  });

  await assert.rejects(plugin.saveCalendarEvent(draft), /temporary note was removed safely.*retry Save/i);
  assert.equal(notes.size, 0, "the failed helper call must not strand an unreachable pending note");
  assert.equal(draft.title, "Retry fixture", "the modal draft remains available for retry");

  await plugin.saveCalendarEvent(draft);
  assert.equal(notes.size, 1, "retry must leave exactly one note");
  const saved = [...notes.values()][0].event;
  assert.equal(saved.syncState, "clean");
  assert.equal(saved.appleItemId, "item_created");
});

for (const scenario of [
  "unchanged", "selected occurrence with failed lookup", "missing", "ambiguous",
  "ambiguous stable identity", "deselected", "changed", "note edited during lookup",
] as const) {
  test(`Calendar-only linking revalidates the staged note: ${scenario}`, async () => {
    const fromSelectedWindow = scenario === "selected occurrence with failed lookup";
    const { external } = conflictFixture();
    const draft: CalendarEventRecord = {
      ...external, title: "Imported all-day event", allDay: true,
      start: "2027-03-14", end: "2027-03-15", source: "linked",
      ...(fromSelectedWindow ? { occurrenceDate: "2027-03-14T08:00:00.000Z" } : {}),
    };
    const path = "Calendar/Events/imported.md";
    const file = { path, stat: { mtime: 100 } };
    let markdown = "";
    let persisted: CalendarEventRecord | undefined;
    let directLookups = 0;
    const issues: Error[] = [];
    const notices: string[] = [];
    let appleWrites = 0;
    const plugin = loadMethods("src/main.ts", [
      "saveCalendarEvent", "calendarNoteSnapshotForAction", "pushLinkedEventToCalendar",
      "readFreshExternalEvent", "writeCalendarNote", "performCalendarRefresh", "detachCalendarEvent",
    ], {
      normalizeEventKitEvent, serializeEventNote, updateEventNote, CalendarSnapshotChangedError,
      calendarFetchWindow, classifyLinkedChange, mergeExternalIntoLinked, linkedEventSaveBlockReason,
      calendarIdentityKeys, calendarEventVersion, summarizeCalendarSync, eventNotePath: () => path,
      Platform: { isMacOS: true }, Notice: class { constructor(message: string) { notices.push(message); } },
    });
    let outside = {
      ...draft, source: "external" as const,
      ...(fromSelectedWindow ? { externalModifiedAt: "2026-10-05T00:01:00.000Z" } : {}),
      ...(scenario === "changed" ? { title: "New Apple title" } : {}),
      ...(scenario === "deselected" ? { appleCalendarId: "other-calendar" } : {}),
    };
    const readNote = () => ({
      event: plugin.calendarWriteOverrides.get(path)?.event ?? persisted,
      markdown,
    });
    Object.assign(plugin, {
      calendarWriteOverrides: new Map(),
      refreshCalendarEvents: async () => {
        if (!fromSelectedWindow) return;
        persisted = readNote().event;
        await plugin.performCalendarRefresh(false);
      },
      calendarEvents: [],
      hasEventKitHelper: () => true,
      clearIssue() {},
      refreshOpenViews() {},
      ensureFolder: async () => {},
      uniquePath: async () => path,
      settings: { selectedCalendarIds: [draft.appleCalendarId] },
      isSelectedWritableCalendar: (id: string) => id === draft.appleCalendarId,
      app: {
        metadataCache: { getFileCache: () => null },
        vault: {
          getMarkdownFiles: () => markdown ? [file] : [],
          create: async (name: string, initial: string) => {
            assert.equal(name, path);
            assert.equal(markdown, "", "linking must create only one note");
            markdown = initial;
            return file;
          },
          getFileByPath: (name: string) => name === path && markdown ? file : null,
          process: async (_file: unknown, update: (current: string) => string) => { markdown = update(markdown); },
        },
      },
      readCalendarNoteSnapshot: readNote,
      readCalendarNoteSnapshotByPath: readNote,
      recordIssue: (_area: string, issue: Error) => { issues.push(issue); },
      eventKitBridge: {
        lookup: async () => {
          directLookups++;
          if (fromSelectedWindow) throw new Error("Direct occurrence lookup failed");
          if (scenario === "note edited during lookup") markdown += "\nManual note edit\n";
          return scenario === "missing" || scenario === "note edited during lookup" ? null : outside;
        },
        events: async () => {
          if (fromSelectedWindow) return [outside];
          if (scenario === "ambiguous") return [outside, { ...outside }];
          if (scenario === "ambiguous stable identity") {
            return [outside, { ...outside, id: "apple:competitor", appleItemId: "competing_item" }];
          }
          return [];
        },
        upsert: (next: CalendarEventRecord, _span: string, startHint?: string) => {
          appleWrites++;
          assert.equal(next.appleItemId, outside.appleItemId);
          assert.equal(next.externalModifiedAt, outside.externalModifiedAt);
          assert.equal(startHint, outside.start);
          assert.equal(next.occurrenceDate, outside.occurrenceDate);
          outside = { ...outside, title: next.title, externalModifiedAt: "2026-10-05T00:02:00.000Z" };
          return outside;
        },
      },
    });
    const save = plugin.saveCalendarEvent(draft);
    if (scenario === "note edited during lookup") {
      await assert.rejects(save, (error: unknown) => error instanceof CalendarSnapshotChangedError
        && !error.message.includes("no longer exists"));
      assert.match(markdown, /Manual note edit/);
      return;
    }
    if (["missing", "deselected", "changed"].includes(scenario)) {
      await assert.rejects(save, CalendarPartialActionError);
    } else {
      await save;
    }
    const saved = readNote().event;
    assert.equal(appleWrites, 0, "linking unchanged content or a blocked identity must not write to Apple Calendar");
    const [state, reason] = {
      unchanged: ["clean", undefined],
      "selected occurrence with failed lookup": ["clean", undefined],
      missing: ["unavailable", "unknown"],
      ambiguous: ["error", "setup-or-read-failure"],
      "ambiguous stable identity": ["error", "setup-or-read-failure"],
      deselected: ["unavailable", "calendar-deselected"], changed: ["conflict", undefined],
    }[scenario];
    assert.equal(saved.notePath, path);
    assert.equal(saved.appleItemId, draft.appleItemId);
    assert.equal(saved.syncState, state);
    assert.equal(saved.unavailableReason, reason);
    assert.ok(markdown.includes(`sync-state: ${state}`));
    if (state === "error") {
      assert.equal(notices.length, 1);
      assert.match(notices[0], /could not verify its Apple Calendar link.*run sync before editing/i);
    } else {
      assert.equal(notices.length, 0);
    }
    if (scenario === "unchanged" || fromSelectedWindow) {
      assert.equal(saved.syncHash, eventSyncHash(outside));
      assert.equal(saved.externalModifiedAt, outside.externalModifiedAt);
      assert.equal(saved.pendingDirection, undefined);
      assert.match(markdown, /start: "2027-03-14"\nend: "2027-03-15"\nall-day: true/);
      const reopened = fromSelectedWindow ? plugin.calendarEvents[0] : saved;
      assert.equal(reopened.syncState, "clean");
      await plugin.saveCalendarEvent({ ...reopened, title: "Title edited after linking" });
      assert.equal(appleWrites, 1, "only the subsequent edit updates Apple");
      assert.match(markdown, /title: "Title edited after linking"/);
      assert.equal(readNote().event.syncState, "clean");
      if (fromSelectedWindow) {
        assert.equal(directLookups, 0);
        assert.equal(plugin.calendarEvents.length, 1);
        assert.equal(plugin.calendarEvents[0].syncState, "clean");
        assert.equal(plugin.calendarEvents[0].title, outside.title);
        assert.equal(plugin.calendarEvents[0].start, "2027-03-14");
        assert.equal(plugin.calendarEvents[0].end, "2027-03-15");

        const beforeDelete = markdown;
        await assert.rejects(
          plugin.detachCalendarEvent(plugin.calendarEvents[0], CALENDAR_EVENT_DELETE_CONFIRMATION),
          /Direct occurrence lookup failed/,
        );
        assert.equal(directLookups, 1, "deleting a Calendar copy still requires an unscoped read");
        assert.equal(markdown, beforeDelete, "the failed direct read does not detach the note");
      }
    }
    if (scenario === "ambiguous") assert.match(issues[0]?.message ?? "", /multiple occurrences/);
    if (scenario === "ambiguous stable identity") assert.match(issues[0]?.message ?? "", /same stable identifier/);
    if (scenario === "changed") assert.equal(saved.conflictExternal.title, outside.title);
  });
}

test("linked writes pass the freshly re-read EventKit version into the helper upsert", async () => {
  const original = "---\ntype: event\n---\n\n# Before\n";
  const external: CalendarEventRecord = {
    id: "apple:item_1", title: "Before", start: "2026-10-08T10:00:00.000Z",
    end: "2026-10-08T11:00:00.000Z", allDay: false, calendar: "Activity",
    source: "external", appleCalendarId: "cal_1", appleItemId: "item_1",
    appleExternalId: "external_1", externalModifiedAt: "2026-10-05T00:04:00.000Z",
  };
  const event: CalendarEventRecord = {
    ...external,
    id: "evt_version", title: "Edited note", source: "linked",
    notePath: "Calendar/Events/version.md", syncHash: eventSyncHash(external),
  };
  const plugin = loadMethods("src/main.ts", ["pushLinkedEventToCalendar"], {
    normalizeEventKitEvent,
    serializeEventNote,
    updateEventNote,
    CalendarSnapshotChangedError,
    calendarEventVersion,
    classifyLinkedChange,
    mergeExternalIntoLinked,
  });
  let staged: CalendarEventRecord | undefined;
  let sent: CalendarEventRecord | undefined;
  Object.assign(plugin, {
    writeCalendarNote: async (next: CalendarEventRecord) => {
      staged = next;
      return next;
    },
    readCalendarNoteSnapshotByPath: async () => ({
      event: staged,
      markdown: updateEventNote(original, staged!),
    }),
    readFreshExternalEvent: async () => external,
    isSelectedWritableCalendar: () => true,
    eventKitBridge: {
      upsert: async (next: CalendarEventRecord) => {
        sent = next;
        return { ...external, title: next.title, externalModifiedAt: "2026-10-05T00:05:00.000Z" };
      },
    },
  });

  const result = await plugin.pushLinkedEventToCalendar(event, original, external);
  assert.equal(sent?.externalModifiedAt, external.externalModifiedAt);
  assert.equal(sent?.appleItemId, external.appleItemId);
  assert.equal(result.syncState, "clean");
  assert.equal(result.externalModifiedAt, "2026-10-05T00:05:00.000Z");
});

test("ordinary linked Save keeps the event in its existing Calendar when the default changes", async () => {
  const event: CalendarEventRecord = {
    id: "evt_existing_calendar",
    title: "CAL-03 Unselected Calendar Fixture",
    start: "2026-10-22T10:00:00.000Z",
    end: "2026-10-22T10:30:00.000Z",
    allDay: false,
    calendar: "calendar a",
    source: "linked",
    notePath: "Calendar/Events/cal-03-unselected-calendar-fixture.md",
    appleCalendarId: "cal_a",
    appleItemId: "item_a",
    syncState: "clean",
  };
  const plugin = loadMethods("src/main.ts", ["saveCalendarEvent"], {
    linkedEventSaveBlockReason: () => undefined,
  });
  let savedToCalendar: CalendarEventRecord | undefined;
  Object.assign(plugin, {
    calendarNoteSnapshotForAction: async () => ({ event, markdown: "exact" }),
    settings: {
      defaultExternalCalendarId: "cal_activity",
      selectedCalendarIds: ["cal_activity", "cal_a"],
    },
    isSelectedWritableCalendar: (id: string) => ["cal_activity", "cal_a"].includes(id),
    pushLinkedEventToCalendar: async (next: CalendarEventRecord) => {
      savedToCalendar = next;
      return next;
    },
    refreshCalendarEvents: async () => {},
  });

  await plugin.saveCalendarEvent(event);
  assert.equal(savedToCalendar?.appleCalendarId, "cal_a");
  assert.equal(savedToCalendar?.calendar, "calendar a");
});

test("stale Calendar editor saves and detaches stop before note or EventKit writes", async () => {
  const { note } = conflictFixture();
  const shown = { ...note, syncState: "clean" as const, conflictExternal: undefined };
  const current = { ...shown, vaultModifiedAt: "2026-10-05T00:09:00.000Z" };
  const plugin = loadMethods("src/main.ts", [
    "calendarNoteSnapshotForAction", "saveCalendarEvent", "detachCalendarEvent",
  ], {
    CalendarSnapshotChangedError,
    linkedEventSaveBlockReason: () => undefined,
    detachLinkedEvent,
  });
  let noteWrites = 0;
  let calendarWrites = 0;
  Object.assign(plugin, {
    readCalendarNoteSnapshotByPath: async () => ({ event: current, markdown: "newer" }),
    writeCalendarNote: async () => { noteWrites += 1; },
    pushLinkedEventToCalendar: async () => { calendarWrites += 1; },
    settings: { defaultExternalCalendarId: "cal_1" },
    isSelectedWritableCalendar: () => true,
  });

  await assert.rejects(plugin.saveCalendarEvent(shown), /changed after it was opened/);
  await assert.rejects(plugin.detachCalendarEvent(shown, CALENDAR_DETACH_CONFIRMATION), /changed after it was opened/);
  assert.equal(noteWrites, 0);
  assert.equal(calendarWrites, 0);
});

test("Recreate refuses a stale missing result when exact lookup finds the original item", async () => {
  const { note, external } = conflictFixture();
  const shown = {
    ...note,
    appleExternalId: undefined,
    syncState: "unavailable" as const,
    unavailableReason: "confirmed-missing" as const,
  };
  const plugin = loadMethods("src/main.ts", ["recreateCalendarEvent"]);
  let creates = 0;
  let refreshes = 0;
  Object.assign(plugin, {
    calendarEvents: [shown],
    calendarNoteSnapshotForAction: async () => ({ event: { ...shown, syncState: "clean", unavailableReason: undefined }, markdown: "current" }),
    settings: { defaultExternalCalendarId: "cal_1", selectedCalendarIds: ["cal_1"] },
    isSelectedWritableCalendar: () => true,
    readFreshExternalEvent: async () => external,
    pushLinkedEventToCalendar: async () => { creates += 1; },
    refreshCalendarEvents: async () => { refreshes += 1; },
  });

  await assert.rejects(
    plugin.recreateCalendarEvent(shown, CALENDAR_RECREATE_CONFIRMATION, "cal_1", ["cal_1"]),
    /original Calendar event is available again/,
  );
  assert.equal(creates, 0);
  assert.equal(refreshes, 1);
});

test("Recreate accepts a live unavailable recovery state when the stored note remains clean", async () => {
  const { note } = conflictFixture();
  const shown: CalendarEventRecord = {
    ...note,
    appleCalendarId: "cal_old",
    syncState: "unavailable",
    unavailableReason: "unknown",
    conflictExternal: undefined,
  };
  const plugin = loadMethods("src/main.ts", ["recreateCalendarEvent"]);
  let sent: CalendarEventRecord | undefined;
  Object.assign(plugin, {
    calendarEvents: [shown],
    calendarNoteSnapshotForAction: async () => ({
      event: { ...shown, syncState: "clean", unavailableReason: undefined },
      markdown: "current",
    }),
    settings: { defaultExternalCalendarId: "cal_default", selectedCalendarIds: ["cal_default"] },
    externalCalendars: [{ id: "cal_default", title: "Default test calendar", writable: true }],
    isSelectedWritableCalendar: (id: string) => id === "cal_default",
    readFreshExternalEvent: async () => undefined,
    pushLinkedEventToCalendar: async (event: CalendarEventRecord) => {
      sent = event;
      return { ...event, syncState: "clean" as const };
    },
    refreshCalendarEvents: async () => {},
    ambiguousCalendarCreateIds: new Set(),
    recordIssue() {},
  });

  await plugin.recreateCalendarEvent(shown, CALENDAR_RECREATE_CONFIRMATION, "cal_default", ["cal_default"]);
  assert.equal(sent?.appleCalendarId, "cal_default");
  assert.equal(sent?.calendar, "Default test calendar");
  assert.equal(sent?.appleItemId, undefined);
});

test("Recreate stops before reading the note when the live recovery state changed", async () => {
  const { note } = conflictFixture();
  const shown: CalendarEventRecord = {
    ...note,
    syncState: "unavailable",
    unavailableReason: "unknown",
    conflictExternal: undefined,
  };
  const plugin = loadMethods("src/main.ts", ["recreateCalendarEvent"]);
  let noteReads = 0;
  let creates = 0;
  Object.assign(plugin, {
    calendarEvents: [{ ...shown, syncState: "clean", unavailableReason: undefined }],
    calendarNoteSnapshotForAction: async () => {
      noteReads += 1;
      return { event: shown, markdown: "current" };
    },
    settings: { defaultExternalCalendarId: "cal_1", selectedCalendarIds: ["cal_1"] },
    isSelectedWritableCalendar: () => true,
    pushLinkedEventToCalendar: async () => { creates += 1; },
    refreshCalendarEvents: async () => {},
  });

  await assert.rejects(
    plugin.recreateCalendarEvent(shown, CALENDAR_RECREATE_CONFIRMATION, "cal_1", ["cal_1"]),
    /state changed after Recreate opened/,
  );
  assert.equal(noteReads, 0);
  assert.equal(creates, 0);
});

test("Recreate rejects a default Calendar change after confirmation", async () => {
  const { note } = conflictFixture();
  const shown: CalendarEventRecord = {
    ...note,
    syncState: "unavailable",
    unavailableReason: "unknown",
    conflictExternal: undefined,
  };
  const plugin = loadMethods("src/main.ts", ["recreateCalendarEvent"]);
  let creates = 0;
  Object.assign(plugin, {
    calendarEvents: [shown],
    calendarNoteSnapshotForAction: async () => {
      plugin.settings.defaultExternalCalendarId = "cal_new";
      return { event: { ...shown, syncState: "clean", unavailableReason: undefined }, markdown: "current" };
    },
    settings: { defaultExternalCalendarId: "cal_old", selectedCalendarIds: ["cal_old", "cal_new"] },
    isSelectedWritableCalendar: () => true,
    pushLinkedEventToCalendar: async () => { creates += 1; },
    refreshCalendarEvents: async () => {},
  });

  await assert.rejects(
    plugin.recreateCalendarEvent(shown, CALENDAR_RECREATE_CONFIRMATION, "cal_old", ["cal_old", "cal_new"]),
    /selected or default Calendar changed after Recreate opened/,
  );
  assert.equal(creates, 0);
});

test("Recreate rejects a Calendar selection change made while its confirmation is open", async () => {
  const { note } = conflictFixture();
  const shown: CalendarEventRecord = {
    ...note,
    syncState: "unavailable",
    unavailableReason: "unknown",
    conflictExternal: undefined,
  };
  const plugin = loadMethods("src/main.ts", ["recreateCalendarEvent"]);
  let noteReads = 0;
  let creates = 0;
  Object.assign(plugin, {
    calendarEvents: [shown],
    settings: { defaultExternalCalendarId: "cal_1", selectedCalendarIds: ["cal_1", "cal_3"] },
    isSelectedWritableCalendar: (id: string) => id === "cal_1",
    calendarNoteSnapshotForAction: async () => {
      noteReads += 1;
      return { event: { ...shown, syncState: "clean", unavailableReason: undefined }, markdown: "current" };
    },
    pushLinkedEventToCalendar: async () => { creates += 1; },
    refreshCalendarEvents: async () => {},
  });

  await assert.rejects(
    plugin.recreateCalendarEvent(
      shown,
      CALENDAR_RECREATE_CONFIRMATION,
      "cal_1",
      ["cal_2", "cal_1"],
    ),
    /selected or default Calendar changed after Recreate opened/,
  );
  assert.equal(noteReads, 0, "a stale modal must stop before reading or staging its note");
  assert.equal(creates, 0);
});

test("Recreate performs no write when OMD Home unloads during the final Calendar lookup", async () => {
  const { note } = conflictFixture();
  const shown: CalendarEventRecord = {
    ...note,
    syncState: "unavailable",
    unavailableReason: "unknown",
    conflictExternal: undefined,
  };
  const lookupStarted = deferred<void>();
  const lookup = deferred<CalendarEventRecord | undefined>();
  const plugin = loadMethods("src/main.ts", ["recreateCalendarEvent"]);
  let creates = 0;
  Object.assign(plugin, {
    unloaded: false,
    calendarEvents: [shown],
    calendarNoteSnapshotForAction: async () => ({
      event: { ...shown, syncState: "clean", unavailableReason: undefined },
      markdown: "current",
    }),
    settings: { defaultExternalCalendarId: "cal_1", selectedCalendarIds: ["cal_1"] },
    isSelectedWritableCalendar: () => true,
    readFreshExternalEvent: async () => {
      lookupStarted.resolve();
      return await lookup.promise;
    },
    pushLinkedEventToCalendar: async () => { creates += 1; },
    refreshCalendarEvents: async () => {},
    recordIssue() {},
  });

  const recreating = plugin.recreateCalendarEvent(shown, CALENDAR_RECREATE_CONFIRMATION, "cal_1", ["cal_1"]);
  await lookupStarted.promise;
  plugin.unloaded = true;
  lookup.resolve(undefined);
  await assert.rejects(recreating, /OMD Home was disabled/);
  assert.equal(creates, 0);
});

test("Recreate restores its staged note and skips EventKit when Calendar selection changes before upsert", async () => {
  const { note } = conflictFixture();
  const shown: CalendarEventRecord = {
    ...note,
    appleCalendarId: "cal_old",
    syncState: "unavailable",
    unavailableReason: "unknown",
    conflictExternal: undefined,
  };
  const stored = { ...shown, syncState: "clean" as const, unavailableReason: undefined };
  const original = serializeEventNote(stored);
  const stageStarted = deferred<void>();
  const finishStage = deferred<void>();
  const plugin = loadMethods("src/main.ts", ["recreateCalendarEvent", "pushLinkedEventToCalendar", "writeCalendarNote"], {
    normalizeEventKitEvent,
    serializeEventNote,
    updateEventNote,
    CalendarSnapshotChangedError,
    calendarEventVersion,
    classifyLinkedChange,
    mergeExternalIntoLinked,
  });
  let currentMarkdown = original;
  const file = { path: stored.notePath, stat: { mtime: 100 } };
  let restores = 0;
  let upserts = 0;
  let refreshes = 0;
  Object.assign(plugin, {
    unloaded: false,
    calendarEvents: [shown],
    calendarNoteSnapshotForAction: async () => ({ event: stored, markdown: original }),
    settings: {
      defaultExternalCalendarId: "cal_1",
      selectedCalendarIds: ["cal_2", "cal_1"],
    },
    externalCalendars: [{ id: "cal_1", title: "Work", writable: true }],
    isSelectedWritableCalendar: (id: string) => plugin.settings.selectedCalendarIds.includes(id),
    readFreshExternalEvent: async () => undefined,
    ensureFolder: async () => {},
    app: {
      vault: {
        getFileByPath: () => file,
        process: async (_file: unknown, transform: (markdown: string) => string) => {
          const committed = transform(currentMarkdown);
          stageStarted.resolve();
          await finishStage.promise;
          currentMarkdown = committed;
          file.stat.mtime = 200;
        },
      },
    },
    restoreCalendarNoteMarkdown: async (_path: string, expected: string, restored: string) => {
      assert.equal(currentMarkdown, expected, "rollback must use the exact staged bytes as its CAS boundary");
      currentMarkdown = restored;
      restores += 1;
      return true;
    },
    eventKitBridge: { upsert: async () => { upserts += 1; return stored; } },
    calendarWriteOverrides: new Map(),
    calendarCreatedNotePaths: new Map(),
    ambiguousCalendarCreateIds: new Set(),
    refreshCalendarEvents: async () => { refreshes += 1; },
    recordIssue() {},
  });

  const recreating = plugin.recreateCalendarEvent(shown, CALENDAR_RECREATE_CONFIRMATION, "cal_1", ["cal_2", "cal_1"]);
  await stageStarted.promise;
  plugin.settings.selectedCalendarIds = ["cal_1", "cal_3"];
  finishStage.resolve();

  await assert.rejects(recreating, /no longer current.*No further Calendar or note changes were made/i);
  assert.equal(currentMarkdown, original, "a pre-EventKit invalidation restores the exact confirmed note");
  assert.equal(restores, 1);
  assert.equal(upserts, 0);
  assert.equal(refreshes, 0);
});

test("Recreate preserves a committed pending stage without publishing after unload", async () => {
  const { note } = conflictFixture();
  const event: CalendarEventRecord = {
    ...note,
    appleCalendarId: "cal_1",
    appleItemId: undefined,
    appleExternalId: undefined,
    occurrenceDate: undefined,
    externalModifiedAt: undefined,
    clientRequestId: "evt_stage_unload",
    syncState: "unavailable",
    unavailableReason: undefined,
    conflictExternal: undefined,
  };
  const original = serializeEventNote({ ...event, syncState: "clean" });
  const stageStarted = deferred<void>();
  const finishStage = deferred<void>();
  const plugin = loadMethods("src/main.ts", ["pushLinkedEventToCalendar", "writeCalendarNote"], {
    normalizeEventKitEvent,
    serializeEventNote,
    updateEventNote,
    CalendarSnapshotChangedError,
    calendarEventVersion,
    classifyLinkedChange,
    mergeExternalIntoLinked,
  });
  const file = { path: event.notePath, stat: { mtime: 100 } };
  let currentMarkdown = original;
  let restores = 0;
  let upserts = 0;
  Object.assign(plugin, {
    unloaded: false,
    ensureFolder: async () => {},
    app: {
      vault: {
        getFileByPath: () => file,
        process: async (_file: unknown, transform: (markdown: string) => string) => {
          const committed = transform(currentMarkdown);
          stageStarted.resolve();
          await finishStage.promise;
          currentMarkdown = committed;
          file.stat.mtime = 200;
        },
      },
    },
    restoreCalendarNoteMarkdown: async () => { restores += 1; return true; },
    eventKitBridge: { upsert: async () => { upserts += 1; return event; } },
    calendarWriteOverrides: new Map(),
    calendarCreatedNotePaths: new Map(),
    ambiguousCalendarCreateIds: new Set(),
    recordIssue() {},
  });

  const writing = plugin.pushLinkedEventToCalendar(
    event,
    original,
    undefined,
    () => !plugin.unloaded,
    () => !plugin.unloaded,
  );
  await stageStarted.promise;
  plugin.unloaded = true;
  finishStage.resolve();

  await assert.rejects(writing, /No further Calendar or note changes were made/);
  assert.match(currentMarkdown, /sync-state: pending/);
  assert.equal(restores, 0, "unload must not start a compensating vault write");
  assert.equal(upserts, 0, "unload before EventKit must not start the external mutation");
  assert.equal(plugin.calendarWriteOverrides.size, 0, "an unloaded plugin must not publish a stale write override");
});

test("Recreate cannot stage or create while a full Calendar refresh is recovering the original event", async () => {
  const { note } = conflictFixture();
  const shown: CalendarEventRecord = {
    ...note,
    appleCalendarId: "cal_old",
    syncState: "unavailable",
    unavailableReason: "unknown",
    conflictExternal: undefined,
  };
  const stored = { ...shown, syncState: "clean" as const, unavailableReason: undefined };
  const original = serializeEventNote(stored);
  const stageEntered = deferred<void>();
  const releaseStage = deferred<void>();
  const plugin = loadMethods("src/main.ts", ["recreateCalendarEvent", "pushLinkedEventToCalendar"], {
    normalizeEventKitEvent,
    serializeEventNote,
    updateEventNote,
    CalendarSnapshotChangedError,
    calendarEventVersion,
    classifyLinkedChange,
    mergeExternalIntoLinked,
  });
  let currentMarkdown = original;
  let upserts = 0;
  Object.assign(plugin, {
    unloaded: false,
    calendarRefresh: null,
    calendarEvents: [shown],
    calendarNoteSnapshotForAction: async () => ({ event: stored, markdown: original }),
    settings: { defaultExternalCalendarId: "cal_1", selectedCalendarIds: ["cal_1"] },
    externalCalendars: [{ id: "cal_1", title: "Work", writable: true }],
    isSelectedWritableCalendar: () => true,
    readFreshExternalEvent: async () => undefined,
    writeCalendarNote: async (
      next: CalendarEventRecord,
      _expected: string,
      continuationIsCurrent: () => boolean,
    ) => {
      stageEntered.resolve();
      await releaseStage.promise;
      if (!continuationIsCurrent()) throw new Error("This Calendar action is no longer current");
      currentMarkdown = updateEventNote(currentMarkdown, next);
      return { ...next, vaultModifiedAt: "2026-10-17T00:00:00.000Z" };
    },
    eventKitBridge: { upsert: async () => { upserts += 1; return stored; } },
    calendarCreatedNotePaths: new Map(),
    ambiguousCalendarCreateIds: new Set(),
    refreshCalendarEvents: async () => {},
    recordIssue() {},
  });

  const recreating = plugin.recreateCalendarEvent(
    shown,
    CALENDAR_RECREATE_CONFIRMATION,
    "cal_1",
    ["cal_1"],
  );
  await stageEntered.promise;
  plugin.calendarRefresh = Promise.resolve({ conflicts: 0, unavailable: 0, errors: 0, pending: 0 });
  plugin.calendarEvents = [{ ...stored, appleItemId: "recovered_original" }];
  releaseStage.resolve();

  await assert.rejects(recreating, /no longer current/);
  assert.equal(currentMarkdown, original, "the recovered original must win before any staged bytes are committed");
  assert.equal(upserts, 0, "Recreate must not duplicate an event while full Sync owns recovery");
});

test("a post-upsert note CAS loss preserves the Calendar copy for Sync instead of deleting it", async () => {
  const { note } = conflictFixture();
  const event: CalendarEventRecord = {
    ...note,
    appleCalendarId: "cal_1",
    appleItemId: undefined,
    appleExternalId: undefined,
    externalModifiedAt: undefined,
    clientRequestId: "evt_recreate_cas",
    syncState: "unavailable",
    unavailableReason: undefined,
    conflictExternal: undefined,
  };
  const original = serializeEventNote({ ...event, syncState: "clean" });
  let currentMarkdown = original;
  let staged: CalendarEventRecord | undefined;
  let noteWrites = 0;
  let removes = 0;
  const plugin = loadMethods("src/main.ts", ["pushLinkedEventToCalendar"], {
    normalizeEventKitEvent,
    serializeEventNote,
    updateEventNote,
    CalendarSnapshotChangedError,
    calendarEventVersion,
    classifyLinkedChange,
    mergeExternalIntoLinked,
  });
  Object.assign(plugin, {
    unloaded: false,
    writeCalendarNote: async (next: CalendarEventRecord) => {
      noteWrites += 1;
      if (noteWrites > 1) throw new CalendarSnapshotChangedError();
      staged = { ...next, notePath: event.notePath, vaultModifiedAt: "2026-10-17T00:01:00.000Z" };
      currentMarkdown = updateEventNote(currentMarkdown, next);
      return staged;
    },
    readCalendarNoteSnapshotByPath: async () => ({ event: staged, markdown: currentMarkdown }),
    eventKitBridge: {
      upsert: async () => ({
        ...staged!,
        source: "external",
        notePath: undefined,
        appleItemId: "new_item_after_cas",
        appleExternalId: "new_external_after_cas",
        externalModifiedAt: "2026-10-17T00:02:00.000Z",
      }),
      remove: async () => { removes += 1; },
    },
    calendarCreatedNotePaths: new Map(),
    ambiguousCalendarCreateIds: new Set<string>(),
    recordIssue() {},
  });

  await assert.rejects(
    plugin.pushLinkedEventToCalendar(event, original),
    /note changed before finalization.*run Sync/i,
  );
  assert.equal(removes, 0, "a committed Calendar create must never be rolled back after a lost note CAS");
  assert.equal(staged?.syncState, "pending");
  assert.match(currentMarkdown, /sync-state: pending/);
  assert.equal(plugin.ambiguousCalendarCreateIds.has(event.id), true);
});

test("Recreate leaves its pending reconciliation note untouched when unload happens during upsert", async () => {
  const { note } = conflictFixture();
  const shown: CalendarEventRecord = {
    ...note,
    appleCalendarId: "cal_old",
    syncState: "unavailable",
    unavailableReason: "unknown",
    conflictExternal: undefined,
  };
  const stored = { ...shown, syncState: "clean" as const, unavailableReason: undefined };
  const original = serializeEventNote(stored);
  const upsertStarted = deferred<void>();
  const finishUpsert = deferred<CalendarEventRecord>();
  const plugin = loadMethods("src/main.ts", ["recreateCalendarEvent", "pushLinkedEventToCalendar"], {
    normalizeEventKitEvent,
    serializeEventNote,
    updateEventNote,
    CalendarSnapshotChangedError,
    calendarEventVersion,
    classifyLinkedChange,
    mergeExternalIntoLinked,
  });
  let currentMarkdown = original;
  let staged: CalendarEventRecord | undefined;
  let noteWrites = 0;
  let restores = 0;
  let refreshes = 0;
  Object.assign(plugin, {
    unloaded: false,
    calendarEvents: [shown],
    calendarNoteSnapshotForAction: async () => ({ event: stored, markdown: original }),
    settings: { defaultExternalCalendarId: "cal_1", selectedCalendarIds: ["cal_1", "cal_2"] },
    externalCalendars: [{ id: "cal_1", title: "Work", writable: true }],
    isSelectedWritableCalendar: (id: string) => plugin.settings.selectedCalendarIds.includes(id),
    readFreshExternalEvent: async () => undefined,
    writeCalendarNote: async (next: CalendarEventRecord) => {
      noteWrites += 1;
      staged = { ...next, vaultModifiedAt: "2026-10-17T00:00:00.000Z" };
      currentMarkdown = updateEventNote(currentMarkdown, next);
      return staged;
    },
    readCalendarNoteSnapshotByPath: async () => ({ event: staged, markdown: currentMarkdown }),
    restoreCalendarNoteMarkdown: async () => { restores += 1; return true; },
    eventKitBridge: {
      upsert: async () => {
        upsertStarted.resolve();
        return await finishUpsert.promise;
      },
    },
    calendarCreatedNotePaths: new Map(),
    ambiguousCalendarCreateIds: new Set(),
    refreshCalendarEvents: async () => { refreshes += 1; },
    recordIssue() {},
  });

  const recreating = plugin.recreateCalendarEvent(shown, CALENDAR_RECREATE_CONFIRMATION, "cal_1", ["cal_1", "cal_2"]);
  await upsertStarted.promise;
  plugin.unloaded = true;
  finishUpsert.resolve({
    ...staged!,
    source: "external",
    notePath: undefined,
    appleCalendarId: "cal_1",
    appleItemId: "new_item",
    appleExternalId: "new_external",
    externalModifiedAt: "2026-10-17T00:01:00.000Z",
  });

  await assert.rejects(
    recreating,
    /Calendar may have been updated.*pending note is the recovery record.*run Sync/i,
  );
  assert.equal(noteWrites, 1, "only the pre-upsert pending stage may be written");
  assert.equal(staged?.syncState, "pending");
  assert.match(currentMarkdown, /sync-state: pending/);
  assert.equal(restores, 0, "an in-flight external create must retain its reconciliation record");
  assert.equal(refreshes, 0, "an unloaded plugin must not run a follow-up refresh");
});

test("Recreate finalizes when a refresh observes its own pending stage during upsert", async () => {
  const { note } = conflictFixture();
  const shown: CalendarEventRecord = {
    ...note,
    appleCalendarId: "cal_old",
    syncState: "unavailable",
    unavailableReason: "unknown",
    conflictExternal: undefined,
  };
  const stored = { ...shown, syncState: "clean" as const, unavailableReason: undefined };
  const original = serializeEventNote(stored);
  const upsertStarted = deferred<void>();
  const finishUpsert = deferred<CalendarEventRecord>();
  const plugin = loadMethods("src/main.ts", ["recreateCalendarEvent", "pushLinkedEventToCalendar"], {
    normalizeEventKitEvent,
    serializeEventNote,
    updateEventNote,
    CalendarSnapshotChangedError,
    calendarEventVersion,
    classifyLinkedChange,
    mergeExternalIntoLinked,
  });
  let currentMarkdown = original;
  let staged: CalendarEventRecord | undefined;
  let finalized: CalendarEventRecord | undefined;
  let noteWrites = 0;
  let refreshes = 0;
  Object.assign(plugin, {
    unloaded: false,
    calendarEvents: [shown],
    calendarNoteSnapshotForAction: async () => ({ event: stored, markdown: original }),
    settings: { defaultExternalCalendarId: "cal_1", selectedCalendarIds: ["cal_2", "cal_1"] },
    externalCalendars: [{ id: "cal_1", title: "Work", writable: true }],
    isSelectedWritableCalendar: (id: string) => plugin.settings.selectedCalendarIds.includes(id),
    readFreshExternalEvent: async () => undefined,
    writeCalendarNote: async (next: CalendarEventRecord) => {
      noteWrites += 1;
      const saved = { ...next, vaultModifiedAt: `2026-10-17T00:0${noteWrites}:00.000Z` };
      currentMarkdown = updateEventNote(currentMarkdown, next);
      if (next.syncState === "pending") staged = saved;
      else finalized = saved;
      return saved;
    },
    readCalendarNoteSnapshotByPath: async () => ({ event: staged, markdown: currentMarkdown }),
    eventKitBridge: {
      upsert: async () => {
        upsertStarted.resolve();
        return await finishUpsert.promise;
      },
    },
    calendarCreatedNotePaths: new Map(),
    ambiguousCalendarCreateIds: new Set(),
    refreshCalendarEvents: async () => { refreshes += 1; },
    recordIssue() {},
  });

  const recreating = plugin.recreateCalendarEvent(
    shown,
    CALENDAR_RECREATE_CONFIRMATION,
    "cal_1",
    ["cal_1", "cal_2"],
  );
  await upsertStarted.promise;
  plugin.calendarEvents = [{ ...staged!, source: "linked", syncState: "pending" }];
  finishUpsert.resolve({
    ...staged!,
    source: "external",
    notePath: undefined,
    appleCalendarId: "cal_1",
    appleItemId: "new_item",
    appleExternalId: "new_external",
    externalModifiedAt: "2026-10-17T00:03:00.000Z",
  });

  await recreating;
  assert.equal(noteWrites, 2, "the pending stage and clean finalization should each write once");
  assert.equal(finalized?.syncState, "clean");
  assert.equal(finalized?.appleItemId, "new_item");
  assert.equal(refreshes, 1);
});

test("Recreate accepts the clean linkage finalized by full Sync during EventKit upsert", async () => {
  const { note } = conflictFixture();
  const shown: CalendarEventRecord = {
    ...note,
    appleCalendarId: "cal_old",
    syncState: "unavailable",
    unavailableReason: "unknown",
    conflictExternal: undefined,
  };
  const stored = { ...shown, syncState: "clean" as const, unavailableReason: undefined };
  const original = serializeEventNote(stored);
  const upsertStarted = deferred<void>();
  const finishUpsert = deferred<void>();
  const plugin = loadMethods("src/main.ts", [
    "recreateCalendarEvent", "pushLinkedEventToCalendar", "performCalendarRefresh",
  ], {
    Platform: { isMacOS: true },
    normalizeEventKitEvent,
    serializeEventNote,
    updateEventNote,
    CalendarSnapshotChangedError,
    calendarEventVersion,
    calendarFetchWindow,
    calendarIdentityKeys,
    stableExternalCandidates,
    classifyLinkedChange,
    mergeExternalIntoLinked,
    summarizeCalendarSync,
  });
  let currentEvent: CalendarEventRecord = stored;
  let currentMarkdown = original;
  let upsertOutside: CalendarEventRecord | undefined;
  let syncOutside: CalendarEventRecord | undefined;
  let noteWrites = 0;
  let removes = 0;
  let refreshes = 0;
  const file = { path: stored.notePath!, stat: { mtime: 100 } };
  Object.assign(plugin, {
    unloaded: false,
    calendarEvents: [shown],
    calendarNoteSnapshotForAction: async () => ({ event: stored, markdown: original }),
    settings: { defaultExternalCalendarId: "cal_1", selectedCalendarIds: ["cal_1", "cal_2"] },
    externalCalendars: [{ id: "cal_1", title: "Work", writable: true }],
    isSelectedWritableCalendar: (id: string) => plugin.settings.selectedCalendarIds.includes(id),
    readFreshExternalEvent: async () => undefined,
    readCalendarNoteSnapshot: async () => ({ event: currentEvent, markdown: currentMarkdown }),
    readCalendarNoteSnapshotByPath: async () => ({ event: currentEvent, markdown: currentMarkdown }),
    revalidateCalendarWrite: async (
      event: CalendarEventRecord,
      external: CalendarEventRecord,
      expectedMarkdown: string,
    ) => ({ event, external, expectedMarkdown, blocked: false }),
    writeCalendarNote: async (
      next: CalendarEventRecord,
      expectedMarkdown?: string,
      continuationIsCurrent: () => boolean = () => true,
    ) => {
      if (!continuationIsCurrent()) throw new Error("This Calendar action is no longer current");
      if (expectedMarkdown !== undefined && currentMarkdown !== expectedMarkdown) {
        throw new CalendarSnapshotChangedError();
      }
      noteWrites += 1;
      currentMarkdown = updateEventNote(currentMarkdown, next);
      currentEvent = {
        ...normalizeEventKitEvent(next),
        notePath: stored.notePath,
        vaultModifiedAt: `2026-10-17T00:0${noteWrites}:00.000Z`,
      };
      return currentEvent;
    },
    app: {
      vault: { getMarkdownFiles: () => [file] },
      metadataCache: { getFileCache: () => ({ frontmatter: { type: "event" } }) },
    },
    hasEventKitHelper: () => true,
    eventKitBridge: {
      events: async () => syncOutside ? [syncOutside] : [],
      upsert: async () => {
        upsertOutside = {
          ...currentEvent,
          id: "apple:new_item",
          source: "external",
          notePath: undefined,
          appleCalendarId: "cal_1",
          appleItemId: "new_item",
          appleExternalId: "new_external",
          externalModifiedAt: "2026-10-17T00:03:00.000Z",
          syncHash: undefined,
        };
        syncOutside = {
          ...upsertOutside,
          externalModifiedAt: "2026-10-17T00:04:00.000Z",
        };
        upsertStarted.resolve();
        await finishUpsert.promise;
        return upsertOutside;
      },
      remove: async () => { removes += 1; },
    },
    calendarWriteOverrides: new Map(),
    calendarCreatedNotePaths: new Map(),
    ambiguousCalendarCreateIds: new Set(),
    clearIssue() {},
    recordIssue() {},
    refreshOpenViews() {},
    refreshCalendarEvents: async () => { refreshes += 1; },
  });

  const recreating = plugin.recreateCalendarEvent(
    shown,
    CALENDAR_RECREATE_CONFIRMATION,
    "cal_1",
    ["cal_1", "cal_2"],
  );
  await upsertStarted.promise;

  const sync = await plugin.performCalendarRefresh(true);
  assert.deepEqual(sync, { conflicts: 0, unavailable: 0, errors: 0, pending: 0 });
  assert.equal(currentEvent.syncState, "clean", "full Sync should finalize the pending Recreate note");
  finishUpsert.resolve();
  await recreating;

  assert.equal(removes, 0, "Recreate must not roll back the Calendar item already finalized by Sync");
  assert.equal(noteWrites, 2, "only pending staging and full Sync should write the note");
  assert.equal(currentEvent.syncState, "clean");
  assert.equal(currentEvent.appleItemId, "new_item");
  assert.equal(
    currentEvent.externalModifiedAt,
    "2026-10-17T00:04:00.000Z",
    "a newer metadata-only Calendar version finalized by Sync must remain authoritative",
  );
  assert.equal(plugin.calendarEvents.length, 1, "one clean linked note should own the one Calendar event");
  assert.equal(plugin.calendarEvents[0].appleItemId, "new_item");
  assert.equal(refreshes, 1);
});

test("Recreate performs no read or write after OMD Home is already unloaded", async () => {
  const { note } = conflictFixture();
  const shown: CalendarEventRecord = {
    ...note,
    syncState: "unavailable",
    unavailableReason: "unknown",
    conflictExternal: undefined,
  };
  const plugin = loadMethods("src/main.ts", ["recreateCalendarEvent"]);
  let boundaryCalls = 0;
  Object.assign(plugin, {
    unloaded: true,
    calendarEvents: [shown],
    calendarNoteSnapshotForAction: async () => { boundaryCalls += 1; },
    readFreshExternalEvent: async () => { boundaryCalls += 1; },
    pushLinkedEventToCalendar: async () => { boundaryCalls += 1; },
  });

  await assert.rejects(
    plugin.recreateCalendarEvent(shown, CALENDAR_RECREATE_CONFIRMATION, "cal_1", []),
    /OMD Home was disabled/,
  );
  assert.equal(boundaryCalls, 0);
});

test("fresh Calendar lookup rejects a reused item id with a different stable external identity", async () => {
  const { note, external } = conflictFixture();
  const plugin = loadMethods("src/main.ts", ["readFreshExternalEvent"], {
    calendarFetchWindow,
    stableExternalCandidates,
  });
  Object.assign(plugin, {
    settings: { selectedCalendarIds: ["cal_1"] },
    eventKitBridge: {
      lookup: async () => ({ ...external, appleExternalId: "external_reused" }),
      events: async () => [],
    },
  });

  await assert.rejects(
    plugin.readFreshExternalEvent(note, note),
    /external identity no longer matches/,
  );
});

test("two stale Calendar-only editors can create only one linked note", async () => {
  const hold = deferred<void>();
  let writes = 0;
  const plugin = loadMethods("src/main.ts", ["saveCalendarEvent"], {
    linkedEventSaveBlockReason,
    eventSyncHash,
  });
  const shown: CalendarEventRecord = {
    id: "apple:item_external",
    title: "Calendar-only fixture",
    start: "2026-10-08T10:00:00.000Z",
    end: "2026-10-08T11:00:00.000Z",
    allDay: false,
    calendar: "Test calendar",
    source: "linked",
    syncState: "clean",
    readOnly: true,
    appleCalendarId: "cal_1",
    appleItemId: "item_external",
    appleExternalId: "external_1",
    clientRequestId: "link-item_external",
  };
  Object.assign(plugin, {
    calendarNoteCreateInFlight: new Set(),
    calendarCreatedNotePaths: new Map(),
    ambiguousCalendarCreateIds: new Set(),
    writeCalendarNote: async (event: CalendarEventRecord) => {
      writes += 1;
      await hold.promise;
      return { ...event, notePath: "Calendar/Events/Calendar-only fixture.md" };
    },
    refreshCalendarEvents: async () => {},
  });

  const first = plugin.saveCalendarEvent({ ...shown });
  await Promise.resolve();
  await assert.rejects(
    plugin.saveCalendarEvent({ ...shown }),
    /already been created/,
  );
  hold.resolve();
  await first;

  await assert.rejects(
    plugin.saveCalendarEvent({ ...shown }),
    /already been created/,
  );
  assert.equal(writes, 1);
});

test("Calendar deletion carries the exact external version to the helper", async () => {
  const { external } = conflictFixture();
  let removed: unknown[] | undefined;
  const issues: Error[] = [];
  const plugin = loadMethods("src/main.ts", ["detachCalendarEvent"]);
  Object.assign(plugin, {
    unloaded: false,
    calendarEvents: [external],
    isSelectedWritableCalendar: () => true,
    eventKitBridge: {
      lookup: async () => external,
      remove: async (...args: unknown[]) => { removed = args; },
    },
    refreshOpenViews() {},
    refreshCalendarEvents: async () => { throw new Error("refresh failed after committed delete"); },
    recordIssue: (_context: string, error: Error) => { issues.push(error); },
  });

  await plugin.detachCalendarEvent(external, CALENDAR_EVENT_DELETE_CONFIRMATION);
  assert.deepEqual(removed, [
    external.appleItemId,
    external.externalModifiedAt,
    "this",
    external.occurrenceDate,
    external.start,
  ]);
  assert.deepEqual(plugin.calendarEvents, []);
  assert.match(issues[0]?.message ?? "", /refresh failed after committed delete/);
});

test("Calendar deletion requires the exact confirmation token before lookup or mutation", async () => {
  const { external } = conflictFixture();
  let lookups = 0;
  let removals = 0;
  const plugin = loadMethods("src/main.ts", ["detachCalendarEvent"]);
  Object.assign(plugin, {
    unloaded: false,
    eventKitBridge: {
      lookup: async () => { lookups += 1; return external; },
      remove: async () => { removals += 1; },
    },
  });

  await assert.rejects(
    plugin.detachCalendarEvent(external, "delete"),
    /explicit action confirmation/,
  );
  assert.equal(lookups, 0);
  assert.equal(removals, 0);
});

test("disabling the plugin while Calendar deletion is checking freshness prevents the delete", async () => {
  const { external } = conflictFixture();
  const lookup = deferred<CalendarEventRecord>();
  let removals = 0;
  const plugin = loadMethods("src/main.ts", ["detachCalendarEvent"]);
  Object.assign(plugin, {
    unloaded: false,
    isSelectedWritableCalendar: () => true,
    eventKitBridge: {
      lookup: async () => lookup.promise,
      remove: async () => { removals += 1; },
    },
  });

  const deletion = plugin.detachCalendarEvent(external, CALENDAR_EVENT_DELETE_CONFIRMATION);
  plugin.unloaded = true;
  lookup.resolve(external);
  await assert.rejects(deletion, /disabled.*Nothing was deleted/);
  assert.equal(removals, 0);
});

test("disabling the plugin during Calendar deletion never starts a post-delete refresh", async () => {
  const { external } = conflictFixture();
  const removalStarted = deferred<boolean>();
  const removal = deferred<void>();
  let refreshes = 0;
  const plugin = loadMethods("src/main.ts", ["detachCalendarEvent"]);
  Object.assign(plugin, {
    unloaded: false,
    calendarEvents: [external],
    isSelectedWritableCalendar: () => true,
    eventKitBridge: {
      lookup: async () => external,
      remove: async () => {
        removalStarted.resolve(true);
        return removal.promise;
      },
    },
    refreshOpenViews() {},
    refreshCalendarEvents: async () => { refreshes += 1; },
  });

  const deletion = plugin.detachCalendarEvent(external, CALENDAR_EVENT_DELETE_CONFIRMATION);
  await removalStarted.promise;
  plugin.unloaded = true;
  removal.resolve(undefined);
  await deletion;
  assert.equal(refreshes, 0);
  assert.deepEqual(plugin.calendarEvents, []);
});

test("an uncertain Calendar deletion closes the stale action path even when refresh also fails", async () => {
  const { external } = conflictFixture();
  let issues = 0;
  const plugin = loadMethods("src/main.ts", ["detachCalendarEvent"]);
  Object.assign(plugin, {
    unloaded: false,
    calendarEvents: [external],
    isSelectedWritableCalendar: () => true,
    eventKitBridge: {
      lookup: async () => external,
      remove: async () => { throw new EventKitMutationError("timeout", "unknown"); },
    },
    refreshOpenViews() {},
    refreshCalendarEvents: async () => { throw new Error("refresh unavailable"); },
    recordIssue: () => { issues += 1; },
  });

  await assert.rejects(
    plugin.detachCalendarEvent(external, CALENDAR_EVENT_DELETE_CONFIRMATION),
    (error: unknown) => error instanceof CalendarPartialActionError
      && /could not be confirmed.*Check Calendar/i.test(error.message),
  );
  assert.deepEqual(plugin.calendarEvents, []);
  assert.equal(issues, 1);
});

test("a linked Calendar-delete failure reports the committed detach as a partial result", async () => {
  const { note, external } = conflictFixture();
  let written: CalendarEventRecord | undefined;
  const plugin = loadMethods("src/main.ts", ["detachCalendarEvent"], { detachLinkedEvent });
  Object.assign(plugin, {
    unloaded: false,
    calendarEvents: [note],
    calendarNoteSnapshotForAction: async () => ({ event: note, markdown: "exact" }),
    readFreshExternalEvent: async () => external,
    isSelectedWritableCalendar: () => true,
    writeCalendarNote: async (event: CalendarEventRecord) => { written = event; return event; },
    eventKitBridge: {
      remove: async () => { throw new EventKitMutationError("Calendar denied deletion", "not-committed"); },
    },
    refreshOpenViews() {},
    refreshCalendarEvents: async () => { throw new Error("refresh failed after detach"); },
    recordIssue() {},
  });

  await assert.rejects(
    plugin.detachCalendarEvent(note, CALENDAR_EVENT_DELETE_CONFIRMATION),
    (error: unknown) => error instanceof CalendarPartialActionError
      && /note is now Vault only.*event was not deleted/i.test(error.message),
  );
  assert.equal(written?.source, "vault");
  assert.equal(written?.appleItemId, undefined);
});

test("deleting a Vault event note requires confirmation, uses Obsidian trash and evicts stale UI state", async () => {
  class TestFile {
    readonly path: string;
    constructor(path: string) { this.path = path; }
  }
  const notePath = "Calendar/Events/Vault-only.md";
  const event: CalendarEventRecord = {
    id: "evt_vault_delete",
    title: "Vault-only fixture",
    start: "2026-10-08T10:00:00.000Z",
    end: "2026-10-08T11:00:00.000Z",
    allDay: false,
    calendar: "Vault",
    source: "vault",
    notePath,
    syncState: "clean",
    vaultModifiedAt: "2026-10-05T00:00:00.000Z",
  };
  const file = new TestFile(notePath);
  const plugin = loadMethods("src/main.ts", ["deleteCalendarEventNote"], { TFile: TestFile });
  let trashed: TestFile | undefined;
  let renders = 0;
  const issues: Error[] = [];
  Object.assign(plugin, {
    calendarNoteSnapshotForAction: async () => ({ event, markdown: "exact" }),
    app: {
      vault: {
        getFileByPath: () => file,
        read: async () => "exact",
      },
      fileManager: { trashFile: async (candidate: TestFile) => { trashed = candidate; } },
    },
    calendarWriteOverrides: new Map([[notePath, { event, modifiedAt: 1 }]]),
    ambiguousCalendarCreateIds: new Set([event.id]),
    calendarCreatedNotePaths: new Map([[event.id, notePath]]),
    calendarEvents: [event, { ...event, id: "other", notePath: "Calendar/Events/Other.md" }],
    refreshOpenViews: () => { renders += 1; },
    refreshCalendarEvents: async () => { throw new Error("transient refresh failure"); },
    recordIssue: (_context: string, error: Error) => { issues.push(error); },
  });

  await assert.rejects(
    plugin.deleteCalendarEventNote(event, "missing-confirmation"),
    /explicit confirmation/,
  );
  assert.equal(trashed, undefined);

  await plugin.deleteCalendarEventNote(event, CALENDAR_NOTE_DELETE_CONFIRMATION);
  assert.equal(trashed, file);
  assert.deepEqual(plugin.calendarEvents.map((candidate: CalendarEventRecord) => candidate.id), ["other"]);
  assert.equal(plugin.calendarWriteOverrides.has(notePath), false);
  assert.equal(plugin.ambiguousCalendarCreateIds.has(event.id), false);
  assert.equal(plugin.calendarCreatedNotePaths.has(event.id), false);
  assert.equal(renders, 2, "the deleted row disappears immediately and stays gone if refresh fails");
  assert.match(issues[0]?.message ?? "", /moved to trash, but Calendar could not refresh/);
});

test("an invalid Calendar event note can be trashed only while its exact file version is still open", async () => {
  const mtime = Date.parse("2026-10-05T00:00:00.000Z");
  class TestFile {
    readonly path: string;
    readonly stat = { mtime };
    constructor(path: string) { this.path = path; }
  }
  const path = "Calendar/Events/Broken.md";
  const file = new TestFile(path);
  const event: CalendarEventRecord = {
    id: `calendar-note-error:${path}`,
    title: "Cannot sync Broken.md",
    start: "2026-10-05T00:00:00.000Z",
    end: "2026-10-05T01:00:00.000Z",
    allDay: false,
    calendar: "Sync error",
    source: "linked",
    notePath: path,
    syncState: "error",
    vaultModifiedAt: new Date(mtime).toISOString(),
  };
  const plugin = loadMethods("src/main.ts", ["deleteCalendarEventNote"], { TFile: TestFile });
  let trashed = false;
  Object.assign(plugin, {
    app: {
      vault: { getFileByPath: () => file },
      fileManager: { trashFile: async () => { trashed = true; } },
    },
    calendarNoteSnapshotForAction: async () => assert.fail("invalid YAML must not require parsing before confirmed trash"),
    calendarWriteOverrides: new Map(),
    ambiguousCalendarCreateIds: new Set(),
    calendarCreatedNotePaths: new Map(),
    calendarEvents: [event],
    refreshOpenViews() {},
    refreshCalendarEvents: async () => {},
    recordIssue() {},
  });

  await plugin.deleteCalendarEventNote(event, CALENDAR_NOTE_DELETE_CONFIRMATION);
  assert.equal(trashed, true);

  trashed = false;
  file.stat.mtime += 1;
  await assert.rejects(
    plugin.deleteCalendarEventNote(event, CALENDAR_NOTE_DELETE_CONFIRMATION),
    /changed after it was opened.*Nothing was deleted/,
  );
  assert.equal(trashed, false);
});

test("a user-authored calendar-note-error prefix still receives full byte revalidation", async () => {
  class TestFile {
    readonly path: string;
    constructor(path: string) { this.path = path; }
  }
  const path = "Calendar/Events/Valid prefix.md";
  const file = new TestFile(path);
  const event: CalendarEventRecord = {
    id: "calendar-note-error:user-authored-id",
    title: "Valid prefix",
    start: "2026-10-08T10:00:00.000Z",
    end: "2026-10-08T11:00:00.000Z",
    allDay: false,
    calendar: "Vault",
    source: "vault",
    notePath: path,
    syncState: "error",
  };
  let snapshotReads = 0;
  let trashed = false;
  const plugin = loadMethods("src/main.ts", ["deleteCalendarEventNote"], { TFile: TestFile });
  Object.assign(plugin, {
    unloaded: false,
    calendarNoteSnapshotForAction: async () => {
      snapshotReads += 1;
      return { event, markdown: "exact" };
    },
    app: {
      vault: { getFileByPath: () => file, read: async () => "exact" },
      fileManager: { trashFile: async () => { trashed = true; } },
    },
    calendarWriteOverrides: new Map(),
    ambiguousCalendarCreateIds: new Set(),
    calendarCreatedNotePaths: new Map(),
    calendarEvents: [event],
    refreshOpenViews() {},
    refreshCalendarEvents: async () => {},
    recordIssue() {},
  });

  await plugin.deleteCalendarEventNote(event, CALENDAR_NOTE_DELETE_CONFIRMATION);
  assert.equal(snapshotReads, 1);
  assert.equal(trashed, true);
});

test("deleting an event note rechecks its exact bytes immediately before trash", async () => {
  class TestFile {
    readonly path: string;
    constructor(path: string) { this.path = path; }
  }
  const path = "Elsewhere/Edited event.md";
  const file = new TestFile(path);
  const event: CalendarEventRecord = {
    id: "evt_changed_before_trash",
    title: "Edited event",
    start: "2026-10-08T10:00:00.000Z",
    end: "2026-10-08T11:00:00.000Z",
    allDay: false,
    calendar: "Vault",
    source: "vault",
    notePath: path,
    syncState: "clean",
  };
  const plugin = loadMethods("src/main.ts", ["deleteCalendarEventNote"], { TFile: TestFile });
  let trashed = false;
  let refreshed = false;
  Object.assign(plugin, {
    calendarNoteSnapshotForAction: async () => ({ event, markdown: "before" }),
    app: {
      vault: {
        getFileByPath: () => file,
        read: async () => "changed after confirmation opened",
      },
      fileManager: { trashFile: async () => { trashed = true; } },
    },
    calendarWriteOverrides: new Map(),
    ambiguousCalendarCreateIds: new Set(),
    calendarCreatedNotePaths: new Map(),
    calendarEvents: [event],
    refreshOpenViews() {},
    refreshCalendarEvents: async () => { refreshed = true; },
    recordIssue() {},
  });

  await assert.rejects(
    plugin.deleteCalendarEventNote(event, CALENDAR_NOTE_DELETE_CONFIRMATION),
    /changed after it was opened.*Nothing was deleted/,
  );
  assert.equal(trashed, false);
  assert.equal(refreshed, true);
});

test("disabling the plugin while an event note delete is revalidating prevents trash", async () => {
  class TestFile {
    readonly path: string;
    constructor(path: string) { this.path = path; }
  }
  const path = "Calendar/Events/Disable race.md";
  const file = new TestFile(path);
  const event: CalendarEventRecord = {
    id: "evt_disable_delete",
    title: "Disable race",
    start: "2026-10-08T10:00:00.000Z",
    end: "2026-10-08T11:00:00.000Z",
    allDay: false,
    calendar: "Vault",
    source: "vault",
    notePath: path,
    syncState: "clean",
  };
  const read = deferred<string>();
  let trashed = false;
  const plugin = loadMethods("src/main.ts", ["deleteCalendarEventNote"], { TFile: TestFile });
  Object.assign(plugin, {
    unloaded: false,
    calendarNoteSnapshotForAction: async () => ({ event, markdown: "exact" }),
    app: {
      vault: { getFileByPath: () => file, read: async () => read.promise },
      fileManager: { trashFile: async () => { trashed = true; } },
    },
    refreshCalendarEvents: async () => {},
  });

  const deletion = plugin.deleteCalendarEventNote(event, CALENDAR_NOTE_DELETE_CONFIRMATION);
  plugin.unloaded = true;
  read.resolve("exact");
  await assert.rejects(deletion, /disabled.*Nothing was deleted/);
  assert.equal(trashed, false);
});

test("calendar sync revalidates a note after a deferred EventKit read and refuses the stale write", async () => {
  const baseline = {
    id: "evt_deferred",
    title: "Baseline",
    start: "2026-10-06T08:00:00.000Z",
    end: "2026-10-06T09:00:00.000Z",
    allDay: false,
    calendar: "Activity",
    source: "linked" as const,
    notePath: "Calendar/Events/deferred.md",
    appleCalendarId: "cal_1",
    appleItemId: "item_1",
    appleExternalId: "external_1",
  };
  const syncHash = eventSyncHash(baseline);
  const before = {
    type: "event", "event-id": baseline.id, title: baseline.title,
    start: baseline.start, end: baseline.end, "all-day": false,
    calendar: baseline.calendar, "event-source": "linked",
    "apple-calendar-id": baseline.appleCalendarId, "apple-item-id": baseline.appleItemId,
    "apple-external-id": baseline.appleExternalId, "sync-hash": syncHash,
  };
  const after = { ...before, title: "Edited while Calendar was loading" };
  const outside = { ...baseline, title: "Changed in Calendar", source: "external" as const };
  const initialEventKitRead = deferred<CalendarEventRecord[]>();
  let currentMarkdown = "before";
  const file = { path: baseline.notePath, stat: { mtime: 100 } };
  let eventKitReads = 0;
  let noteWrites = 0;
  let calendarWrites = 0;
  const plugin = loadMethods("src/main.ts", [
    "readCalendarNoteSnapshot", "readCalendarNoteSnapshotByPath", "calendarNoteErrorRecord",
    "readFreshExternalEvent", "revalidateCalendarWrite", "calendarWriteRaceEvent", "performCalendarRefresh",
  ], {
    Platform: { isMacOS: true },
    getFrontMatterInfo: (markdown: string) => ({ exists: true, frontmatter: markdown }),
    parseYaml: (marker: string) => marker === "before" ? before : after,
    recordFromFrontmatter,
    resolveCalendarWriteOverride,
    calendarFetchWindow,
    calendarIdentityKeys,
    classifyLinkedAvailability,
    classifyLinkedChange,
    mergeExternalIntoLinked,
    summarizeCalendarSync,
    calendarEventVersion,
    CalendarSnapshotChangedError,
    TFile: class { static [Symbol.hasInstance]() { return true; } },
  });
  Object.assign(plugin, {
    app: {
      vault: {
        getMarkdownFiles: () => [file],
        getFileByPath: () => file,
        read: async () => currentMarkdown,
      },
      metadataCache: { getFileCache: () => ({ frontmatter: before }) },
    },
    settings: { selectedCalendarIds: ["cal_1"] },
    eventKitBridge: {
      events: async () => {
        eventKitReads += 1;
        return await initialEventKitRead.promise;
      },
      lookup: async () => outside,
    },
    hasEventKitHelper: () => true,
    calendarWriteOverrides: new Map(),
    calendarEvents: [],
    writeCalendarNote: async () => { noteWrites += 1; },
    pushLinkedEventToCalendar: async () => { calendarWrites += 1; },
    clearIssue() {},
    recordIssue() {},
    refreshOpenViews() {},
  });

  const syncing = plugin.performCalendarRefresh(true);
  await Promise.resolve();
  currentMarkdown = "after";
  file.stat.mtime = 200;
  initialEventKitRead.resolve([outside]);
  const summary = await syncing;

  assert.deepEqual(summary, { conflicts: 1, unavailable: 0, errors: 0, pending: 0 });
  assert.equal(plugin.calendarEvents[0].title, "Edited while Calendar was loading");
  assert.equal(plugin.calendarEvents[0].conflictExternal.title, "Changed in Calendar");
  assert.equal(noteWrites, 0);
  assert.equal(calendarWrites, 0);
  assert.equal(eventKitReads, 2, "revalidation re-reads the window so duplicate stable identities cannot be hidden by an exact lookup");
});

function conflictFixture() {
  const note: CalendarEventRecord = {
    id: "evt_modal",
    title: "Note version",
    start: "2026-10-06T08:00:00.000Z",
    end: "2026-10-06T09:00:00.000Z",
    allDay: false,
    calendar: "Activity",
    source: "linked" as const,
    notePath: "Calendar/Events/modal.md",
    appleCalendarId: "cal_1",
    appleItemId: "item_1",
    appleExternalId: "external_1",
    syncHash: "v1:baseline",
    vaultModifiedAt: "2026-10-05T00:00:00.000Z",
    syncState: "conflict" as const,
  };
  const external: CalendarEventRecord = {
    ...note,
    title: "Calendar version",
    source: "external" as const,
    notePath: undefined,
    syncHash: undefined,
    vaultModifiedAt: undefined,
    externalModifiedAt: "2026-10-05T00:01:00.000Z",
    syncState: "clean" as const,
  };
  return { note: { ...note, conflictExternal: external }, external };
}

function conflictResolverHarness(event: CalendarEventRecord, outside: CalendarEventRecord) {
  const plugin = loadMethods("src/main.ts", ["resolveCalendarConflict"], {
    calendarEventVersion,
    CalendarSnapshotChangedError,
    mergeExternalIntoLinked,
  });
  let current: CalendarEventRecord = { ...event, conflictExternal: undefined };
  let currentMarkdown = "current";
  let freshOutside = outside;
  let writes = 0;
  let refreshes = 0;
  Object.assign(plugin, {
    readCalendarNoteSnapshotByPath: async () => ({ event: current, markdown: currentMarkdown }),
    readFreshExternalEvent: async () => freshOutside,
    isSelectedWritableCalendar: () => true,
    writeCalendarNote: async (next: CalendarEventRecord) => {
      writes += 1;
      current = { ...next, conflictExternal: undefined };
      currentMarkdown = `written-${writes}`;
      return next;
    },
    pushLinkedEventToCalendar: async (next: CalendarEventRecord) => ({ ...next, syncState: "clean" }),
    refreshCalendarEvents: async () => { refreshes += 1; },
    recordIssue() {},
  });
  return {
    plugin,
    get writes() { return writes; },
    get refreshes() { return refreshes; },
    setCurrent(next: CalendarEventRecord) { current = next; },
    setExternal(next: CalendarEventRecord) { freshOutside = next; },
  };
}

test("a conflict choice is rejected when the note changed after the modal opened", async () => {
  const { note, external } = conflictFixture();
  const harness = conflictResolverHarness(note, external);
  harness.setCurrent({ ...note, title: "Newer note edit", conflictExternal: undefined });
  await assert.rejects(
    harness.plugin.resolveCalendarConflict(note, "external"),
    /conflict changed after the comparison opened/,
  );
  assert.equal(harness.writes, 0);
  assert.equal(harness.refreshes, 1);
});

test("a conflict choice is rejected when the Calendar item changed after the modal opened", async () => {
  const { note, external } = conflictFixture();
  const harness = conflictResolverHarness(note, external);
  harness.setExternal({ ...external, title: "Newer Calendar edit", externalModifiedAt: "2026-10-05T00:02:00.000Z" });
  await assert.rejects(
    harness.plugin.resolveCalendarConflict(note, "external"),
    /conflict changed after the comparison opened/,
  );
  assert.equal(harness.writes, 0);
  assert.equal(harness.refreshes, 1);
});

test("only the first of two independently opened conflict modals can resolve the shown versions", async () => {
  const { note, external } = conflictFixture();
  const harness = conflictResolverHarness(note, external);
  await harness.plugin.resolveCalendarConflict(note, "external");
  await assert.rejects(
    harness.plugin.resolveCalendarConflict(note, "external"),
    /conflict changed after the comparison opened/,
  );
  assert.equal(harness.writes, 1);
  assert.equal(harness.refreshes, 2);
});

test("a later conflict with freshly shown versions can be resolved after an earlier conflict", async () => {
  const { note, external } = conflictFixture();
  const harness = conflictResolverHarness(note, external);
  await harness.plugin.resolveCalendarConflict(note, "external");
  const nextExternal = {
    ...external,
    title: "Calendar version 2",
    externalModifiedAt: "2026-10-05T00:03:00.000Z",
  };
  const nextNote = {
    ...note,
    title: "Note version 2",
    syncHash: eventSyncHash(external),
    conflictExternal: nextExternal,
  };
  harness.setCurrent({ ...nextNote, conflictExternal: undefined });
  harness.setExternal(nextExternal);
  await harness.plugin.resolveCalendarConflict(nextNote, "external");
  assert.equal(harness.writes, 2);
});

test("calendar note writes use the exact markdown snapshot as a compare-and-swap guard", async () => {
  const plugin = loadMethods("src/main.ts", ["writeCalendarNote"], {
    normalizeEventKitEvent: (event: CalendarEventRecord) => event,
    updateEventNote: () => { throw new Error("must not update stale markdown"); },
    CalendarSnapshotChangedError,
  });
  const file = { path: "Calendar/Events/cas.md", stat: { mtime: 100 } };
  const { note } = conflictFixture();
  Object.assign(plugin, {
    ensureFolder: async () => {},
    app: {
      vault: {
        getFileByPath: () => file,
        process: async (_file: unknown, transform: (current: string) => string) => transform("newer markdown"),
      },
    },
    calendarWriteOverrides: new Map(),
  });

  await assert.rejects(
    plugin.writeCalendarNote(note, "shown markdown"),
    (error: unknown) => error instanceof CalendarSnapshotChangedError,
  );
  assert.equal(plugin.calendarWriteOverrides.size, 0);
});

test("an updated Calendar note returns its write-after mtime so the next action is not falsely stale", async () => {
  const plugin = loadMethods("src/main.ts", ["writeCalendarNote", "calendarNoteSnapshotForAction"], {
    normalizeEventKitEvent: (event: CalendarEventRecord) => event,
    updateEventNote: () => "saved markdown",
    CalendarSnapshotChangedError,
  });
  const file = { path: "Calendar/Events/immediate-action.md", stat: { mtime: 100 } };
  const { note } = conflictFixture();
  const current = {
    ...note,
    notePath: file.path,
    conflictExternal: undefined,
    syncState: "clean" as const,
  };
  Object.assign(plugin, {
    ensureFolder: async () => {},
    app: {
      vault: {
        getFileByPath: () => file,
        process: async (_file: unknown, transform: (markdown: string) => string) => {
          assert.equal(transform("shown markdown"), "saved markdown");
          file.stat.mtime = 250;
        },
      },
    },
    calendarWriteOverrides: new Map(),
  });

  const saved = await plugin.writeCalendarNote(current, "shown markdown");
  assert.equal(saved.vaultModifiedAt, new Date(250).toISOString());
  plugin.readCalendarNoteSnapshotByPath = async () => ({ event: { ...saved }, markdown: "saved markdown" });
  const immediateSnapshot = await plugin.calendarNoteSnapshotForAction(saved);
  assert.equal(immediateSnapshot.event.vaultModifiedAt, saved.vaultModifiedAt);
  assert.equal(plugin.calendarWriteOverrides.get(file.path).event.vaultModifiedAt, saved.vaultModifiedAt);
});

test("a newly created Calendar note returns the created file mtime", async () => {
  const plugin = loadMethods("src/main.ts", ["writeCalendarNote", "calendarNoteSnapshotForAction"], {
    normalizeEventKitEvent: (event: CalendarEventRecord) => event,
    serializeEventNote: () => "created markdown",
    eventNotePath: () => "Calendar/Events/created.md",
    CalendarSnapshotChangedError,
  });
  const file = { path: "Calendar/Events/created.md", stat: { mtime: 400 } };
  const { note } = conflictFixture();
  const creating = {
    ...note,
    notePath: undefined,
    appleCalendarId: undefined,
    appleItemId: undefined,
    appleExternalId: undefined,
    conflictExternal: undefined,
    syncState: "clean" as const,
  };
  Object.assign(plugin, {
    ensureFolder: async () => {},
    uniquePath: async () => file.path,
    app: {
      vault: {
        getFileByPath: () => null,
        create: async () => file,
      },
    },
    calendarWriteOverrides: new Map(),
  });

  const saved = await plugin.writeCalendarNote(creating);
  assert.equal(saved.vaultModifiedAt, new Date(400).toISOString());
  plugin.readCalendarNoteSnapshotByPath = async () => ({ event: { ...saved }, markdown: "created markdown" });
  await assert.doesNotReject(plugin.calendarNoteSnapshotForAction(saved));
  assert.equal(plugin.calendarWriteOverrides.get(file.path).event.vaultModifiedAt, saved.vaultModifiedAt);
});

test("dismissing the current issue clears its matching capture retry and preserves exact-ID semantics", () => {
  const plugin = loadMethods("src/main.ts", [
    "recordIssue", "clearIssueById", "currentIssueId", "dismissIssue",
  ]);
  let refreshes = 0;
  Object.assign(plugin, {
    issueSequence: 0,
    lastIssueId: 0,
    lastError: "",
    lastErrorAt: 0,
    lastErrorContext: "",
    lastErrorSource: "",
    lastCaptureFailure: null,
    refreshHomeViews: () => { refreshes += 1; },
  });
  const first = plugin.recordIssue("capture", new Error("Capture failed"), "first source");
  const second = plugin.recordIssue("capture", new Error("Capture failed"), "second source");
  plugin.lastCaptureFailure = { id: 9, issueId: second };

  plugin.dismissIssue(first);
  assert.equal(plugin.currentIssueId(), second);
  assert.equal(plugin.lastErrorSource, "second source");
  assert.deepEqual(plugin.lastCaptureFailure, { id: 9, issueId: second });
  assert.equal(refreshes, 0, "a stale card must not dismiss a newer issue");

  plugin.dismissIssue(second);
  assert.equal(plugin.currentIssueId(), 0);
  assert.equal(plugin.lastError, "");
  assert.equal(plugin.lastCaptureFailure, null);
  assert.equal(refreshes, 1);

  const repeated = plugin.recordIssue("capture", new Error("Capture failed"), "third source");
  assert.ok(repeated > second, "a repeated error must receive a new dismissible issue ID");
  assert.equal(plugin.lastError, "Capture failed");
});

test("dismissing an independent capture retry preserves the unrelated current issue", () => {
  const plugin = loadMethods("src/main.ts", [
    "recordIssue", "currentIssueId", "dismissCaptureFailure",
  ]);
  let refreshes = 0;
  Object.assign(plugin, {
    issueSequence: 0,
    lastIssueId: 0,
    lastError: "",
    lastErrorAt: 0,
    lastErrorContext: "",
    lastErrorSource: "",
    lastCaptureFailure: { id: 27, issueId: 1 },
    refreshHomeViews: () => { refreshes += 1; },
  });
  const current = plugin.recordIssue("calendar", new Error("Calendar failed"));

  plugin.dismissCaptureFailure(26);
  assert.equal(plugin.lastCaptureFailure.id, 27);
  assert.equal(refreshes, 0, "a stale retry button must not clear the current snapshot");

  plugin.dismissCaptureFailure(27);
  assert.equal(plugin.lastCaptureFailure, null);
  assert.equal(plugin.currentIssueId(), current);
  assert.equal(plugin.lastError, "Calendar failed");
  assert.equal(refreshes, 1);
});

function localSetupHarness(model: LocalAiModelInfo & { digest?: string }, remote = false): { plugin: Harness; calls: string[]; vaultCalls: string[] } {
  const calls: string[] = [];
  const vaultCalls: string[] = [];
  const host = "http://localhost:11434";
  const plugin = mainHarness([
    "onunload",
    "refreshLocalAiCatalog",
    "invalidateLocalAiState",
    "cancelLocalAiRequests",
    "checkLocalAiConnection",
    "smokeLocalAiWorkflow",
    "testLocalEmbeddings",
    "activeLocalAiModels",
    "safeShowModel",
    "beginLocalAiAction",
    "finishLocalAiAction",
    "runLocalAiGated",
    "runLocalAiSafetyGate",
    "storeLiveGateModelResult",
    "currentLocalAiHost",
    "currentLocalAiSummary",
    "reconcileEmbeddingProbe",
    "syncLocalAiState",
    "setLocalAiFailure",
    "reportLocalAiWorkflowIssue",
  ], {
    aggregateLocalAiState,
    buildConnectionSummary,
    buildModelEntry,
    createWorkflowSnapshot,
    deriveLocalAiDaemonCode,
    deriveLocalAiModelCode,
    describeDaemonReadiness,
    describeLocalCompletionCatalog,
    describeModelReadiness,
    executeWithLocalAiGate,
    getActiveWorkflowModels: (settings: Harness) => [{ model: settings.aiModel }],
    localModelNamesMatch,
    mergeInspectedModelEntry,
    modelIsCloudBacked,
    modelSupportsEmbedding,
    normalizeLocalOllamaHost,
    providerMode,
    resolveEmbeddingModelRevision,
  });
  const catalogEntry = buildModelEntry({
    ...model,
    remoteModel: remote ? model.name : undefined,
    remoteHost: remote ? "https://ollama.com" : undefined,
  });
  Object.assign(plugin, {
    checkOllamaCli: async () => {},
    settings: {
      aiProvider: "ollama",
      aiModel: model.name,
      localWritingModel: model.name,
      embeddingModel: "bge-m3",
      ollamaHost: host,
      capturePolish: false,
    },
    calendarLifecycleGeneration: 0,
    omdCapabilityGeneration: 0,
    markdownFormattingModals: new Set(),
    markdownViewActionGeneration: 0,
    calendarRefreshTimer: null,
    calendarWriteOverrides: new Map(),
    omdCapabilityService: { dispose() {} },
    omdEnrichmentRunner: { dispose() {} },
    localAiSummaries: new Map(),
    localAiFailure: null,
    ollamaLocalClient: {
      version: async (receivedHost: string) => { calls.push(`version:${receivedHost}`); return { version: "0.33.3" }; },
      status: async (receivedHost: string) => { calls.push(`status:${receivedHost}`); return { cloud: { disabled: false } }; },
      tags: async (receivedHost: string) => { calls.push(`tags:${receivedHost}`); return [catalogEntry]; },
      show: async (receivedHost: string, receivedModel: string) => {
        calls.push(`show:${receivedHost}:${receivedModel}`);
        if (!localModelNamesMatch(receivedModel, model.name)) {
          throw new LocalAiError("selected_model_missing", `${receivedModel} is not installed.`);
        }
        return { ...model, remoteModel: catalogEntry.remoteModel, remoteHost: catalogEntry.remoteHost };
      },
      smoke: async () => assert.fail("Check setup must not generate model output"),
      embed: async () => assert.fail("Check setup must not generate embeddings"),
      pull: async () => assert.fail("Check setup must not download models"),
    },
    omdBridge: {
      search: async () => { vaultCalls.push("search"); },
      answer: async () => { vaultCalls.push("answer"); },
    },
  });
  plugin.syncLocalAiState("");
  plugin.syncHostedAiState("");
  return { plugin, calls, vaultCalls };
}

const credential = {
  provider: "openai",
  source: "keychain",
  keychainSupported: true,
  envVar: "OPENAI_API_KEY",
  envPresent: false,
  keychainPresent: true,
};

test("local setup accepts a model that advertises both thinking and completion", async () => {
  const { plugin, calls, vaultCalls } = localSetupHarness({
    name: "qwen3:4b-instruct",
    capabilities: ["completion", "thinking", "tools"],
  });

  assert.equal(await plugin.checkLocalAiConnection(), true);
  const checked = plugin.localAiSummaries.get("http://localhost:11434").modelChecks["qwen3:4b-instruct"];
  assert.equal(checked.code, "ready");
  assert.equal(checked.supportsCompletion, true);
  assert.deepEqual(calls, [
    "version:http://localhost:11434",
    "status:http://localhost:11434",
    "tags:http://localhost:11434",
    "show:http://localhost:11434:qwen3:4b-instruct",
    "show:http://localhost:11434:bge-m3",
  ]);
  assert.deepEqual(vaultCalls, []);
});

test("local setup blocks an exposed cloud-backed custom model without touching the vault", async () => {
  const { plugin, calls, vaultCalls } = localSetupHarness({
    name: "gpt-oss:20b-cloud",
    capabilities: ["completion"],
  }, true);

  assert.equal(await plugin.checkLocalAiConnection(), false);
  const checked = plugin.localAiSummaries.get("http://localhost:11434").modelChecks["gpt-oss:20b-cloud"];
  assert.equal(checked.code, "selected_model_remote_blocked");
  assert.equal(checked.supportsCompletion, true);
  assert.deepEqual(calls, [
    "version:http://localhost:11434",
    "status:http://localhost:11434",
    "tags:http://localhost:11434",
    "show:http://localhost:11434:gpt-oss:20b-cloud",
    "show:http://localhost:11434:bge-m3",
  ]);
  assert.deepEqual(vaultCalls, []);
});

test("a pending local smoke holds the setup mutex and unload discards its late result", async () => {
  const model = { name: "qwen3:4b-instruct", capabilities: ["completion"] };
  function localLifecycle() {
    const { plugin, vaultCalls } = localSetupHarness(model);
    const requests: string[] = [];
    const chatStarted = deferred<AbortSignal>();
    const chatReply = deferred<string>();
    const ok = (body: object) => ({ statusCode: 200, headers: {}, body: JSON.stringify(body) });
    Object.assign(plugin, {
      ollamaLocalClient: new OllamaLocalClient({
        requestJson: async ({ path, body, signal }) => {
          requests.push(path);
          switch (path) {
            case "/api/version": return ok({ version: "0.33.3" });
            case "/api/status": return ok({ cloud: { disabled: true } });
            case "/api/tags": return ok({ models: [model] });
            case "/api/show": return ok(body?.model === model.name
              ? { model: model.name, capabilities: model.capabilities }
              : { model: "bge-m3", capabilities: ["embedding"] });
            case "/api/embed": return ok({ embeddings: [[0.1], [0.2]] });
            case "/api/chat": {
              assert.ok(signal, "the smoke request must receive the lifecycle signal");
              if (requests.filter((request) => request === "/api/chat").length > 1) {
                return ok({ message: { content: "duplicate reply" } });
              }
              chatStarted.resolve(signal);
              // Deliver the first reply even after abort to exercise cleanup of late results.
              return ok({ message: { content: await chatReply.promise } });
            }
            default: throw new Error(`Unexpected Ollama request ${path}`);
          }
        },
      }),
    });
    return { plugin, requests, vaultCalls, chatStarted, chatReply };
  }

  const previous = localLifecycle();
  const smoke = previous.plugin.smokeLocalAiWorkflow("enrichment");
  const oldSignal = await previous.chatStarted.promise;
  const smokeRequests = ["/api/status", "/api/tags", "/api/show", "/api/chat"];
  assert.equal(previous.plugin.localAiState.activeAction, "smoke:enrichment");
  assert.equal(previous.plugin.aiSetupBusy(), true);
  assert.equal(previous.plugin.localAiControllers.size, 1);
  assert.equal(oldSignal.aborted, false);

  const [, checked] = await Promise.all([
    previous.plugin.smokeLocalAiWorkflow("enrichment"),
    previous.plugin.checkLocalAiConnection(),
    previous.plugin.testLocalEmbeddings(),
  ]);
  assert.equal(checked, false);
  assert.deepEqual(previous.requests, smokeRequests);
  assert.equal(previous.plugin.localAiState.activeAction, "smoke:enrichment");
  assert.equal(previous.plugin.notices.length, 3);
  for (const notice of previous.plugin.notices) assert.match(notice, /Another AI setup action is already running/u);
  assert.deepEqual(previous.plugin.feedback, ["Running Note enrichment smoke test…"]);

  previous.plugin.onunload();
  assert.equal(oldSignal.aborted, true);
  assert.equal(previous.plugin.localAiControllers.size, 0);
  assert.equal(previous.plugin.localAiSummaries.size, 0);
  const unloadedState = previous.plugin.localAiState;

  const fresh = localLifecycle();
  assert.equal(fresh.plugin.aiSetupBusy(), false);
  assert.equal(fresh.plugin.localAiState.daemonCode, "unchecked");
  assert.equal(fresh.plugin.localAiSummaries.size, 0);
  assert.equal(fresh.plugin.feedback.length, 0);
  const freshSmoke = fresh.plugin.smokeLocalAiWorkflow("enrichment");
  const freshSignal = await fresh.chatStarted.promise;

  previous.chatReply.resolve("obsolete reply");
  await smoke;
  assert.equal(previous.plugin.localAiState, unloadedState);
  assert.equal(previous.plugin.localAiSummaries.size, 0);
  assert.deepEqual(previous.plugin.feedback, ["Running Note enrichment smoke test…"]);
  assert.equal(previous.plugin.notices.length, 3);
  assert.deepEqual(previous.plugin.issues, []);
  assert.deepEqual(previous.requests, smokeRequests);
  assert.deepEqual(previous.vaultCalls, []);
  assert.equal(freshSignal.aborted, false);
  assert.equal(fresh.plugin.localAiState.activeAction, "smoke:enrichment");

  fresh.chatReply.resolve("fresh reply");
  await freshSmoke;
  assert.deepEqual(fresh.requests, smokeRequests);
  assert.deepEqual(fresh.vaultCalls, []);
  assert.equal(fresh.plugin.aiSetupBusy(), false);
  assert.equal(fresh.plugin.localAiControllers.size, 0);
  const freshFeedback = fresh.plugin.feedback.at(-1) ?? "";
  assert.match(freshFeedback, /smoke passed in \d+ms: fresh reply$/u);
  assert.deepEqual(fresh.plugin.notices, [freshFeedback]);
  assert.deepEqual(fresh.plugin.issues, []);
});

test("local setup actions refresh an open Settings tab at busy and completion boundaries", () => {
  const { plugin } = localSetupHarness({
    name: "qwen3:4b-instruct",
    capabilities: ["completion"],
  });
  const settingsStates: string[] = [];
  plugin.settingTab = {
    refreshLocalAiSection: () => settingsStates.push(plugin.localAiState.activeAction),
  };

  const token = plugin.beginLocalAiAction("refresh-models");
  assert.equal(plugin.aiSetupBusy(), true);
  plugin.finishLocalAiAction(token);

  assert.deepEqual(settingsStates, ["refresh-models", ""]);
  assert.equal(plugin.aiSetupBusy(), false);
});

for (const action of ["refresh models", "check setup"] as const) {
  test(`unload discards a late ${action} result without publishing setup state`, async () => {
    const model = { name: "qwen3:4b-instruct", capabilities: ["completion"] };
    const { plugin, vaultCalls } = localSetupHarness(model);
    const entered = deferred<AbortSignal>();
    const release = deferred<void>();
    plugin.ollamaLocalClient.version = async (_host: string, signal: AbortSignal) => {
      entered.resolve(signal);
      await release.promise;
      return { version: "0.33.3" };
    };

    const pending = action === "refresh models"
      ? plugin.refreshLocalAiCatalog(true)
      : plugin.checkLocalAiConnection();
    const signal = await entered.promise;
    plugin.onunload();
    assert.equal(signal.aborted, true);
    const state = plugin.localAiState;
    const feedback = [...plugin.feedback];
    const notices = [...plugin.notices];

    release.resolve();
    await pending;

    assert.equal(plugin.localAiState, state);
    assert.equal(plugin.localAiSummaries.size, 0);
    assert.equal(plugin.localAiFailure, null);
    assert.deepEqual(plugin.feedback, feedback);
    assert.deepEqual(plugin.notices, notices);
    assert.deepEqual(plugin.issues, []);
    assert.deepEqual(vaultCalls, []);
  });
}

for (const pending of ["chat failure", "model info", "missing model", "embedding model info"] as const) {
  test(`unload discards a late ${pending} without publishing local AI state`, async () => {
    const model = { name: "local-model", capabilities: ["completion"] };
    const { plugin, vaultCalls } = localSetupHarness(model);
    const entered = deferred<AbortSignal>();
    const release = deferred<void>();
    const embedding = pending === "embedding model info";
    const method = pending === "chat failure" ? "smoke" : "show";
    plugin.ollamaLocalClient[method] = async (_host: string, _model: string, signal: AbortSignal) => {
      entered.resolve(signal);
      await release.promise;
      if (pending === "chat failure") throw new Error("Late transport failure");
      if (pending === "missing model") throw new LocalAiError("selected_model_missing", "Model not found");
      return embedding ? { name: "bge-m3", capabilities: ["embedding"] } : model;
    };
    let downstreamCalls = 0;
    if (method === "show") {
      plugin.ollamaLocalClient.smoke = plugin.ollamaLocalClient.embed = async () => { downstreamCalls++; };
    }

    const action = embedding ? plugin.testLocalEmbeddings() : plugin.smokeLocalAiWorkflow("enrichment");
    const signal = await entered.promise;
    plugin.onunload();
    assert.ok(signal.aborted);
    const state = plugin.localAiState;
    const feedback = [...plugin.feedback];
    release.resolve();
    await action;

    assert.equal(plugin.localAiSummaries.size, 0);
    assert.equal(plugin.localAiFailure, null);
    assert.equal(plugin.localAiEmbeddingProbe, null);
    assert.equal(plugin.localAiState, state);
    assert.deepEqual(plugin.feedback, feedback);
    assert.deepEqual(plugin.issues, []);
    assert.deepEqual(plugin.notices, []);
    assert.deepEqual(vaultCalls, []);
    assert.equal(downstreamCalls, 0);
  });
}

test("the embedding probe records the tested endpoint, model and live vector result", async () => {
  const { plugin } = localSetupHarness({ name: "bge-m3", digest: "sha256:tested", capabilities: ["embedding"] });
  plugin.ollamaLocalClient.embed = async () => ({ latencyMs: 13, vectorCount: 2, dimensions: 3 });
  await plugin.testLocalEmbeddings();
  const success = plugin.localAiEmbeddingProbe;
  assert.equal(success.host, "http://localhost:11434");
  assert.equal(success.model, "bge-m3");
  assert.equal(success.revision, "sha256:tested");
  assert.equal(success.code, "ready");
  assert.ok(success.checkedAt > 0);
  assert.equal(success.vectorCount, 2);
  assert.equal(success.dimensions, 3);
  assert.match(success.detail, /2 vectors × 3 dims/u);

  plugin.ollamaLocalClient.embed = async () => { throw new Error("Embedding probe failed"); };
  await plugin.testLocalEmbeddings();
  const failure = plugin.localAiEmbeddingProbe;
  assert.equal(failure.host, success.host);
  assert.equal(failure.model, success.model);
  assert.equal(failure.code, "smoke_failed");
  assert.match(failure.detail, /Embedding probe failed/u);
  assert.equal(failure.dimensions, undefined);

  await plugin.refreshLocalAiCatalog();
  assert.equal(plugin.localAiEmbeddingProbe, null, "a catalog refresh releases the obsolete probe failure");
  for (const reason of ["host", "embedding-model", "retrieval"]) {
    plugin.localAiEmbeddingProbe = success;
    plugin.invalidateLocalAiState(reason);
    assert.equal(plugin.localAiEmbeddingProbe, null, reason);
  }
});

test("catalog refresh invalidates a verified embedding probe when its model revision changes or is unknown", async () => {
  const { plugin } = localSetupHarness({ name: "bge-m3", digest: "sha256:tested", capabilities: ["embedding"] });
  plugin.ollamaLocalClient.embed = async () => ({ latencyMs: 13, vectorCount: 2, dimensions: 3 });
  await plugin.testLocalEmbeddings();
  const verified = plugin.localAiEmbeddingProbe;
  assert.equal(verified.revision, "sha256:tested");

  plugin.ollamaLocalClient.tags = async () => [buildModelEntry({
    name: "bge-m3",
    digest: "sha256:replaced",
    capabilities: ["embedding"],
  })];
  await plugin.refreshLocalAiCatalog();
  assert.equal(plugin.localAiEmbeddingProbe, null);

  plugin.localAiEmbeddingProbe = verified;
  plugin.ollamaLocalClient.tags = async () => [buildModelEntry({ name: "bge-m3", capabilities: ["embedding"] })];
  await plugin.refreshLocalAiCatalog();
  assert.equal(plugin.localAiEmbeddingProbe, null);
});

test("Use keyword search by default persists the retrieval choice once and leaves an already-keyword setup unchanged", async () => {
  const plugin = mainHarness(["useSparseRetrieval"]);
  const calls: string[] = [];
  plugin.settings.hybridRetrievalEnabled = true;
  plugin.invalidateLocalAiState = (reason: string) => { calls.push(`invalidate:${reason}`); };
  plugin.saveSettings = async () => { calls.push("save"); };
  plugin.refreshHomeViews = () => { calls.push("refresh"); };

  assert.equal(await plugin.useSparseRetrieval(), true);
  assert.equal(plugin.settings.hybridRetrievalEnabled, false);
  assert.deepEqual(calls, ["invalidate:retrieval", "save", "refresh"]);
  assert.match(plugin.feedback.at(-1) ?? "", /Keyword search selected/u);

  assert.equal(await plugin.useSparseRetrieval(), false);
  assert.deepEqual(calls, ["invalidate:retrieval", "save", "refresh"]);
  assert.equal(plugin.notices.at(-1), "Keyword search is already selected.");
});

test("Use keyword search by default cannot invalidate an in-flight AI setup action", async () => {
  const plugin = mainHarness(["useSparseRetrieval"]);
  const calls: string[] = [];
  plugin.settings.hybridRetrievalEnabled = true;
  plugin.hostedCredentialMutation = Symbol("saving-key");
  plugin.invalidateLocalAiState = (reason: string) => { calls.push(`invalidate:${reason}`); };
  plugin.saveSettings = async () => { calls.push("save"); };
  plugin.refreshHomeViews = () => { calls.push("refresh"); };

  assert.equal(await plugin.useSparseRetrieval(), false);

  assert.equal(plugin.settings.hybridRetrievalEnabled, true);
  assert.deepEqual(calls, []);
  assert.match(plugin.notices.at(-1) ?? "", /Another AI setup action is already running/u);
  assert.match(
    readMethod("src/main.ts", "renderRetrievalDiagnostics"),
    /useSparseRetrieval\(\)\.then\(\(selected\)\s*=>\s*\{\s*if \(selected && sparse\.isConnected\)/su,
    "the warning button must claim success only when the persisted action returns true",
  );
});

test("invalid hosted credentials retain an actionable runtime state", async () => {
  const plugin = mainHarness();
  plugin.omdBridge = {
    hostedCredentialState: async () => {
      throw new Error("OpenAI rejected the developer API key. Replace it in Settings → OMD Home → AI answers, then check setup again.");
    },
  };

  await plugin.ensureHostedCredentialState("openai");

  assert.equal(plugin.hostedAiState.code, "credentials_invalid");
  assert.match(plugin.hostedAiState.detail, /rejected the developer API key/iu);
});

test("Open retrieval settings uses feature-detected navigation and falls back to manual guidance", async () => {
  const runtime = globalThis as typeof globalThis & { window?: unknown };
  const previousWindow = runtime.window;
  Object.defineProperty(runtime, "window", {
    value: { setTimeout },
    configurable: true,
    writable: true,
  });
  try {
    const plugin = mainHarness(["openRetrievalSettings"]);
    const calls: string[] = [];
    plugin.manifest = { id: "omd-home" };
    plugin.settingTab = { showRetrievalSettings: () => { calls.push("show-retrieval"); } };
    plugin.app = { setting: {
      open: () => { calls.push("open"); },
      openTabById: (id: string) => { calls.push(`tab:${id}`); },
    } };
    plugin.openRetrievalSettings();
    await new Promise<void>((resolvePromise) => setTimeout(resolvePromise, 0));
    assert.deepEqual(calls, ["open", "tab:omd-home", "show-retrieval"]);

    const unavailable = mainHarness(["openRetrievalSettings"]);
    unavailable.app = { setting: { open: () => {} } };
    unavailable.settingTab = {};
    unavailable.openRetrievalSettings();
    assert.equal(unavailable.notices.at(-1), "Open settings → OMD Home → advanced AI controls → vault retrieval.");

    const failed = mainHarness(["openRetrievalSettings"]);
    failed.manifest = { id: "omd-home" };
    failed.settingTab = { showRetrievalSettings() {} };
    failed.app = { setting: {
      open: () => { throw new Error("Settings unavailable"); },
      openTabById() {},
    } };
    failed.openRetrievalSettings();
    assert.equal(failed.notices.at(-1), "Open settings → OMD Home → advanced AI controls → vault retrieval.");
  } finally {
    if (previousWindow === undefined) Reflect.deleteProperty(runtime, "window");
    else Object.defineProperty(runtime, "window", { value: previousWindow, configurable: true, writable: true });
  }
});

test("hosted disclosure preflight fails closed when legacy OMD omits the contract", () => {
  const plugin = mainHarness();
  plugin.enrichmentCapability = {
    status: "ready",
    message: "Legacy OMD is otherwise ready.",
    capabilities: { enrich_note: { supported: true, schema_versions: [1] } },
  };

  assert.throws(
    () => plugin.assertHostedAiDisclosureReady("openai"),
    (error: unknown) => error instanceof LocalAiError
      && error.code === "disclosure_unavailable"
      && /No vault evidence was sent/iu.test(error.message)
      && /Update OMD/iu.test(error.message),
  );
});

test("hosted disclosure preflight rejects a cached review after its expiry date", () => {
  const plugin = mainHarness();
  plugin.enrichmentCapability.capabilities.hosted_ai_disclosure.providers.openai.expires_on = "2000-01-01";

  assert.throws(
    () => plugin.assertHostedAiDisclosureReady("openai"),
    (error: unknown) => error instanceof LocalAiError
      && error.code === "disclosure_unavailable"
      && /review has expired/iu.test(error.message)
      && /No vault evidence was sent/iu.test(error.message),
  );
});

test("hosted preview stops before credentials and local retrieval when disclosure is unavailable", async () => {
  const plugin = mainHarness(["previewCloudAnswer"], {
    DEFAULT_SETTINGS: { ollamaHost: "http://localhost:11434" },
    normalizeLocalOllamaHost,
  });
  const calls: string[] = [];
  Object.assign(plugin.settings, {
    aiProvider: "deepseek",
    aiModel: "deepseek-flash",
    aiModels: { deepseek: "deepseek-flash" },
    ollamaHost: "http://localhost:11434",
  });
  plugin.hostedAiState = {
    provider: "deepseek",
    checkedModel: "deepseek-flash",
    checkedAnswerCompatibility: "supported",
    checkedAnswerContract: "strict_json_schema",
    code: "ready",
    activeAction: "",
    models: [{ name: "deepseek-flash" }],
  };
  const disclosure = plugin.enrichmentCapability.capabilities.hosted_ai_disclosure;
  disclosure.providers.deepseek = {
    ...disclosure.providers.deepseek,
    status: "unavailable",
    code: "disclosure_unavailable",
    reason: "unverified",
  };
  plugin.currentLocalAiHost = () => null;
  plugin.qaRetrievalOptions = () => ({ hybridRetrievalEnabled: false, embeddingModel: "", semanticRerankEnabled: false });
  plugin.prepareQaRetrieval = async () => {
    calls.push("retrieval");
    return { options: plugin.qaRetrievalOptions(), warning: null, warningModel: null };
  };
  plugin.omdBridge = {
    hostedCredentialState: async () => { calls.push("credential"); return credential; },
    previewAi: async () => { calls.push("preview"); return {}; },
  };

  await assert.rejects(
    plugin.previewCloudAnswer("What is in my vault?", "deepseek", "deepseek-flash"),
    (error: unknown) => error instanceof LocalAiError
      && error.code === "disclosure_unavailable"
      && /No vault evidence was sent/iu.test(error.message),
  );
  assert.deepEqual(calls, []);
});

test("hosted setup uses the same disclosure preflight before provider model checks", async () => {
  const plugin = mainHarness();
  const calls: string[] = [];
  Object.assign(plugin.settings, {
    aiProvider: "deepseek",
    aiModel: "deepseek-flash",
    aiModels: { deepseek: "deepseek-flash" },
  });
  const disclosure = plugin.enrichmentCapability.capabilities.hosted_ai_disclosure;
  disclosure.providers.deepseek = {
    ...disclosure.providers.deepseek,
    status: "unavailable",
    code: "disclosure_unavailable",
    reason: "expired",
  };
  plugin.omdBridge = {
    discoverProviderModels: async () => { calls.push("catalog"); return {}; },
    checkProviderModel: async () => { calls.push("model"); return {}; },
  };

  assert.equal(await plugin.checkHostedAiConnection(), false);
  assert.deepEqual(calls, []);
  assert.equal(plugin.hostedAiState.code, "disclosure_unavailable");
  assert.match(plugin.hostedAiState.detail, /No vault evidence was sent/iu);
});

test("hosted setup force-refreshes cached disclosure before provider model checks", async () => {
  const plugin = mainHarness();
  const calls: string[] = [];
  Object.assign(plugin.settings, {
    aiProvider: "deepseek",
    aiModel: "deepseek-flash",
    aiModels: { deepseek: "deepseek-flash" },
  });
  plugin.requireReadyOmdExecutable = async (forceRefresh = false) => {
    assert.equal(forceRefresh, true);
    const disclosure = plugin.enrichmentCapability.capabilities.hosted_ai_disclosure;
    disclosure.providers.deepseek = {
      ...disclosure.providers.deepseek,
      status: "unavailable",
      code: "disclosure_unavailable",
      reason: "unverified",
    };
    return "/Applications/OMD/bin/omd";
  };
  plugin.omdBridge = {
    discoverProviderModels: async () => { calls.push("catalog"); return {}; },
    checkProviderModel: async () => { calls.push("model"); return {}; },
  };

  assert.equal(await plugin.checkHostedAiConnection(), false);
  assert.deepEqual(calls, []);
  assert.equal(plugin.hostedAiState.code, "disclosure_unavailable");
});

test("hosted Ask force-refreshes OMD capabilities before opening a cloud preview", async () => {
  const plugin = mainHarness(["askOmd"], { cloudAnswerPermissionEnabled: () => true });
  let forceRefresh: boolean | undefined;
  let previewCalls = 0;
  Object.assign(plugin.settings, {
    aiProvider: "deepseek",
    aiModel: "deepseek-flash",
    aiModels: { deepseek: "deepseek-flash" },
    hybridRetrievalEnabled: false,
  });
  plugin.requireReadyOmdExecutable = async (force = false) => {
    forceRefresh = force;
    throw new LocalAiError(
      "disclosure_unavailable",
      "The refreshed disclosure is unavailable. No vault evidence was sent.",
    );
  };
  plugin.previewCloudAnswer = async () => {
    previewCalls += 1;
    return {};
  };
  plugin.reportLocalAiWorkflowIssue = (error: Error) => { plugin.lastError = error.message; };
  const output = { hidden: true, empty() {}, createDiv() { return {}; } };

  await plugin.askOmd("What does the note say?", output);

  assert.equal(forceRefresh, true);
  assert.equal(previewCalls, 0);
  assert.match(plugin.lastError, /No vault evidence was sent/iu);
});

test("hosted preview checks credentials before model selection or vault retrieval", async () => {
  const plugin = mainHarness(["previewCloudAnswer"], {
    DEFAULT_SETTINGS: { ollamaHost: "http://localhost:11434" },
    LocalAiError,
    normalizeLocalOllamaHost,
  });
  const calls: string[] = [];
  Object.assign(plugin.settings, { aiProvider: "openai", aiModel: "", ollamaHost: "http://localhost:11434" });
  plugin.currentLocalAiHost = () => null;
  plugin.qaRetrievalOptions = () => ({
    hybridRetrievalEnabled: true,
    embeddingModel: "bge-m3",
    semanticRerankEnabled: false,
  });
  plugin.prepareQaRetrieval = async () => {
    calls.push("retrieval");
    return { options: plugin.qaRetrievalOptions(), warning: null };
  };
  plugin.omdBridge = {
    hostedCredentialState: async () => {
      calls.push("credential");
      return { ...credential, source: "missing" };
    },
    previewAi: async () => {
      calls.push("preview");
      return {};
    },
  };

  await assert.rejects(
    plugin.previewCloudAnswer("What is in my vault?", "openai", ""),
    (error: unknown) => error instanceof LocalAiError && error.code === "credentials_missing",
  );
  assert.deepEqual(calls, ["credential"]);
});

test("hosted preview checks model selection only after credentials are available", async () => {
  const plugin = mainHarness(["previewCloudAnswer"], {
    DEFAULT_SETTINGS: { ollamaHost: "http://localhost:11434" },
    LocalAiError,
    normalizeLocalOllamaHost,
  });
  const calls: string[] = [];
  Object.assign(plugin.settings, { aiProvider: "openai", aiModel: "", ollamaHost: "http://localhost:11434" });
  plugin.currentLocalAiHost = () => null;
  plugin.qaRetrievalOptions = () => ({
    hybridRetrievalEnabled: true,
    embeddingModel: "bge-m3",
    semanticRerankEnabled: false,
  });
  plugin.prepareQaRetrieval = async () => {
    calls.push("retrieval");
    return { options: plugin.qaRetrievalOptions(), warning: null };
  };
  plugin.omdBridge = {
    hostedCredentialState: async () => {
      calls.push("credential");
      return credential;
    },
    previewAi: async () => {
      calls.push("preview");
      return {};
    },
  };

  await assert.rejects(
    plugin.previewCloudAnswer("What is in my vault?", "openai", ""),
    (error: unknown) => error instanceof LocalAiError && error.code === "selected_model_missing",
  );
  assert.deepEqual(calls, ["credential"]);
});

for (const model of ["gpt-4", "future-openai-model"]) {
  test(`hosted preview blocks ${model} before vault retrieval or generation`, async () => {
    const plugin = mainHarness(["previewCloudAnswer"], {
      DEFAULT_SETTINGS: { ollamaHost: "http://localhost:11434" },
      normalizeLocalOllamaHost,
    });
    const calls: string[] = [];
    Object.assign(plugin.settings, { aiProvider: "openai", aiModel: model, ollamaHost: "http://localhost:11434" });
    plugin.hostedAiState = {
      provider: "openai",
      checkedModel: model,
      checkedAnswerCompatibility: model === "gpt-4" ? "unsupported" : "unverified",
      checkedAnswerContract: null,
      code: "selected_model_incompatible",
      detail: `Backend rejected ${model} for the exact answer contract.`,
      activeAction: "",
      models: [{ name: "gpt-4o-mini" }, { name: "o3-mini" }, { name: model }],
    };
    plugin.currentLocalAiHost = () => null;
    plugin.qaRetrievalOptions = () => ({ hybridRetrievalEnabled: true, embeddingModel: "bge-m3", semanticRerankEnabled: false });
    plugin.prepareQaRetrieval = async () => {
      calls.push("retrieval");
      return { options: plugin.qaRetrievalOptions(), warning: null };
    };
    plugin.omdBridge = {
      hostedCredentialState: async () => { calls.push("credential"); return credential; },
      previewAi: async () => { calls.push("preview"); return {}; },
    };

    await assert.rejects(
      plugin.previewCloudAnswer("What is in my vault?", "openai", model),
      (error: unknown) => error instanceof LocalAiError
        && error.code === "selected_model_incompatible"
        && /Backend rejected/u.test(error.message),
    );
    assert.deepEqual(calls, ["credential"]);
  });
}

test("hosted preview requires Check setup for the exact verified OpenAI model", async () => {
  const plugin = mainHarness(["previewCloudAnswer"], {
    DEFAULT_SETTINGS: { ollamaHost: "http://localhost:11434" },
    normalizeLocalOllamaHost,
  });
  const calls: string[] = [];
  Object.assign(plugin.settings, { aiProvider: "openai", aiModel: "gpt-4o-mini", ollamaHost: "http://localhost:11434" });
  plugin.currentLocalAiHost = () => null;
  plugin.vaultPath = () => "/vault";
  plugin.qaRetrievalOptions = () => ({ hybridRetrievalEnabled: false, embeddingModel: "", semanticRerankEnabled: false });
  plugin.prepareQaRetrieval = async () => {
    calls.push("retrieval");
    return { options: plugin.qaRetrievalOptions(), warning: null, warningModel: null };
  };
  plugin.omdBridge = {
    hostedCredentialState: async () => { calls.push("credential"); return credential; },
    previewAi: async () => {
      calls.push("preview");
      return { preview: { destination_domain: "api.openai.com" } };
    },
  };

  await assert.rejects(
    plugin.previewCloudAnswer("What is in my vault?", "openai", "gpt-4o-mini"),
    (error: unknown) => error instanceof LocalAiError
      && error.code === "selected_model_incompatible"
      && /Run Check setup/iu.test(error.message),
  );
  assert.deepEqual(calls, ["credential"]);

  plugin.hostedAiState = {
    provider: "openai",
    checkedModel: "gpt-4o-mini",
    checkedAnswerCompatibility: "supported",
    checkedAnswerContract: null,
    code: "selected_model_incompatible",
    detail: "The backend response omitted the exact answer contract.",
    activeAction: "",
    models: [{ name: "gpt-4o-mini" }],
  };
  calls.length = 0;
  await assert.rejects(
    plugin.previewCloudAnswer("What is in my vault?", "openai", "gpt-4o-mini"),
    (error: unknown) => error instanceof LocalAiError
      && error.code === "selected_model_incompatible"
      && /omitted the exact answer contract/iu.test(error.message),
  );
  assert.deepEqual(calls, ["credential"]);

  plugin.hostedAiState = {
    provider: "openai",
    checkedModel: "gpt-4o-mini",
    checkedAnswerCompatibility: "supported",
    checkedAnswerContract: "strict_json_schema",
    code: "ready",
    activeAction: "",
    models: [{ name: "gpt-4o-mini" }],
  };
  calls.length = 0;
  await plugin.previewCloudAnswer("What is in my vault?", "openai", "gpt-4o-mini");
  assert.deepEqual(calls, ["credential", "retrieval", "preview"]);
});

for (const provider of ["ollama", "openai"] as const) {
  test(`${provider} answer stops before consent or generation when local retrieval finds no evidence`, async () => {
    let consentOpened = false;
    let executed = false;
    const plugin = mainHarness(["askOmd"], {
      cloudAnswerPermissionEnabled: () => true,
      CloudAnswerConsentModal: class {
        constructor() { consentOpened = true; }
      },
    });
    Object.assign(plugin.settings, {
      aiProvider: provider,
      aiModel: provider === "ollama" ? "qwen3:4b-instruct" : "o3-mini",
      hybridRetrievalEnabled: false,
    });
    plugin.previewLocalAnswer = async () => ({ preview: { evidence: [] }, retrieval: {} });
    plugin.previewCloudAnswer = async () => ({
      provider: "openai",
      model: "o3-mini",
      endpoint: "http://localhost:11434",
      preview: { evidence: [] },
      retrieval: {},
    });
    plugin.executeLocalAnswer = async () => { executed = true; return {}; };
    plugin.executeCloudAnswer = async () => { executed = true; return {}; };
    const messages: string[] = [];
    const output = {
      hidden: true,
      empty() { messages.length = 0; },
      createDiv(options: { text?: string }) { messages.push(options.text ?? ""); return {}; },
    };

    await plugin.askOmd("Question without matching notes", output);

    assert.equal(consentOpened, false);
    assert.equal(executed, false);
    assert.deepEqual(messages, ["No relevant vault evidence was found. No model request was sent."]);
  });
}

for (const [warning, model, expectedButtons] of [
  ["hybrid_retrieval_model_not_installed", "bge-m3", ["Copy install command", "Open retrieval settings", "Use keyword search by default"]],
  ["hybrid_retrieval_model_not_installed", "all-minilm:22m", ["Copy install command", "Open retrieval settings", "Use keyword search by default"]],
  ["hybrid_retrieval_daemon_unreachable", null, ["Open retrieval settings", "Use keyword search by default"]],
  ["hybrid_retrieval_model_unsupported", null, ["Open retrieval settings", "Use keyword search by default"]],
] as const) {
  test(`zero-evidence Ask preserves ${warning} recovery actions for ${model ?? "no model"}`, async () => {
    const plugin = mainHarness(["askOmd"]);
    Object.assign(plugin.settings, {
      aiProvider: "ollama",
      aiModel: "qwen3:4b-instruct",
      hybridRetrievalEnabled: true,
    });
    plugin.previewLocalAnswer = async () => ({
      preview: { evidence: [], warnings: [warning] },
      retrieval: { hybridRetrievalEnabled: false },
      embeddingFallbackModel: model,
      endpoint: "http://localhost:11434",
    });
    plugin.executeLocalAnswer = async () => assert.fail("No model request may run without evidence");

    const texts: string[] = [];
    const buttons: string[] = [];
    const element = (): Record<string, any> => ({
      isConnected: true,
      createDiv(options: { text?: string } = {}) {
        if (options.text) texts.push(options.text);
        return element();
      },
      createSpan(options: { text?: string } = {}) {
        if (options.text) texts.push(options.text);
        return element();
      },
      createEl(tag: string, options: { text?: string } = {}) {
        if (options.text) (tag === "button" ? buttons : texts).push(options.text);
        return { isConnected: true, disabled: false, addEventListener() {} };
      },
    });
    const output = Object.assign(element(), {
      hidden: true,
      empty() {
        texts.length = 0;
        buttons.length = 0;
      },
    });

    await plugin.askOmd("Question without matching notes", output);

    assert.match(texts.join(" "), /No relevant vault evidence was found/u);
    assert.match(texts.join(" "), warning === "hybrid_retrieval_model_not_installed"
      ? /not installed in Ollama/u
      : warning === "hybrid_retrieval_daemon_unreachable"
        ? /could not be reached/u
        : /does not support embeddings/u);
    assert.match(texts.join(" "), /This evidence check used keyword search only\./u);
    assert.doesNotMatch(texts.join(" "), /this answer used keyword search only/iu);
    assert.deepEqual(buttons, expectedButtons);
  });
}

test("embedding recovery displays the external install command before the copy action", () => {
  const plugin = mainHarness();
  plugin.settings.hybridRetrievalEnabled = true;
  const events: string[] = [];
  const element = (): Record<string, any> => ({
    isConnected: true,
    createDiv(options: { text?: string } = {}) {
      if (options.text) events.push(options.text);
      return element();
    },
    createSpan(options: { text?: string } = {}) {
      if (options.text) events.push(options.text);
      return element();
    },
    createEl(_tag: string, options: { text?: string } = {}) {
      if (options.text) events.push(options.text);
      return { isConnected: true, disabled: false, addEventListener() {} };
    },
  });

  plugin.renderRetrievalDiagnostics(
    element(),
    ["hybrid_retrieval_model_not_installed"],
    "bge-m3",
    "http://localhost:11434",
  );

  const disclosure = events.indexOf("OLLAMA_HOST='http://localhost:11434' ollama pull bge-m3");
  const install = events.indexOf("Copy install command");
  assert.ok(disclosure >= 0, events.join(" | "));
  assert.ok(install > disclosure, events.join(" | "));
  assert.ok(events.some((value) => /terminal/iu.test(value)), events.join(" | "));
});

for (const model of ["bge-m3", "all-minilm:22m"]) {
  test(`the external ${model} install command follows the warning endpoint and rechecks the route on click`, async () => {
    const host = "http://127.0.0.1:22434";
    const copied: string[] = [];
    const plugin = mainHarness(["currentLocalAiHost"], {
      normalizeLocalOllamaHost, localModelNamesMatch,
      navigator: { clipboard: { writeText: async (value: string) => { copied.push(value); } } },
    });
    Object.assign(plugin.settings, { embeddingModel: model, ollamaHost: host });
    plugin.ollamaLocalClient = new Proxy({}, { get: () => assert.fail("Copying must not call Ollama or install a model") });
    let settingsOpened = 0;
    plugin.openRetrievalSettings = () => { settingsOpened++; };
    let click!: () => void;
    const container = {
      createDiv() { return container; },
      createSpan() {},
      createEl(_tag: string, options: { text: string }) {
        return {
          isConnected: true,
          addEventListener(_event: string, listener: () => void) {
            if (options.text === "Copy install command") click = listener;
          },
        };
      },
    };

    plugin.renderRetrievalDiagnostics(container, ["hybrid_retrieval_model_not_installed"], model, host);
    click();
    await Promise.resolve();
    assert.deepEqual(copied, [embeddingModelPullCommand(model, host, false)]);
    assert.ok(copied[0].includes(host));
    plugin.settings.ollamaHost = "http://localhost:11434";
    click();
    plugin.settings.ollamaHost = host;
    plugin.settings.embeddingModel = "changed-model";
    click();
    assert.equal(copied.length, 1);
    assert.equal(settingsOpened, 2);
  });
}

test("retrieval diagnostics use answer wording after an answer exists", () => {
  const plugin = mainHarness();
  plugin.settings.hybridRetrievalEnabled = true;
  const texts: string[] = [];
  const element = (): Record<string, any> => ({
    isConnected: true,
    createDiv() { return element(); },
    createSpan(options: { text?: string } = {}) {
      if (options.text) texts.push(options.text);
      return element();
    },
    createEl() { return { isConnected: true, disabled: false, addEventListener() {} }; },
  });

  plugin.renderRetrievalDiagnostics(
    element(),
    ["hybrid_retrieval_daemon_unreachable"],
    null,
  );

  assert.match(texts.join(" "), /, so this answer used keyword search only\./u);
  assert.doesNotMatch(texts.join(" "), /evidence check/iu);
});

test("an already keyword-only setup does not offer a redundant retrieval switch", () => {
  const plugin = mainHarness();
  plugin.settings.hybridRetrievalEnabled = false;
  const buttons: string[] = [];
  const element = (): Record<string, any> => ({
    isConnected: true,
    createDiv() { return element(); },
    createSpan() { return element(); },
    createEl(_tag: string, options: { text?: string } = {}) {
      if (options.text) buttons.push(options.text);
      return { isConnected: true, disabled: false, addEventListener() {} };
    },
  });

  plugin.renderRetrievalDiagnostics(
    element(),
    ["hybrid_retrieval_daemon_unreachable"],
    null,
  );

  assert.deepEqual(buttons, ["Open retrieval settings"]);
});

for (const [code, warning] of [
  ["selected_model_missing", "hybrid_retrieval_model_not_installed"],
  ["daemon_unreachable", "hybrid_retrieval_daemon_unreachable"],
  ["selected_model_incompatible", "hybrid_retrieval_model_unsupported"],
] as const) {
  test(`hybrid retrieval classifies ${code} before falling back to sparse`, async () => {
    const plugin = loadMethods("src/main.ts", ["prepareQaRetrieval"], {
      LocalAiError,
      normalizeLocalOllamaHost,
    });
    plugin.settings = { ollamaHost: "http://localhost:11434" };
    plugin.qaRetrievalOptions = () => ({
      hybridRetrievalEnabled: true,
      embeddingModel: "bge-m3",
      embeddingModelRevision: "sha256:saved",
      semanticRerankEnabled: true,
    });
    plugin.ollamaLocalClient = {
      status: async () => { throw new LocalAiError(code, `Injected ${code}`); },
    };

    const prepared = await plugin.prepareQaRetrieval();
    assert.equal(prepared.warning, warning);
    assert.deepEqual(prepared.options, {
      hybridRetrievalEnabled: false,
      embeddingModel: "bge-m3",
      embeddingModelRevision: undefined,
      semanticRerankEnabled: false,
    });
  });
}

for (const [stage, injectedCode] of [
  ["catalog", "provider_catalog_unavailable"],
  ["model inspection", "model_unavailable"],
] as const) {
  test(`hybrid retrieval reports a setup-check failure when reachable Ollama ${stage} fails`, async () => {
    const plugin = loadMethods("src/main.ts", ["prepareQaRetrieval"], {
      LocalAiError,
      buildModelEntry,
      deriveLocalAiDaemonCode,
      describeDaemonReadiness,
      localModelNamesMatch,
      mergeInspectedModelEntry,
      modelIsCloudBacked,
      modelSupportsEmbedding,
      normalizeLocalOllamaHost,
    });
    plugin.settings = { ollamaHost: "http://localhost:11434" };
    plugin.qaRetrievalOptions = () => ({
      hybridRetrievalEnabled: true,
      embeddingModel: "bge-m3",
      embeddingModelRevision: "sha256:saved",
      semanticRerankEnabled: true,
    });
    plugin.ollamaLocalClient = {
      status: async () => ({ cloud: { disabled: true } }),
      tags: async () => {
        if (stage === "catalog") throw new LocalAiError(injectedCode, `Injected ${injectedCode}`);
        return [buildModelEntry({ name: "bge-m3", capabilities: ["embedding"] })];
      },
    };
    plugin.safeShowModel = async () => {
      throw new LocalAiError(injectedCode, `Injected ${injectedCode}`);
    };

    const prepared = await plugin.prepareQaRetrieval();
    assert.equal(prepared.warning, "hybrid_retrieval_check_failed");
    assert.equal(prepared.options.hybridRetrievalEnabled, false);
    assert.equal(prepared.options.semanticRerankEnabled, false);
  });
}

test("failed OMD hydration records one attempt and Check setup explicitly retries", async () => {
  const plugin = mainHarness();
  let attempts = 0;
  plugin.requireReadyOmdExecutable = async () => {
    attempts += 1;
    if (attempts === 1) throw new Error("OMD executable not found");
    return "/Applications/OMD/bin/omd";
  };
  plugin.omdBridge = {
    discoverProviderModels: async () => ({ models: ["test-model"], credential, destinationDomain: "api.openai.com" }),
  };
  await plugin.ensureHostedCredentialState("openai");
  assert.equal(plugin.hostedAiState.provider, "openai");
  assert.equal(typeof plugin.hostedAiState.checkedAt, "number");
  assert.match(plugin.hostedAiState.detail, /OMD executable not found.+Check setup to retry/u);
  await plugin.ensureHostedCredentialState("openai");
  assert.equal(attempts, 1, "a re-render must not retry failed automatic hydration");
  await plugin.checkHostedAiConnection();
  assert.equal(attempts, 2);
  assert.equal(plugin.hostedAiState.credential, credential);
  assert.equal(plugin.hostedAiState.code, "selected_model_missing");
  assert.equal(plugin.hostedAiState.activeAction, "");
});

test("hosted setup rejects an unexpected provider destination before checking a model", async () => {
  const plugin = mainHarness([], { LocalAiError });
  let modelChecks = 0;
  let catalogChecks = 0;
  Object.assign(plugin.settings, {
    aiProvider: "openai",
    aiModel: "test-model",
    aiModels: { openai: "test-model" },
  });
  plugin.omdBridge = {
    discoverProviderModels: async () => {
      catalogChecks += 1;
      throw new Error("Selected-model setup must use the combined model check");
    },
    checkProviderModel: async () => {
      modelChecks += 1;
      return {
        model: "test-model",
        available: true,
        answerCompatibility: "supported",
        answerCompatibilityReason: "The exact model contract was checked.",
        answerContract: "strict_json_schema",
        models: ["test-model"],
        alternativeModels: [],
        credential,
        destinationDomain: "unexpected.example",
      };
    },
  };

  assert.equal(await plugin.checkHostedAiConnection(), false);
  assert.equal(modelChecks, 1);
  assert.equal(catalogChecks, 0);
  assert.equal(plugin.hostedAiState.code, "provider_destination_mismatch");
  assert.match(plugin.hostedAiState.detail, /unexpected request destination/iu);
});

for (const [model, expectedStatus] of [["gpt-4", "unsupported"], ["future-openai-model", "unverified"]] as const) {
  test(`hosted setup keeps an available but ${expectedStatus} OpenAI model incompatible`, async () => {
    const plugin = mainHarness();
    Object.assign(plugin.settings, {
      aiProvider: "openai",
      aiModel: model,
      aiModels: { openai: model },
    });
    plugin.omdBridge = {
      discoverProviderModels: async () => ({
        models: [model, "gpt-4o-mini", "o3-mini"],
        credential,
        destinationDomain: "api.openai.com",
      }),
      checkProviderModel: async () => ({
        model,
        available: true,
        answerCompatibility: expectedStatus,
        answerCompatibilityReason: `${model} failed the exact backend answer contract check.`,
        answerContract: null,
        models: [model, "gpt-4o-mini", "o3-mini"],
        alternativeModels: [],
        credential,
        destinationDomain: "api.openai.com",
      }),
    };

    assert.equal(await plugin.checkHostedAiConnection(), false);
    assert.equal(plugin.hostedAiState.code, "selected_model_incompatible");
    assert.equal(plugin.hostedAiState.checkedAnswerCompatibility, expectedStatus);
    assert.match(plugin.hostedAiState.detail, /exact backend answer contract/iu);
    assert.equal(plugin.hostedAiState.models.find((entry: Harness) => entry.name === model).supportsCompletion, false);
    assert.equal(plugin.hostedAiState.models.find((entry: Harness) => entry.name === "gpt-4o-mini").answerCompatibility, undefined);
    assert.equal(plugin.settings.aiModels.openai, model, "Check setup must not switch the selected model");
  });
}

test("hosted setup trusts the exact backend compatibility result for GPT-4.1", async () => {
  const plugin = mainHarness();
  let catalogCalls = 0;
  let modelCheckCalls = 0;
  Object.assign(plugin.settings, {
    aiProvider: "openai",
    aiModel: "gpt-4.1",
    aiModels: { openai: "gpt-4.1" },
  });
  plugin.omdBridge = {
    discoverProviderModels: async () => {
      catalogCalls += 1;
      throw new Error("Selected-model setup must not repeat catalog discovery");
    },
    checkProviderModel: async () => {
      modelCheckCalls += 1;
      return {
        model: "gpt-4.1",
        available: true,
        answerCompatibility: "supported",
        answerCompatibilityReason: "gpt-4.1 supports the OpenAI JSON schema answer contract.",
        answerContract: "strict_json_schema",
        models: ["gpt-4", "gpt-4.1"],
        alternativeModels: [],
        credential,
        destinationDomain: "api.openai.com",
      };
    },
  };

  assert.equal(await plugin.checkHostedAiConnection(), true);
  assert.equal(catalogCalls, 0);
  assert.equal(modelCheckCalls, 1);
  assert.equal(plugin.hostedAiState.code, "ready");
  assert.equal(plugin.hostedAiState.checkedModel, "gpt-4.1");
  assert.equal(plugin.hostedAiState.checkedAnswerCompatibility, "supported");
  assert.equal(plugin.hostedAiState.checkedAnswerContract, "strict_json_schema");
  assert.match(plugin.hostedAiState.detail, /OpenAI JSON schema answer contract/iu);
  assert.equal(plugin.settings.aiModels.openai, "gpt-4.1");
});

test("hosted setup rejects a supported result without an explicit answer contract", async () => {
  const plugin = mainHarness();
  Object.assign(plugin.settings, {
    aiProvider: "openai",
    aiModel: "gpt-4.1",
    aiModels: { openai: "gpt-4.1" },
  });
  plugin.omdBridge = {
    discoverProviderModels: async () => ({
      models: ["gpt-4.1"],
      credential,
      destinationDomain: "api.openai.com",
    }),
    checkProviderModel: async () => ({
      model: "gpt-4.1",
      available: true,
      answerCompatibility: "supported",
      answerCompatibilityReason: "The backend marked gpt-4.1 compatible.",
      answerContract: null,
      models: ["gpt-4.1"],
      alternativeModels: [],
      credential,
      destinationDomain: "api.openai.com",
    }),
  };

  assert.equal(await plugin.checkHostedAiConnection(), false);
  assert.equal(plugin.hostedAiState.code, "selected_model_incompatible");
  assert.match(plugin.hostedAiState.detail, /did not identify the answer contract/iu);
  assert.equal(plugin.hostedAiState.models[0].supportsCompletion, false);
});

test("failed credential bridge hydration remains attempted until explicitly forced", async () => {
  const plugin = mainHarness();
  let attempts = 0;
  plugin.omdBridge = { hostedCredentialState: async () => {
    attempts += 1;
    if (attempts === 1) throw new Error("Keychain lookup failed");
    return credential;
  } };
  await plugin.ensureHostedCredentialState("openai");
  await plugin.ensureHostedCredentialState("openai");
  assert.equal(attempts, 1);
  assert.equal(plugin.hostedAiState.code, "credentials_missing");
  await plugin.ensureHostedCredentialState("openai", true);
  assert.equal(attempts, 2);
  assert.equal(plugin.hostedAiState.credential, credential);
});

test("credential hydration restarts after switching away from and back to the same provider", async () => {
  const plugin = mainHarness();
  const firstCredential = deferred<unknown>();
  const enteredFirst = deferred<void>();
  let attempts = 0;
  plugin.omdBridge = { hostedCredentialState: async () => {
    attempts += 1;
    if (attempts === 1) {
      enteredFirst.resolve();
      return await firstCredential.promise;
    }
    return credential;
  } };

  const first = plugin.ensureHostedCredentialState("openai");
  await enteredFirst.promise;
  plugin.settings.aiProvider = "ollama";
  plugin.localAiActionToken += 1;
  plugin.syncHostedAiState("");
  plugin.settings.aiProvider = "openai";
  plugin.localAiActionToken += 1;
  plugin.syncHostedAiState("");

  await plugin.ensureHostedCredentialState("openai");
  firstCredential.resolve({ ...credential, source: "missing" });
  await first;

  assert.equal(attempts, 2);
  assert.equal(plugin.hostedAiState.credential, credential);
});

test("an aborted OMD search forwards cancellation and stays silent", async () => {
  const plugin = mainHarness(["searchWithOmd"]);
  const entered = deferred<void>();
  const pending = deferred<void>();
  const controller = new AbortController();
  let receivedSignal: AbortSignal | undefined;
  plugin.vaultPath = () => "/vault";
  plugin.omdBridge = {
    async search(_vault: string, _query: string, signal?: AbortSignal) {
      receivedSignal = signal;
      entered.resolve();
      await pending.promise;
      signal?.throwIfAborted();
      return [];
    },
  };
  const output = { empty() {}, hidden: false, createDiv() {} };

  const searching = plugin.searchWithOmd("missing note", output, controller.signal);
  await entered.promise;
  controller.abort();
  pending.resolve();
  await searching;

  assert.equal(receivedSignal, controller.signal);
  assert.deepEqual(plugin.notices, []);
});

for (const action of ["checkHostedAiConnection", "saveHostedApiKey", "deleteHostedApiKey"]) {
  for (const staleBy of ["provider", "token", "unload"]) {
    for (const fails of [false, true]) {
      test(`${action} ignores ${fails ? "failure" : "success"} after ${staleBy} changes`, async () => {
        const plugin = mainHarness();
        const pendingBridge = deferred<unknown>();
        const enteredBridge = deferred<void>();
        const bridgeCall = () => { enteredBridge.resolve(); return pendingBridge.promise; };
        plugin.omdBridge = {
          discoverProviderModels: bridgeCall,
          storeHostedApiKey: bridgeCall,
          deleteHostedApiKey: bridgeCall,
        };
        const pending = plugin[action]("typed-key");
        await enteredBridge.promise;
        if (staleBy === "provider") plugin.settings.aiProvider = "anthropic";
        if (staleBy === "token") plugin.localAiActionToken += 1;
        if (staleBy === "unload") plugin.unloaded = true;
        plugin.syncHostedAiState("");
        const state = plugin.hostedAiState;
        const feedback = [...plugin.feedback];
        if (fails) pendingBridge.reject(new Error("Late provider failure"));
        else pendingBridge.resolve(action === "checkHostedAiConnection"
          ? { models: ["late-model"], credential, destinationDomain: "api.openai.com" }
          : credential);
        await pending;
        assert.equal(plugin.hostedAiState, state);
        assert.deepEqual(plugin.feedback, feedback);
        assert.deepEqual(plugin.issues, []);
        assert.deepEqual(plugin.notices, []);
      });
    }
  }

  test(`${action} ignores an aborted bridge result`, async () => {
    const plugin = mainHarness();
    const abort = () => { throw new DOMException("Cancelled", "AbortError"); };
    plugin.omdBridge = { discoverProviderModels: abort, storeHostedApiKey: abort, deleteHostedApiKey: abort };
    await plugin[action]("typed-key");
    assert.equal(plugin.hostedAiState.code, "unchecked");
    assert.equal(plugin.hostedAiState.activeAction, "");
    assert.deepEqual(plugin.issues, []);
    assert.deepEqual(plugin.notices, []);
    assert.equal(plugin.feedback.length, 1, "aborted results must not publish failure feedback");
  });
}

test("credential hydration cannot overwrite a newer save action", async () => {
  const plugin = mainHarness();
  const pendingCredential = deferred<unknown>();
  const entered = deferred<void>();
  plugin.omdBridge = {
    hostedCredentialState: () => { entered.resolve(); return pendingCredential.promise; },
    storeHostedApiKey: async (_provider: string, key: string) => { assert.equal(key, "typed-key"); return credential; },
  };
  const hydration = plugin.ensureHostedCredentialState("openai");
  await entered.promise;
  assert.equal(await plugin.saveHostedApiKey("typed-key"), true);
  const saved = plugin.hostedAiState;
  pendingCredential.resolve({ ...credential, source: "missing" });
  await hydration;
  assert.equal(plugin.hostedAiState, saved);
});

test("provider or model invalidation aborts a live hosted keychain mutation", async () => {
  const plugin = mainHarness(["invalidateLocalAiState", "cancelLocalAiRequests"]);
  plugin.currentLocalAiHost = () => null;
  plugin.syncLocalAiState = () => {};
  plugin.localAiSummaries = new Map();
  const entered = deferred<void>();
  let signal: AbortSignal | undefined;
  plugin.omdBridge = {
    storeHostedApiKey: async (_provider: string, _key: string, receivedSignal: AbortSignal) => {
      signal = receivedSignal;
      entered.resolve();
      await new Promise<void>((_resolve, reject) => receivedSignal.addEventListener(
        "abort",
        () => reject(new DOMException("Cancelled", "AbortError")),
        { once: true },
      ));
      return credential;
    },
  };
  const pending = plugin.saveHostedApiKey("typed-key");
  await entered.promise;
  plugin.invalidateLocalAiState("provider");
  assert.equal(signal?.aborted, true);
  assert.equal(await pending, false);
  assert.equal(plugin.hostedAiState.activeAction, "");
});

test("cancelled hosted credential mutation drains before another setup action starts", async () => {
  const plugin = mainHarness(["invalidateLocalAiState", "cancelLocalAiRequests"]);
  plugin.currentLocalAiHost = () => null;
  plugin.syncLocalAiState = () => {};
  plugin.localAiSummaries = new Map();
  const firstSave = deferred<typeof credential>();
  const saveEntered = deferred<void>();
  let saveCalls = 0;
  let deleteCalls = 0;
  let checkCalls = 0;
  let firstSignal: AbortSignal | undefined;
  plugin.omdBridge = {
    storeHostedApiKey: async (_provider: string, _key: string, signal: AbortSignal) => {
      saveCalls += 1;
      if (saveCalls === 1) {
        firstSignal = signal;
        saveEntered.resolve();
        return await firstSave.promise;
      }
      return credential;
    },
    deleteHostedApiKey: async () => {
      deleteCalls += 1;
      return { ...credential, source: "missing" };
    },
    discoverProviderModels: async () => {
      checkCalls += 1;
      return { models: ["test-model"], credential, destinationDomain: "api.openai.com" };
    },
  };

  const pending = plugin.saveHostedApiKey("first-key");
  await saveEntered.promise;
  plugin.invalidateLocalAiState("answer-model");
  assert.equal(firstSignal?.aborted, true);

  await plugin.deleteHostedApiKey();
  assert.equal(await plugin.saveHostedApiKey("blocked-key"), false);
  assert.equal(await plugin.checkHostedAiConnection(), false);
  assert.equal(saveCalls, 1, "a second save must not enter the Keychain bridge while the cancelled save drains");
  assert.equal(deleteCalls, 0, "delete must not enter the Keychain bridge while the cancelled save drains");
  assert.equal(checkCalls, 0, "Check setup must not read stale credentials while the cancelled save drains");

  firstSave.resolve(credential);
  assert.equal(await pending, false);
  assert.equal(await plugin.saveHostedApiKey("after-drain"), true);
  await plugin.deleteHostedApiKey();
  assert.equal(saveCalls, 2);
  assert.equal(deleteCalls, 1);
  await plugin.checkHostedAiConnection();
  assert.equal(checkCalls, 1, "non-mutation setup resumes after the credential drain finishes");
});

test("hosted setup refreshes Home at action boundaries", () => {
  const plugin = mainHarness();
  let refreshes = 0;
  plugin.refreshHomeViews = () => { refreshes += 1; };
  const token = plugin.beginHostedAiAction("save-key");
  plugin.finishHostedAiAction(token, "openai");
  assert.equal(refreshes, 2);
});

test("hosted credential drain completion refreshes Home exactly once", () => {
  const plugin = mainHarness();
  let refreshes = 0;
  plugin.refreshHomeViews = () => { refreshes += 1; };
  const mutation = plugin.beginHostedCredentialMutation();
  assert.equal(plugin.aiSetupBusy(), true);

  plugin.finishHostedCredentialMutation(mutation);
  assert.equal(plugin.aiSetupBusy(), false);
  assert.equal(refreshes, 1);

  plugin.finishHostedCredentialMutation(mutation);
  assert.equal(refreshes, 1, "a stale owner must not publish another completion refresh");
});

test("starting a hosted credential mutation aborts an active cloud preview before consent or provider execution", async () => {
  const previewEntered = deferred<void>();
  let consentOpened = false;
  let executeCalls = 0;
  const plugin = mainHarness(["askOmd", "previewCloudAnswer", "executeCloudAnswer"], {
    DEFAULT_SETTINGS: { ollamaHost: "http://localhost:11434" },
    cloudAnswerPermissionEnabled: () => true,
    normalizeLocalOllamaHost,
    CloudAnswerConsentModal: class {
      constructor() { consentOpened = true; }
    },
  });
  Object.assign(plugin.settings, {
    aiProvider: "openai",
    aiModel: "o3-mini",
    aiModels: { openai: "o3-mini" },
    hybridRetrievalEnabled: false,
    ollamaHost: "http://localhost:11434",
  });
  plugin.hostedAiState = {
    provider: "openai",
    checkedModel: "o3-mini",
    checkedAnswerCompatibility: "supported",
    checkedAnswerContract: "strict_json_schema",
    code: "ready",
    activeAction: "",
    models: [{ name: "o3-mini" }],
    credential,
    destinationDomain: "api.openai.com",
  };
  plugin.currentLocalAiHost = () => null;
  plugin.qaRetrievalOptions = () => ({ hybridRetrievalEnabled: false });
  plugin.prepareQaRetrieval = async () => ({
    options: { hybridRetrievalEnabled: false },
    warning: null,
    warningModel: null,
  });
  plugin.omdBridge = {
    hostedCredentialState: async () => credential,
    previewAi: async (
      _vault: string,
      _query: string,
      _provider: string,
      _model: string,
      _endpoint: string,
      _retrieval: unknown,
      signal: AbortSignal,
    ) => {
      previewEntered.resolve();
      return await new Promise((_resolve, reject) => signal.addEventListener(
        "abort",
        () => reject(new DOMException("Credential changed", "AbortError")),
        { once: true },
      ));
    },
    executeAi: async () => {
      executeCalls += 1;
      return {};
    },
  };
  plugin.vaultPath = () => "/test-vault";
  const output = { hidden: false, empty() {}, createDiv() { return {}; } };

  const asking = plugin.askOmd("Summarise the note", output);
  await previewEntered.promise;
  plugin.beginHostedCredentialMutation();
  await asking;

  assert.equal(consentOpened, false);
  assert.equal(executeCalls, 0);
  assert.deepEqual(plugin.issues, []);
});

test("cloud provider execution cannot start while a hosted credential mutation is pending", async () => {
  let executeCalls = 0;
  const plugin = mainHarness(["executeCloudAnswer"]);
  plugin.hostedCredentialMutation = Symbol("replacing-key");
  plugin.omdBridge = {
    executeAi: async () => {
      executeCalls += 1;
      return {};
    },
  };
  plugin.vaultPath = () => "/test-vault";

  await assert.rejects(
    plugin.executeCloudAnswer("Question", {
      provider: "openai",
      model: "o3-mini",
      endpoint: "http://localhost:11434",
      preview: { consent_grant: "grant", warnings: [] },
      retrieval: { hybridRetrievalEnabled: false },
      embeddingFallbackModel: null,
    }),
    { name: "AbortError" },
  );
  assert.equal(executeCalls, 0);
});

test("a cloud-consent generation rejects an away-and-back route before any send", () => {
  const plugin = mainHarness([], {
    LocalAiError: class LocalAiError extends Error {
      constructor(_code: string, detail: string) { super(detail); }
    },
  });
  let previewChecks = 0;
  plugin.assertCloudPreviewStillCurrent = () => { previewChecks += 1; };
  const modal = { closed: 0, close() { this.closed += 1; } };
  plugin.cloudAnswerConsentModals.add(modal);
  const generation = plugin.cloudAnswerConsentGeneration;
  plugin.invalidateCloudAnswerConsent(); // provider changed away
  plugin.invalidateCloudAnswerConsent(); // and back to the same route
  assert.equal(modal.closed, 1);
  assert.throws(
    () => plugin.assertCloudConsentStillCurrent({ provider: "openai", model: "gpt-test", endpoint: "http://localhost:11434" }, generation),
    /settings changed after preview/u,
  );
  assert.equal(previewChecks, 0, "stale consent must be rejected before a cloud send can start");
  assert.match(readMethod("src/main.ts", "askOmd"), /assertCloudConsentStillCurrent\(preview, consentGeneration\)[\s\S]*executeCloudAnswer/u);
});

test("shared setup publishes the verified executable and capture probes it before other candidates", async () => {
  const verified = "/Applications/OMD/bin/omd";
  let checks = 0;
  const preferred: Array<string | undefined> = [];
  const plugin = loadMethods("src/main.ts", ["runOmdCapabilityCheck", "resolvedOmdExecutable", "requireCaptureOmdExecutable"], {
    discoverOmdExecutable: async (
      _saved: string,
      _options: unknown,
      validate: (path: string) => Promise<unknown>,
      _resolve: unknown,
      preferredExecutable?: string,
    ) => {
      preferred.push(preferredExecutable);
      const executable = preferredExecutable || verified;
      checks += 1;
      await validate(executable);
      return { executable, mode: "automatic" };
    },
    process,
    omdReadyMessage: () => "Ready",
    hasCaptureLanguageOverrides: () => false,
    probeOmdCaptureExecutable: async () => {},
    socialCaptureProvider,
  });
  Object.assign(plugin, {
    settings: { omdExecutable: "omd", captureOcrLanguage: "unsupported-pack", captureAsrLanguage: "zh" },
    omdCapabilityGeneration: 1,
    usesAutomaticOmdDiscovery: () => true,
    refreshHomeViews() {},
    omdCapabilityService: {
      requireRecognitionCapability: async () => ({ protocol_version: 1 }),
      requireEnrichNote: async () => ({ protocol_version: 1 }),
      requireCaptureLanguages: async () => { assert.fail("Capture recognition cannot block shared setup"); },
    },
  });
  assert.equal(await plugin.runOmdCapabilityCheck(1), true);
  assert.equal(plugin.resolvedOmdExecutable(), verified);
  assert.equal(plugin.enrichmentCapability.resolvedExecutable, verified);
  assert.equal(await plugin.requireCaptureOmdExecutable({}), verified);
  assert.deepEqual(preferred, [undefined, verified]);
  assert.equal(checks, 2);
  assert.equal(plugin.resolvedOmdExecutable(), verified, "capture discovery cannot replace the shared verified path");
});

test("polished capture fails closed on legacy transport while plain capture remains compatible", async () => {
  const executable = "/legacy/bin/omd";
  const probes: string[] = [];
  let transportChecks = 0;
  const plugin = loadMethods("src/main.ts", ["requireCaptureOmdExecutable"], {
    discoverOmdExecutable: async (
      _saved: string,
      _options: unknown,
      validate: (path: string) => Promise<unknown>,
    ) => {
      await validate(executable);
      return { executable, mode: "custom" };
    },
    process,
    hasCaptureLanguageOverrides: () => false,
    probeOmdCaptureExecutable: async (candidate: string) => { probes.push(candidate); },
    socialCaptureProvider,
  });
  Object.assign(plugin, {
    settings: { omdExecutable: executable },
    omdCapabilityCheck: null,
    discoveredOmdExecutable: "",
    lastVerifiedOmdExecutable: "",
    usesAutomaticOmdDiscovery: () => false,
    omdCapabilityService: {
      requireLocalOllamaTransport: async () => {
        transportChecks += 1;
        throw new Error("Update OMD; no note content was sent");
      },
      requireCaptureLanguages: async () => assert.fail("no recognition override was requested"),
      requireSocialCaptureAuth: async () => assert.fail("a local file is not a social capture"),
    },
  });

  await assert.rejects(
    plugin.requireCaptureOmdExecutable({ source: "/tmp/fixture.html", polish: true }),
    /no note content was sent/iu,
  );
  assert.equal(transportChecks, 1);
  assert.deepEqual(probes, [], "legacy transport must be rejected before the executable can capture content");

  assert.equal(
    await plugin.requireCaptureOmdExecutable({ source: "/tmp/fixture.html", polish: false }),
    executable,
  );
  assert.equal(transportChecks, 1, "plain conversion does not send note text to local AI");
  assert.deepEqual(probes, [executable]);
});

test("automatic setup falls back to an enrich-only OMD when no recognition-capable candidate exists", async () => {
  const legacy = "/legacy/bin/omd";
  let discoveryCalls = 0;
  const plugin = loadMethods("src/main.ts", ["runOmdCapabilityCheck"], {
    discoverOmdExecutable: async (
      _saved: string,
      _options: unknown,
      validate: (path: string) => Promise<unknown>,
    ) => {
      discoveryCalls += 1;
      await validate(legacy);
      return { executable: legacy, mode: "automatic" };
    },
    process,
    omdReadyMessage: () => "Ready",
    isEnrichmentError: () => false,
  });
  Object.assign(plugin, {
    settings: { omdExecutable: "omd" },
    omdCapabilityGeneration: 1,
    usesAutomaticOmdDiscovery: () => true,
    refreshHomeViews() {},
    omdCapabilityService: {
      requireRecognitionCapability: async () => { throw new Error("Recognition options unavailable"); },
      requireEnrichNote: async () => ({ enrich_note: { supported: true, schema_versions: [1] } }),
    },
  });

  assert.equal(await plugin.runOmdCapabilityCheck(1), true);
  assert.equal(discoveryCalls, 2);
  assert.equal(plugin.enrichmentCapability.resolvedExecutable, legacy);
});

test("custom setup accepts an enrich-only OMD without applying automatic discovery preferences", async () => {
  const custom = "/custom/bin/omd";
  let recognitionProbeCalls = 0;
  const plugin = loadMethods("src/main.ts", ["runOmdCapabilityCheck"], {
    discoverOmdExecutable: async (
      _saved: string,
      _options: unknown,
      validate: (path: string) => Promise<unknown>,
    ) => {
      await validate(custom);
      return { executable: custom, mode: "custom" };
    },
    process,
    omdReadyMessage: () => "Ready",
  });
  Object.assign(plugin, {
    settings: { omdExecutable: custom },
    omdCapabilityGeneration: 1,
    usesAutomaticOmdDiscovery: () => false,
    refreshHomeViews() {},
    omdCapabilityService: {
      requireRecognitionCapability: async () => {
        recognitionProbeCalls += 1;
        throw new Error("Recognition options unavailable");
      },
      requireEnrichNote: async () => ({ enrich_note: { supported: true, schema_versions: [1] } }),
    },
  });

  assert.equal(await plugin.runOmdCapabilityCheck(1), true);
  assert.equal(recognitionProbeCalls, 0);
  assert.equal(plugin.enrichmentCapability.resolvedExecutable, custom);
});

test("capture retry keeps the last verified OMD ahead of a capture-compatible legacy PATH binary", async () => {
  const legacy = "/legacy/bin/omd";
  const verified = "/Applications/OMD/bin/omd";
  const retryEntered = deferred<void>();
  const releaseRetry = deferred<void>();
  const preferred: Array<string | undefined> = [];
  const captureProbes: string[] = [];
  let discovery = 0;
  const plugin = loadMethods("src/main.ts", [
    "runOmdCapabilityCheck",
    "resetEnrichmentCapability",
    "requireCaptureOmdExecutable",
  ], {
    discoverOmdExecutable: async (
      _saved: string,
      _options: unknown,
      validate: (path: string) => Promise<unknown>,
      _resolve: unknown,
      preferredExecutable?: string,
    ) => {
      discovery += 1;
      preferred.push(preferredExecutable);
      if (discovery === 2) {
        retryEntered.resolve();
        await releaseRetry.promise;
      }
      const candidates = [...new Set([preferredExecutable, legacy, verified].filter(Boolean) as string[])];
      let failure: unknown;
      for (const candidate of candidates) {
        try {
          await validate(candidate);
          return { executable: candidate, mode: "automatic" };
        } catch (error) {
          failure = error;
        }
      }
      throw failure;
    },
    process,
    omdReadyMessage: () => "Ready",
    hasCaptureLanguageOverrides: () => false,
    probeOmdCaptureExecutable: async (executable: string) => { captureProbes.push(executable); },
    socialCaptureProvider,
  });
  Object.assign(plugin, {
    settings: { omdExecutable: "omd" },
    omdCapabilityGeneration: 1,
    omdCapabilityCheck: null,
    discoveredOmdExecutable: "",
    lastVerifiedOmdExecutable: "",
    usesAutomaticOmdDiscovery: () => true,
    refreshHomeViews() {},
    omdCapabilityService: {
      requireRecognitionCapability: async (executable: string) => {
        if (executable === legacy) throw new Error("Legacy OMD has no enrich-note capability");
        return { protocol_version: 1 };
      },
      requireEnrichNote: async (executable: string) => {
        if (executable === legacy) throw new Error("Legacy OMD has no enrich-note capability");
        return { protocol_version: 1 };
      },
      requireCaptureLanguages: async () => {},
      cancelActive() {},
      clear() {},
    },
  });

  assert.equal(await plugin.runOmdCapabilityCheck(1), true);
  plugin.resetEnrichmentCapability(true);
  assert.equal(plugin.discoveredOmdExecutable, "");
  assert.equal(plugin.lastVerifiedOmdExecutable, verified);

  const retry = plugin.requireCaptureOmdExecutable({});
  await retryEntered.promise;
  assert.equal(preferred[1], verified);
  releaseRetry.resolve();
  assert.equal(await retry, verified);
  assert.deepEqual(captureProbes, [verified], "retry must not accept the legacy PATH binary before the verified hint");
  plugin.resetEnrichmentCapability();
  assert.equal(plugin.lastVerifiedOmdExecutable, "", "an explicit executable-setting reset must discard the old hint");
});

test("cold-start capture shares pending automatic setup discovery before probing PATH", async () => {
  const legacy = "/legacy/bin/omd";
  const verified = "/Applications/OMD/bin/omd";
  const setupEntered = deferred<void>();
  const releaseSetup = deferred<void>();
  const preferred: Array<string | undefined> = [];
  const captureProbes: string[] = [];
  let discovery = 0;
  const plugin = loadMethods("src/main.ts", [
    "checkEnrichmentCapability",
    "runOmdCapabilityCheck",
    "requireCaptureOmdExecutable",
  ], {
    discoverOmdExecutable: async (
      _saved: string,
      _options: unknown,
      validate: (path: string) => Promise<unknown>,
      _resolve: unknown,
      preferredExecutable?: string,
    ) => {
      discovery += 1;
      preferred.push(preferredExecutable);
      if (discovery === 1) {
        setupEntered.resolve();
        await releaseSetup.promise;
      }
      const candidates = [...new Set([preferredExecutable, legacy, verified].filter(Boolean) as string[])];
      let failure: unknown;
      for (const candidate of candidates) {
        try {
          await validate(candidate);
          return { executable: candidate, mode: "automatic" };
        } catch (error) {
          failure = error;
        }
      }
      throw failure;
    },
    process,
    omdReadyMessage: () => "Ready",
    isEnrichmentError: () => false,
    hasCaptureLanguageOverrides: () => false,
    probeOmdCaptureExecutable: async (executable: string) => { captureProbes.push(executable); },
    socialCaptureProvider,
  });
  Object.assign(plugin, {
    settings: { omdExecutable: "omd" },
    omdCapabilityGeneration: 0,
    omdCapabilityCheck: null,
    discoveredOmdExecutable: "",
    lastVerifiedOmdExecutable: "",
    enrichmentCapability: { status: "unchecked", message: "Unchecked" },
    usesAutomaticOmdDiscovery: () => true,
    refreshHomeViews() {},
    omdCapabilityService: {
      requireRecognitionCapability: async (executable: string) => {
        if (executable === legacy) throw new Error("Legacy OMD has no enrich-note capability");
        return { protocol_version: 1 };
      },
      requireEnrichNote: async (executable: string) => {
        if (executable === legacy) throw new Error("Legacy OMD has no enrich-note capability");
        return { protocol_version: 1 };
      },
      requireCaptureLanguages: async () => {},
      cancelActive() {},
      clear() {},
    },
  });

  const setup = plugin.checkEnrichmentCapability();
  await setupEntered.promise;
  const capture = plugin.requireCaptureOmdExecutable({});
  await Promise.resolve();
  assert.equal(discovery, 1, "capture should not launch competing discovery while setup is pending");
  assert.deepEqual(captureProbes, []);

  releaseSetup.resolve();
  assert.equal(await setup, true);
  assert.equal(await capture, verified);
  assert.deepEqual(preferred, ["", verified]);
  assert.deepEqual(captureProbes, [verified], "cold-start capture must not accept the legacy PATH binary");
});

test("cancelled capture stops waiting without cancelling shared automatic discovery", async () => {
  const sharedDiscovery = deferred<boolean>();
  let captureDiscoveryCalls = 0;
  const plugin = loadMethods("src/main.ts", ["requireCaptureOmdExecutable"], {
    discoverOmdExecutable: async () => {
      captureDiscoveryCalls += 1;
      return { executable: "/Applications/OMD/bin/omd", mode: "automatic" };
    },
    process,
    socialCaptureProvider,
  });
  Object.assign(plugin, {
    settings: { omdExecutable: "omd" },
    omdCapabilityCheck: sharedDiscovery.promise,
    discoveredOmdExecutable: "",
    lastVerifiedOmdExecutable: "",
    usesAutomaticOmdDiscovery: () => true,
  });

  const controller = new AbortController();
  const capture = plugin.requireCaptureOmdExecutable({}, controller.signal);
  const observed = capture.then(
    (value: string) => ({ value, error: null as unknown }),
    (error: unknown) => ({ value: "", error }),
  );
  let captureSettled = false;
  void observed.then(() => { captureSettled = true; });

  controller.abort();
  await new Promise<void>((resolveTick) => setImmediate(resolveTick));
  assert.equal(captureSettled, true, "the caller should not wait for shared discovery after cancellation");
  const result = await observed;
  assert.equal(result.value, "");
  assert.equal((result.error as Error).name, "AbortError");
  assert.equal(captureDiscoveryCalls, 0);

  sharedDiscovery.resolve(true);
  assert.equal(await sharedDiscovery.promise, true, "caller cancellation must not cancel shared discovery");
});

test("Capture feedback distinguishes cancellation from a retryable failure", async (t) => {
  for (const scenario of [
    { error: new DOMException("signal is aborted without reason", "AbortError"), cancelled: true },
    { error: new DOMException("This operation was aborted", "AbortError"), cancelled: true },
    { error: new Error("OMD capture was cancelled."), cancelled: true },
    { error: new Error("The source file could not be read."), cancelled: false },
  ]) {
    await t.test(scenario.error.message, async () => {
      const notices: string[] = [];
      const issues: unknown[] = [];
      const plugin = loadMethods("src/main.ts", ["captureWithOmd", "cancelActiveOmd"], {
        createCaptureRequest,
        createCaptureFailureRecord,
        captureSourceInputError,
        LocalAiError,
        Notice: class { constructor(value: string) { notices.push(value); } },
      });
      Object.assign(plugin, {
        captureActive: false,
        captureCancelable: false,
        enrichmentActive: false,
        enrichmentCancelable: false,
        captureController: null,
        processingEvents: [],
        lastCaptureFailure: null,
        captureFailureSequence: 0,
        lastError: "",
        lastErrorAt: 0,
        clearIssue() {},
        refreshHomeViews() {},
        recordIssue(_context: string, error: Error) {
          issues.push(error);
          this.lastError = error.message;
          this.lastErrorAt = Date.now();
          return 1;
        },
        requireCaptureOmdExecutable: async (_request: unknown, signal: AbortSignal) => {
          if (!scenario.cancelled) throw scenario.error;
          return await new Promise<never>((_resolve, reject) => {
            signal.addEventListener("abort", () => reject(scenario.error), { once: true });
          });
        },
      });

      const capture = plugin.captureWithOmd({ source: "https://example.com/" });
      assert.equal(plugin.captureActive, true);
      if (scenario.cancelled) plugin.cancelActiveOmd();
      await capture;

      const detail = scenario.cancelled ? "Capture cancelled" : scenario.error.message;
      assert.deepEqual(notices, [detail]);
      assert.equal(plugin.captureActive, false);
      assert.equal(plugin.captureCancelable, false);
      assert.equal(plugin.captureController, null);
      const summary = summarizeProcessingEvents(plugin.processingEvents, plugin.captureActive);
      assert.equal(summary.active, null);
      assert.deepEqual(summary.recent, [{
        label: detail,
        value: scenario.cancelled ? "cancelled" : "error",
        tone: scenario.cancelled ? "done" : "error",
      }]);
      if (scenario.cancelled) {
        assert.deepEqual(issues, []);
        assert.equal(plugin.lastCaptureFailure, null);
      } else {
        assert.deepEqual(issues, [scenario.error]);
        assert.equal(plugin.lastCaptureFailure.detail, scenario.error.message);
      }
    });
  }
});

test("AI setup actions refuse to overlap across local and hosted controls", () => {
  const notices: string[] = [];
  const plugin = loadMethods("src/main.ts", ["aiSetupBusy", "canStartAiSetupAction"], {
    Notice: class { constructor(value: string) { notices.push(value); } },
  });
  plugin.localAiState = { activeAction: "" };
  plugin.hostedAiState = null;
  assert.equal(plugin.canStartAiSetupAction(), true);

  plugin.localAiState.activeAction = "check-connection";
  assert.equal(plugin.canStartAiSetupAction(), false);
  plugin.localAiState.activeAction = "";
  plugin.hostedAiState = { activeAction: "save-key" };
  assert.equal(plugin.canStartAiSetupAction(false), false);
  assert.equal(notices.length, 1);

  plugin.hostedAiState = null;
  plugin.hostedCredentialMutation = Symbol("draining-keychain-child");
  assert.equal(plugin.aiSetupBusy(), true);
  assert.equal(plugin.canStartAiSetupAction(false), false);

  for (const method of [
    "checkHostedAiConnection",
    "checkOllamaCloudConnection",
    "saveHostedApiKey",
    "deleteHostedApiKey",
    "refreshLocalAiCatalog",
    "checkLocalAiConnection",
    "smokeLocalAiWorkflow",
    "testLocalEmbeddings",
  ]) {
    assert.match(readMethod("src/main.ts", method), /canStartAiSetupAction/u, method);
  }
});

test("Ollama Cloud setup canonicalizes a saved alias to the catalog model", async () => {
  const host = "http://localhost:11434";
  const catalogModel = buildModelEntry({
    name: "cloud-alias:latest",
    capabilities: ["completion"],
    remoteModel: "gpt-oss:20b",
    remoteHost: "https://ollama.com",
  });
  const plugin = mainHarness(["checkOllamaCloudConnection"], {
    buildConnectionSummary,
    buildModelEntry,
    localModelNamesMatch,
    mergeInspectedModelEntry,
    modelIsVerifiedOllamaCloud,
    normalizeLocalOllamaHost,
  });
  Object.assign(plugin, {
    settings: {
      aiProvider: "ollama-cloud",
      aiModel: "cloud-alias",
      aiModels: { "ollama-cloud": "cloud-alias" },
      ollamaHost: host,
    },
    localAiSummaries: new Map(),
    localAiFailure: null,
    localAiActionToken: 1,
    canStartAiSetupAction: () => true,
    beginLocalAiAction: () => 1,
    finishLocalAiAction() {},
    syncLocalAiState() {},
    ollamaLocalClient: {
      version: async () => ({ version: "0.33.3" }),
      status: async () => ({ cloud: { disabled: false } }),
      tags: async () => [catalogModel],
      show: async (_receivedHost: string, receivedModel: string) => {
        assert.equal(receivedModel, "cloud-alias");
        return {
          name: receivedModel,
          capabilities: ["completion"],
          remoteModel: "gpt-oss:20b",
          remoteHost: "https://ollama.com",
        };
      },
    },
  });

  assert.equal(await plugin.checkOllamaCloudConnection(), true);
  const models = plugin.localAiSummaries.get(host).models;
  assert.deepEqual(models.map((model: LocalAiModelInfo) => model.name), ["cloud-alias:latest"]);
  assert.equal(models[0].remoteModel, "gpt-oss:20b");
});

test("Ollama Cloud setup publishes a fresh catalog when the saved model was removed", async () => {
  const host = "http://localhost:11434";
  const replacement = buildModelEntry({
    name: "cloud-b:latest",
    capabilities: ["completion"],
    remoteModel: "gpt-oss:120b",
    remoteHost: "https://ollama.com",
  });
  const plugin = mainHarness(["checkOllamaCloudConnection"], {
    buildConnectionSummary,
    buildModelEntry,
    localModelNamesMatch,
    mergeInspectedModelEntry,
    modelIsVerifiedOllamaCloud,
    normalizeLocalOllamaHost,
  });
  Object.assign(plugin, {
    settings: {
      aiProvider: "ollama-cloud",
      aiModel: "cloud-a:latest",
      aiModels: { "ollama-cloud": "cloud-a:latest" },
      ollamaHost: host,
    },
    localAiSummaries: new Map(),
    localAiFailure: null,
    localAiActionToken: 1,
    localAiState: { activeAction: "check-connection" },
    canStartAiSetupAction: () => true,
    beginLocalAiAction: () => 1,
    finishLocalAiAction() {},
    syncLocalAiState() {},
    setLocalAiFailure() {},
    ollamaLocalClient: {
      version: async () => ({ version: "0.33.3" }),
      status: async () => ({ cloud: { disabled: false } }),
      tags: async () => [replacement],
      show: async () => {
        throw new LocalAiError("selected_model_missing", "cloud-a:latest is no longer installed.");
      },
    },
  });

  assert.equal(await plugin.checkOllamaCloudConnection(), false);
  assert.deepEqual(
    plugin.localAiSummaries.get(host).models.map((model: LocalAiModelInfo) => model.name),
    ["cloud-b:latest"],
  );
  assert.match(plugin.feedback.at(-1) ?? "", /cloud-a:latest is no longer installed/u);
});

for (const failure of ["cloud-disabled", "no-cloud-model", "incompatible-cloud-model", "cloud-model-inspection-unavailable"] as const) {
  test(`Ollama Cloud ${failure} feedback does not overwrite healthy local daemon readiness`, async () => {
    const host = "http://localhost:11434";
    const healthy = buildConnectionSummary({
      host,
      checkedAt: 1,
      version: "0.33.3",
      daemonCode: "ready",
      daemonDetail: "Ollama is reachable.",
      models: [buildModelEntry({ name: "qwen3:4b", capabilities: ["completion"] })],
      modelChecks: {},
    });
    const verifiedCloudModel = buildModelEntry({
      name: "gpt-oss:20b-cloud",
      capabilities: ["completion"],
      remoteModel: "gpt-oss:20b",
      remoteHost: "https://ollama.com",
    });
    const plugin = mainHarness(["checkOllamaCloudConnection"], {
      buildConnectionSummary,
      buildModelEntry,
      localModelNamesMatch,
      mergeInspectedModelEntry,
      modelIsVerifiedOllamaCloud,
      normalizeLocalOllamaHost,
    });
    Object.assign(plugin, {
      settings: {
        aiProvider: "ollama-cloud",
        aiModel: failure === "no-cloud-model"
          ? ""
          : failure === "cloud-model-inspection-unavailable" || failure === "cloud-disabled"
            ? "gpt-oss:20b-cloud"
            : "local-not-cloud:latest",
        aiModels: {
          "ollama-cloud": failure === "no-cloud-model"
            ? ""
            : failure === "cloud-model-inspection-unavailable" || failure === "cloud-disabled"
              ? "gpt-oss:20b-cloud"
              : "local-not-cloud:latest",
        },
        ollamaHost: host,
      },
      localAiSummaries: new Map([[host, healthy]]),
      localAiFailure: null,
      localAiActionToken: 1,
      canStartAiSetupAction: () => true,
      beginLocalAiAction: () => 1,
      finishLocalAiAction() {},
      syncLocalAiState() {},
      ollamaLocalClient: {
        version: async () => ({ version: "0.33.3" }),
        status: async () => ({ cloud: { disabled: failure === "cloud-disabled" } }),
        tags: async () => failure === "no-cloud-model" || failure === "cloud-disabled" ? [] : [verifiedCloudModel],
        show: async () => {
          if (failure === "cloud-model-inspection-unavailable") {
            throw new LocalAiError("model_unavailable", "The selected Ollama Cloud model could not be inspected.");
          }
          return {
            name: "local-not-cloud:latest",
            capabilities: ["completion"],
          };
        },
      },
    });
    let localFailureWrites = 0;
    let embeddingReconciliations = 0;
    plugin.setLocalAiFailure = () => { localFailureWrites += 1; };
    plugin.reconcileEmbeddingProbe = () => { embeddingReconciliations += 1; };

    assert.equal(await plugin.checkOllamaCloudConnection(), false);
    assert.equal(localFailureWrites, 0);
    const summary = plugin.localAiSummaries.get(host);
    assert.notEqual(summary, healthy, "a successful catalog read must replace stale alternatives");
    assert.equal(summary.daemonCode, "ready");
    assert.deepEqual(
      summary.models.map((entry: LocalAiModelInfo) => entry.name),
      failure === "no-cloud-model" || failure === "cloud-disabled" ? [] : ["gpt-oss:20b-cloud"],
    );
    assert.equal(embeddingReconciliations, 1);
    assert.equal(plugin.localAiFailure, null);
    assert.match(plugin.feedback.at(-1) ?? "", /Ollama Cloud setup failed/u);
    assert.equal(plugin.issues.length, 1);
  });
}

test("a deferred AI setup operation rejects a second public setup action", async () => {
  const plugin = mainHarness();
  const pendingSave = deferred<typeof credential>();
  const saveEntered = deferred<void>();
  let deleteCalls = 0;
  plugin.omdBridge = {
    storeHostedApiKey: async () => {
      saveEntered.resolve();
      return await pendingSave.promise;
    },
    deleteHostedApiKey: async () => {
      deleteCalls += 1;
      return { ...credential, source: "missing" };
    },
  };

  const saving = plugin.saveHostedApiKey("typed-key");
  await saveEntered.promise;
  assert.equal(plugin.hostedAiState.activeAction, "save-key");
  await plugin.deleteHostedApiKey();
  assert.equal(deleteCalls, 0, "the second action must not enter its bridge boundary");
  assert.match(plugin.notices.at(-1) ?? "", /Another AI setup action is already running/u);

  pendingSave.resolve(credential);
  assert.equal(await saving, true);
  assert.equal(plugin.hostedAiState.activeAction, "");
});

test("password input forwards the typed API key to Keychain and clears only confirmed saves", async () => {
  const inputs: Harness[] = [];
  const buttons: Harness[] = [];
  class TextComponent {
    inputEl = { type: "text", autocomplete: "" };
    value = "";
    change!: (value: string) => void;
    constructor() { inputs.push(this); }
    setValue(value: string) { this.value = value; return this; }
    setPlaceholder() { return this; }
    setDisabled() { return this; }
    onChange(change: (value: string) => void) { this.change = change; return this; }
  }
  class Setting {
    controlEl = {};
    settingEl = { addClass() {} };
    setName() { return this; }
    setDesc() { return this; }
    addButton(callback: (button: Harness) => void) {
      const button: Harness = {
        setButtonText() { return button; },
        setDisabled() { return button; },
        onClick(click: () => Promise<void>) { button.click = click; return button; },
      };
      buttons.push(button);
      callback(button);
      return this;
    }
  }
  const tab = loadMethods("src/settings.ts", ["hostedCredentialSetting", "runAiSetupAction"], {
    Platform: { isMacOS: true }, Setting, TextComponent, aiProviderEnvVar,
  });
  tab.hostedCredentialDrafts = new Map();
  const container = { isConnected: true };
  tab.rerenderLocalAiSection = () => tab.hostedCredentialSetting(container, "openai");
  const saved: string[] = [];
  let confirmed = false;
  let setupChecks = 0;
  tab.plugin = {
    aiSetupBusy: () => false,
    hostedAiState: null,
    localAiState: { activeAction: "" },
    saveHostedApiKey: async (value: string) => { saved.push(value); return confirmed; },
    checkHostedAiConnection: async () => { setupChecks += 1; return true; },
    settings: {},
  };
  tab.hostedCredentialSetting(container, "openai");
  assert.equal(inputs[0].inputEl.type, "password");
  inputs[0].setValue("sk-actual-typed-secret").change("sk-actual-typed-secret");
  await buttons[0].click();
  assert.equal(inputs.at(-1)?.value, "sk-actual-typed-secret");
  assert.equal(setupChecks, 0);
  confirmed = true;
  await buttons[0].click();
  assert.deepEqual(saved, ["sk-actual-typed-secret", "sk-actual-typed-secret"]);
  assert.equal(setupChecks, 1);
  assert.equal(inputs.at(-1)?.value, "");
  assert.deepEqual(tab.plugin.settings, {});
});

test("unload closes cloud consent and blocks even an approval queued just before unload", async () => {
  const decision = deferred<boolean>();
  const opened = deferred<void>();
  let closed = 0;
  let captureClosed = 0;
  let formattingClosed = 0;
  let calendarClosed = 0;
  let calendarCleanup = 0;
  const calendarGuards = new WeakMap<object, () => boolean>();
  const plugin = mainHarness(["askOmd", "trackCalendarModal", "onunload"], {
    cloudAnswerPermissionEnabled: () => true,
    setCalendarModalActionGuard: (modal: object, guard: () => boolean) => calendarGuards.set(modal, guard),
    CloudAnswerConsentModal: class {
      openAndWait() { opened.resolve(); return decision.promise; }
      close() { closed += 1; decision.resolve(false); }
    },
  });
  Object.assign(plugin, {
    cloudAnswerConsentModals: new Set(),
    captureModals: new Set([{ close() { captureClosed += 1; } }]),
    markdownFormattingModals: new Set([{ close() { formattingClosed += 1; } }]),
    calendarModals: new Set(),
    calendarRefreshTimer: null,
    calendarWriteOverrides: new Map(),
    localAiSummaries: new Map(),
    omdCapabilityService: { dispose() {} },
    omdEnrichmentRunner: { dispose() {} },
    qaRetrievalOptions: () => ({}),
    previewCloudAnswer: async () => ({
      provider: "openai",
      retrieval: {},
      preview: {
        preview: {},
        evidence: [{ path: "Note.md", title: "Note", evidence: "Approved excerpt", score: 1 }],
      },
    }),
    executeCloudAnswer: async () => { assert.fail("No evidence may be sent after unload"); },
    assertCloudPreviewStillCurrent: () => {},
  });
  const normallyClosed = {
    onClose() { calendarCleanup += 1; },
    close() { this.onClose(); },
  };
  plugin.trackCalendarModal(normallyClosed);
  normallyClosed.close();
  assert.equal(plugin.calendarModals.size, 0, "normal close unregisters without replacing subclass cleanup");
  assert.equal(calendarCleanup, 1);
  const unloadClosed = {
    onClose() { calendarCleanup += 1; },
    close() { calendarClosed += 1; this.onClose(); },
  };
  plugin.trackCalendarModal(unloadClosed);
  assert.equal(plugin.calendarModals.size, 1);
  const output = { hidden: false, empty() {}, createDiv() {} };
  const answer = plugin.askOmd("Question", output);
  await opened.promise;
  assert.equal(plugin.cloudAnswerConsentModals.size, 1);
  decision.resolve(true);
  plugin.onunload();
  await answer;
  assert.equal(closed, 1);
  assert.equal(captureClosed, 1);
  assert.equal(formattingClosed, 1);
  assert.equal(calendarClosed, 1);
  assert.equal(calendarCleanup, 2);
  assert.equal(calendarGuards.get(unloadClosed)?.(), false, "tracked actions remain blocked after unload");
  assert.equal(plugin.calendarModals.size, 0);
  assert.equal(plugin.captureModals.size, 0);
  assert.equal(plugin.markdownFormattingModals.size, 0);
  assert.equal(plugin.cloudAnswerConsentModals.size, 0);
  assert.deepEqual(plugin.issues, []);
});

test("capture modal ownership survives a retry reopen and blocks stale reopen after unload", () => {
  const plugin = mainHarness(["trackCaptureModal"]);
  Object.assign(plugin, { captureModals: new Set(), unloaded: false });
  let opened = 0;
  let closed = 0;
  let cleaned = 0;
  const modal = {
    open() { opened += 1; },
    close() { closed += 1; this.onClose(); },
    onClose() { cleaned += 1; },
  };

  const tracked = plugin.trackCaptureModal(modal);
  assert.equal(tracked, modal);
  assert.equal(plugin.captureModals.size, 1);

  tracked.open();
  assert.equal(opened, 1);
  modal.close();
  assert.equal(closed, 1);
  assert.equal(cleaned, 1);
  assert.equal(plugin.captureModals.size, 0);

  modal.open();
  assert.equal(opened, 2, "the same modal can reopen after a recoverable capture error");
  assert.equal(plugin.captureModals.size, 1);

  plugin.unloaded = true;
  modal.close();
  modal.open();
  assert.equal(opened, 2, "an async completion cannot reopen a modal after plugin unload");
  assert.equal(plugin.captureModals.size, 0);
});

test("unload aborts a pending cloud preview before consent or evidence send", async () => {
  const previewEntered = deferred<void>();
  let previewSignal: AbortSignal | undefined;
  let consentOpened = false;
  let executeCalls = 0;
  let bridgeDisposed = 0;
  const plugin = mainHarness(["askOmd", "previewCloudAnswer", "executeCloudAnswer", "onunload"], {
    DEFAULT_SETTINGS: { ollamaHost: "http://localhost:11434" },
    cloudAnswerPermissionEnabled: () => true,
    normalizeLocalOllamaHost,
    CloudAnswerConsentModal: class {
      constructor() { consentOpened = true; }
    },
  });
  Object.assign(plugin.settings, {
    aiProvider: "openai",
    aiModel: "o3-mini",
    aiModels: { openai: "o3-mini" },
    hybridRetrievalEnabled: false,
    ollamaHost: "http://localhost:11434",
  });
  plugin.hostedAiState = {
    provider: "openai",
    checkedModel: "o3-mini",
    checkedAnswerCompatibility: "supported",
    checkedAnswerContract: "strict_json_schema",
    code: "ready",
    activeAction: "",
    models: [{ name: "o3-mini" }],
    credential,
    destinationDomain: "api.openai.com",
  };
  Object.assign(plugin, {
    markdownFormattingModals: new Set(),
    calendarRefreshTimer: null,
    calendarWriteOverrides: new Map(),
    localAiSummaries: new Map(),
    omdCapabilityService: { dispose() {} },
    omdEnrichmentRunner: { dispose() {} },
    currentLocalAiHost: () => null,
    qaRetrievalOptions: () => ({ hybridRetrievalEnabled: false }),
    prepareQaRetrieval: async () => ({
      options: { hybridRetrievalEnabled: false },
      warning: null,
      warningModel: null,
    }),
    vaultPath: () => "/test-vault",
    omdBridge: {
      hostedCredentialState: async () => credential,
      previewAi: async (
        _vault: string,
        _query: string,
        _provider: string,
        _model: string,
        _endpoint: string,
        _retrieval: unknown,
        signal: AbortSignal,
      ) => {
        previewSignal = signal;
        previewEntered.resolve();
        return await new Promise((_resolve, reject) => signal.addEventListener(
          "abort",
          () => reject(new DOMException("Plugin unloaded", "AbortError")),
          { once: true },
        ));
      },
      executeAi: async () => {
        executeCalls += 1;
        return {};
      },
      dispose: () => { bridgeDisposed += 1; },
    },
  });
  const output = { hidden: false, empty() {}, createDiv() { return {}; } };

  const asking = plugin.askOmd("Summarise the note", output);
  await previewEntered.promise;
  assert.equal(plugin.cloudAnswerControllers.size, 1);
  plugin.onunload();
  await asking;

  assert.equal(previewSignal?.aborted, true);
  assert.equal(consentOpened, false);
  assert.equal(executeCalls, 0);
  assert.equal(plugin.cloudAnswerControllers.size, 0);
  assert.equal(plugin.localAiControllers.size, 0);
  assert.equal(plugin.cloudAnswerConsentModals.size, 0);
  assert.equal(bridgeDisposed, 1);
  assert.deepEqual(plugin.issues, []);
});

test("recognition-default changes do not cancel a running local Ask", async () => {
  const previewEntered = deferred<void>();
  const releasePreview = deferred<void>();
  let previewSignal: AbortSignal | undefined;
  let renderedAnswer: unknown;
  const plugin = mainHarness(["askOmd"]);
  Object.assign(plugin.settings, {
    aiProvider: "ollama",
    aiModel: "qwen3:4b-instruct",
    hybridRetrievalEnabled: false,
    captureOcrLanguage: "eng",
    captureAsrLanguage: "en",
  });
  Object.assign(plugin, {
    requireReadyOmdExecutable: async () => "/legacy/bin/omd",
    previewLocalAnswer: async (_query: string, parentSignal?: AbortSignal) => await plugin.withLocalAiSignal(
      async (signal: AbortSignal) => {
        previewSignal = signal;
        previewEntered.resolve();
        await releasePreview.promise;
        signal.throwIfAborted();
        return {
          preview: {
            evidence: [{ path: "Note.md", title: "Note", evidence: "Local fact", score: 1 }],
            warnings: [],
          },
          retrieval: { hybridRetrievalEnabled: false },
          embeddingFallbackModel: null,
        };
      },
      parentSignal,
    ),
    executeLocalAnswer: async () => ({ answer_markdown: "Source states:\n- Local fact. [[Note.md]]\n\nModel inference:\n- None." }),
    renderAiAnswer: (_output: unknown, answer: unknown) => { renderedAnswer = answer; },
  });
  const output = { hidden: false, empty() {}, createDiv() { return {}; } };

  const asking = plugin.askOmd("What does the note say?", output);
  await previewEntered.promise;
  plugin.settings.captureOcrLanguage = "chi_sim+eng";
  plugin.settings.captureAsrLanguage = "auto-detect";
  assert.equal(previewSignal?.aborted, false);
  releasePreview.resolve();
  await asking;

  assert.deepEqual(renderedAnswer, {
    answer_markdown: "Source states:\n- Local fact. [[Note.md]]\n\nModel inference:\n- None.",
  });
  assert.equal(plugin.localAiControllers.size, 0);
  assert.deepEqual(plugin.issues, []);
});

test("local Q&A remains available when the selected OMD has no recognition override", async () => {
  let rendered = false;
  const plugin = mainHarness(["askOmd"]);
  Object.assign(plugin.settings, {
    aiProvider: "ollama",
    aiModel: "qwen3:4b-instruct",
    hybridRetrievalEnabled: false,
    captureOcrLanguage: "chi_sim+eng",
    captureAsrLanguage: "zh",
  });
  Object.assign(plugin, {
    requireReadyOmdExecutable: async () => "/legacy/bin/omd",
    requireCaptureOmdExecutable: async () => assert.fail("Q&A must not require recognition capability"),
    previewLocalAnswer: async () => ({
      preview: {
        evidence: [{ path: "Legacy.md", title: "Legacy", evidence: "Supported Q&A", score: 1 }],
        warnings: [],
      },
      retrieval: { hybridRetrievalEnabled: false },
      embeddingFallbackModel: null,
    }),
    executeLocalAnswer: async () => ({ answer_markdown: "Source states:\n- Supported Q&A. [[Legacy.md]]\n\nModel inference:\n- None." }),
    renderAiAnswer: () => { rendered = true; },
  });
  const output = { hidden: false, empty() {}, createDiv() { return {}; } };

  await plugin.askOmd("Can legacy OMD answer?", output);

  assert.equal(rendered, true);
  assert.deepEqual(plugin.issues, []);
});

test("unloaded lifecycle refuses new local-AI signal work", async () => {
  const plugin = mainHarness();
  plugin.unloaded = true;
  await assert.rejects(plugin.withLocalAiSignal(async () => assert.fail("Work cannot start after unload")), { name: "AbortError" });
});

test("an obsolete local Ask preserves its abort through the safety gate without publishing stale AI state", async () => {
  const notices: string[] = [];
  const statusEntered = deferred<void>();
  const status = deferred<never>();
  const priorSummary = { host: "http://localhost:11434", daemonCode: "ready" };
  const priorFailure = { host: "http://localhost:11434", daemonCode: "daemon_unreachable" };
  const plugin = loadMethods("src/main.ts", [
    "askOmd",
    "runLocalAiGated",
    "withLocalAiSignal",
    "runLocalAiSafetyGate",
  ], {
    Notice: class { constructor(value: string) { notices.push(value); } },
    selectedAiModel: () => "local-model",
    executeWithLocalAiGate: async (
      snapshot: unknown,
      _getCurrentSnapshot: unknown,
      gate: (snapshot: unknown, signal?: AbortSignal) => Promise<void>,
      downstream: (snapshot: unknown, signal?: AbortSignal) => Promise<unknown>,
      signal: AbortSignal,
    ) => {
      await gate(snapshot, signal);
      return await downstream(snapshot, signal);
    },
  });
  Object.assign(plugin, {
    unloaded: false,
    settings: { aiProvider: "ollama", hybridRetrievalEnabled: false },
    app: { vault: { getMarkdownFiles: () => [] } },
    localAiControllers: new Set<AbortController>(),
    localAiState: { activeAction: "" },
    localAiSummaries: new Map([["http://localhost:11434", priorSummary]]),
    localAiFailure: priorFailure,
    ollamaLocalClient: {
      status: async () => {
        statusEntered.resolve();
        return await status.promise;
      },
      tags: async () => assert.fail("Cancellation must stop before model-state updates"),
    },
    requireReadyOmdExecutable: async () => "/Applications/OMD/bin/omd",
    qaRetrievalOptions: () => ({}),
    previewLocalAnswer: async (_query: string, signal: AbortSignal) => ({
      preview: await plugin.runLocalAiGated(
        { enabled: true, host: "http://localhost:11434", model: "local-model" },
        () => ({ enabled: true, host: "http://localhost:11434", model: "local-model" }),
        async () => assert.fail("Cancellation must stop before the local Ask downstream request"),
        signal,
      ),
      retrieval: {},
    }),
    clearIssue() { assert.fail("An obsolete Ask must not clear global AI state"); },
    renderAiAnswer() { assert.fail("An obsolete Ask must not render a result"); },
    reportLocalAiWorkflowIssue() { assert.fail("An obsolete Ask must not report a global AI issue"); },
    syncLocalAiState() { assert.fail("An obsolete Ask must not refresh local AI readiness"); },
  });
  const output = { hidden: true, empty() {}, createDiv() {} };
  const controller = new AbortController();
  const asking = plugin.askOmd("obsolete question", output, controller.signal);
  await statusEntered.promise;
  const aborted = new DOMException("Cancelled", "AbortError");
  controller.abort();
  status.reject(aborted);
  await asking;

  assert.equal(plugin.localAiSummaries.get("http://localhost:11434"), priorSummary);
  assert.equal(plugin.localAiFailure, priorFailure);
  assert.deepEqual(notices, []);
});

test("pasted Reddit capture saves a unique Inbox note without invoking OMD or AI", async () => {
  const { prepareRedditTextCapture } = await import("../src/reddit-capture.ts");
  const notices: string[] = [];
  const writes: Array<{ path: string; content: string }> = [];
  const opened: string[] = [];
  const plugin = loadMethods("src/main.ts", ["saveRedditPageText", "ensureFolder", "uniquePath"], {
    prepareRedditTextCapture, normalizePath: (value: string) => value,
    Notice: class { constructor(value: string) { notices.push(value); } },
  });
  const source = "https://www.reddit.com/r/test/comments/abc/post/";
  plugin.lastCaptureFailure = { id: 5, issueId: 9, issueContext: "capture", request: { source, tags: ["research"] } };
  const existing = new Set(["Sources", "Sources/Reddit", "Sources/Reddit/My post.md"]);
  let clearedIssue = 0;
  plugin.clearIssueById = (id: number) => { clearedIssue = id; };
  plugin.dismissCaptureFailure = (id: number) => { if (plugin.lastCaptureFailure?.id === id) plugin.lastCaptureFailure = null; };
  plugin.app = {
    vault: {
      getAbstractFileByPath: (path: string) => existing.has(path) ? { path } : null,
      createFolder: async (path: string) => { existing.add(path); },
      create: async (path: string, content: string) => { assert.ok(!existing.has(path)); writes.push({ path, content }); existing.add(path); return { path }; },
    },
    workspace: { getLeaf: () => ({ openFile: async (file: { path: string }) => { opened.push(file.path); } }) },
  };
  await plugin.saveRedditPageText(5, "My post", "Actual pasted text, 6 GB.");
  assert.equal(writes.length, 1);
  assert.equal(writes[0].path, "Sources/Reddit/My post-2.md");
  assert.match(writes[0].content, /capture_method: "pasted_text"/u);
  assert.ok(writes[0].content.includes(`source_url: "${source}"`));
  assert.ok(writes[0].content.endsWith("Actual pasted text, 6 GB.\n"));
  assert.deepEqual(opened, [writes[0].path]);
  assert.equal(clearedIssue, 9);
  assert.equal(plugin.lastCaptureFailure, null);
  assert.equal(plugin.captureActive, false);
  assert.match(notices[0], /Saved.+OMD inbox/u);
});

test("stale, busy and failed pasted captures do not clear the saved failure", async () => {
  const { prepareRedditTextCapture } = await import("../src/reddit-capture.ts");
  const plugin = loadMethods("src/main.ts", ["saveRedditPageText"], { prepareRedditTextCapture });
  const failure = { id: 5, issueId: 9, issueContext: "capture", request: { source: "https://www.reddit.com/comments/abc/", tags: [] } };
  plugin.lastCaptureFailure = failure;
  let writes = 0;
  plugin.app = { vault: { create: async () => { writes += 1; throw new Error("Vault is read-only"); } } };
  plugin.ensureFolder = async () => {};
  plugin.uniquePath = async (path: string) => path;
  await assert.rejects(plugin.saveRedditPageText(4, "Post", "body"), /capture has changed/u);
  plugin.captureActive = true;
  await assert.rejects(plugin.saveRedditPageText(5, "Post", "body"), /already active/u);
  plugin.captureActive = false;
  await assert.rejects(plugin.saveRedditPageText(5, "Post", "body"), /Vault is read-only/u);
  assert.equal(writes, 1);
  assert.equal(plugin.lastCaptureFailure, failure);
  assert.equal(plugin.captureActive, false);
});


function formattingActionHarness(generate: (source: string, signal: AbortSignal) => Promise<string> = async () => "# Note\n\nFormatted.\n") {
  class TestFile { path = "Inbox/note.md"; basename = "note"; extension = "md"; }
  const choice = deferred<boolean>();
  const previewShown = deferred<void>();
  const notices: string[] = [];
  const snapshot = { host: "http://localhost:11434", model: "local:model" };
  const baseline = "# Note\n\nraw\n";
  let current = baseline;
  let writes = 0;
  let modal!: FormattingModal;
  class FormattingModal {
    state = "generating";
    detail = "";
    constructor() { modal = this; }
    openAndWait() { return choice.promise; }
    showPreview() { this.state = "preview"; previewShown.resolve(); }
    showNoChanges(detail: string) { this.state = "no-op"; this.detail = detail; }
    showFailure(detail: string) { this.state = "failure"; this.detail = detail; }
    showConflict(detail: string) { this.state = "conflict"; this.detail = detail; }
    finishGeneration() { this.state = "finished"; }
    close() { this.state = "closed"; }
  }
  const plugin = loadMethods("src/main.ts", ["improveNoteFormatting"], {
    ...markdownFormatting, MARKDOWN_FORMATTING_PROTECTED_CONTENT_MESSAGE,
    TFile: TestFile, MarkdownFormattingModal: FormattingModal, LocalAiError,
    Notice: class { constructor(value: string) { notices.push(value); } },
    createWorkflowSnapshot: () => snapshot,
  });
  Object.assign(plugin, {
    app: { vault: {
      read: async () => baseline,
      process: async (_file: unknown, transform: (value: string) => string) => {
        const next = transform(current);
        writes += 1;
        current = next;
        return current;
      },
    } },
    settings: {}, markdownFormattingModals: new Set(),
    inspectTranscriptRepairForFile: async () => null,
    requireReadyOmdExecutable: async () => "omd",
    omdCapabilityService: { requireLocalOllamaTransport: async () => {} },
    omdBridge: { previewMarkdownFormatting: async (_exe: string, source: string, _model: string, _host: string, signal: AbortSignal) => generate(source, signal) },
    runLocalAiGated: async (_snapshot: unknown, _latest: unknown, run: (snapshot: unknown, signal: AbortSignal) => Promise<string>, signal: AbortSignal) => run(snapshot, signal),
    clearIssue() {}, refreshHomeViews() {}, reportLocalAiWorkflowIssue() {},
  });
  return {
    plugin, choice, previewShown, notices,
    run: () => plugin.improveNoteFormatting(new TestFile()),
    get modal() { return modal; },
    get writes() { return writes; },
    get current() { return current; },
    changeNote(value: string) { current = value; },
  };
}

test("formatting writes only after explicit confirmation and retains the CAS/unload guards", async () => {
  for (const action of ["apply", "dismiss", "unload", "conflict"] as const) {
    const h = formattingActionHarness();
    const pending = h.run();
    await h.previewShown.promise;
    assert.equal(h.writes, 0, "showing a generated preview must not write the note");
    assert.equal(h.plugin.captureActive, false);
    assert.equal(h.plugin.captureCancelable, false);
    assert.equal(h.plugin.captureController, null);
    if (action === "unload") h.plugin.unloaded = true;
    if (action === "conflict") h.changeNote("# Note\n\nUser changed this while reviewing.\n");
    h.choice.resolve(action !== "dismiss");
    await pending;
    assert.equal(h.writes, action === "apply" ? 1 : 0);
    if (action === "apply") {
      assert.equal(h.current, "# Note\n\nFormatted.\n");
      assert.deepEqual(h.notices, ["Formatting applied. Review status is unchanged."]);
    }
    if (action === "conflict") {
      assert.equal(h.modal.state, "conflict");
      assert.match(h.current, /User changed/u);
    }
  }
});

test("formatting no-op, generation failure and cancellation finish without awaiting an apply decision", async () => {
  for (const outcome of ["no-op", "failure", "cancel"] as const) {
    const h = formattingActionHarness(async (source, signal) => {
      if (outcome === "no-op") return source;
      if (outcome === "cancel") { h.plugin.captureController.abort(); signal.throwIfAborted(); }
      throw new Error("private model diagnostic");
    });
    await h.run();
    assert.equal(h.writes, 0);
    assert.equal(h.plugin.captureActive, false);
    assert.equal(h.plugin.captureController, null);
    assert.equal(h.modal.state, outcome === "cancel" ? "finished" : outcome);
    assert.doesNotMatch(h.modal.detail, /private model diagnostic/u);
    assert.equal(h.plugin.processingEvents.at(-1).event, outcome === "cancel" ? "cancelled" : outcome === "failure" ? "error" : "done");
  }
});

test("calendar conflict recheck and note races keep their recovery guidance and stop writes", async () => {
  const { note, external } = conflictFixture();
  for (const failure of [new Error("Calendar permission revoked"), "Calendar permission revoked", new CalendarSnapshotChangedError()]) {
    const h = conflictResolverHarness(note, external);
    let writes = 0;
    if (failure instanceof CalendarSnapshotChangedError) {
      h.plugin.writeCalendarNote = async () => { writes += 1; throw failure; };
    } else h.plugin.readFreshExternalEvent = async () => { throw failure; };
    await assert.rejects(h.plugin.resolveCalendarConflict(note, "external"), (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, failure instanceof CalendarSnapshotChangedError
        ? "The note changed while the conflict was being resolved. Nothing was overwritten. Review the refreshed versions and choose again."
        : "Calendar could not be rechecked safely. Nothing was written: Calendar permission revoked");
      assert.equal(error.cause, failure);
      assert.equal(Object.keys(error).includes("cause"), false);
      return true;
    });
    assert.equal(writes, failure instanceof CalendarSnapshotChangedError ? 1 : 0);
  }
});


test("issue diagnostics keep the safe outer message without serializing private causes", () => {
  for (const cause of [new Error("/Users/synthetic/private-note.md token=qa_synthetic_secret"), "/Users/synthetic/private-note.md token=qa_synthetic_secret"]) {
    const plugin = loadMethods("src/main.ts", ["recordIssue"]);
    plugin.issueSequence = 0;
    const safeMessage = "Calendar could not be checked safely. Nothing was written.";
    assert.equal(plugin.recordIssue("calendar", new Error(safeMessage, { cause })), 1);
    assert.equal(plugin.lastError, safeMessage);
    assert.equal(plugin.lastErrorContext, "calendar");
    const diagnosticFields = JSON.stringify(plugin);
    assert.doesNotMatch(diagnosticFields, /private-note|qa_synthetic_secret|\/Users\/synthetic|"cause"/u);
  }
});


test("linked Save reports a refreshed conflict or read failure instead of silently succeeding", async () => {
  for (const syncState of ["conflict", "error", "unavailable"] as const) {
    const { note } = conflictFixture();
    const event = { ...note, syncState: "clean" as const, conflictExternal: undefined };
    const plugin = loadMethods("src/main.ts", ["saveCalendarEvent"], { linkedEventSaveBlockReason });
    let writes = 0;
    let refreshes = 0;
    Object.assign(plugin, {
      settings: { defaultExternalCalendarId: "cal_1" },
      calendarNoteSnapshotForAction: async () => ({ event, markdown: "exact markdown" }),
      isSelectedWritableCalendar: () => true,
      pushLinkedEventToCalendar: async () => { writes++; return { ...event, syncState }; },
      refreshCalendarEvents: async () => { refreshes++; },
    });
    await assert.rejects(plugin.saveCalendarEvent(event), (error: unknown) => (
      error instanceof CalendarPartialActionError && /Nothing was overwritten.*(?:Review|Sync)/i.test(error.message)
    ));
    assert.equal(writes, 1);
    assert.equal(refreshes, 1);
  }
});

test("read-only conflicts reject note write-back even when a stale descriptor says writable", async () => {
  const { note, external } = conflictFixture();
  const readOnly = { ...external, readOnly: true };
  const harness = conflictResolverHarness({ ...note, conflictExternal: readOnly }, readOnly);
  let pushes = 0;
  harness.plugin.pushLinkedEventToCalendar = async () => { pushes++; return note; };
  await assert.rejects(harness.plugin.resolveCalendarConflict({ ...note, conflictExternal: readOnly }, "vault"), /read-only.*Detach/i);
  assert.equal(pushes, 0);
  assert.equal(harness.writes, 0);
  await harness.plugin.resolveCalendarConflict({ ...note, conflictExternal: readOnly }, "external");
  assert.equal(harness.writes, 1, "the Calendar version can still safely update its vault note");
});

test("fresh read-only status stops direct edits and deletion before changing either copy", async () => {
  const { note, external } = conflictFixture();
  const fresh = { ...external, readOnly: true };
  const plugin = loadMethods("src/main.ts", ["saveCalendarEvent", "detachCalendarEvent"]);
  const linked = { ...note, syncState: "clean", conflictExternal: undefined };
  let writes = 0;
  const write = async () => { writes++; return fresh; };
  Object.assign(plugin, {
    isSelectedWritableCalendar: () => true,
    calendarNoteSnapshotForAction: async () => ({ event: linked, markdown: "original" }),
    readFreshExternalEvent: async () => fresh,
    eventKitBridge: { lookup: async () => fresh, upsert: write, remove: write },
    writeCalendarNote: write, refreshCalendarEvents: async () => {},
  });
  await assert.rejects(plugin.saveCalendarEvent(external), /read-only/i);
  for (const event of [external, linked]) {
    await assert.rejects(plugin.detachCalendarEvent(event, CALENDAR_EVENT_DELETE_CONFIRMATION), /read-only/i);
  }
  assert.equal(writes, 0);
});

test("importing a read-only Calendar conflict keeps the user's note body", async () => {
  const { note, external } = conflictFixture();
  const readOnly = { ...external, readOnly: true };
  const event = { ...note, conflictExternal: readOnly };
  let markdown = `${serializeEventNote(event)}\nUser notes and highlights must remain.\n==Important passage==\n`;
  const harness = conflictResolverHarness(event, readOnly);
  harness.plugin.writeCalendarNote = async (next: CalendarEventRecord) => {
    markdown = updateEventNote(markdown, next);
    return next;
  };
  await harness.plugin.resolveCalendarConflict(event, "external");
  assert.match(markdown, /title: "Calendar version"/);
  assert.match(markdown, /calendar-read-only: true/);
  assert.match(markdown, /User notes and highlights must remain\./);
  assert.match(markdown, /==Important passage==/);
});

test("a newly created Calendar note waits for its indexed file before verifying fresh bytes", async () => {
  class TestFile { path = "Calendar/Events/index-lag.md"; stat = { mtime: 100 }; }
  const file = new TestFile();
  const { note } = conflictFixture();
  let markdown = "";
  let indexed = false;
  let waits = 0;
  const plugin = loadMethods("src/main.ts", ["writeCalendarNote", "readCalendarNoteSnapshotByPath"], {
    normalizeEventKitEvent: (event: CalendarEventRecord) => event,
    serializeEventNote, eventNotePath: () => file.path, TFile: TestFile,
    window: { setTimeout(callback: () => void, delay: number) { waits++; assert.equal(delay, 25); indexed = true; callback(); } },
  });
  Object.assign(plugin, {
    ensureFolder: async () => {}, uniquePath: async () => file.path,
    calendarWriteOverrides: new Map(),
    app: { vault: {
      getFileByPath: () => indexed ? file : null,
      create: async (_path: string, content: string) => { markdown = content; return file; },
    } },
    readCalendarNoteSnapshot: async (indexedFile: TestFile) => {
      assert.equal(indexedFile, file);
      return { event: { ...note, notePath: file.path }, markdown };
    },
  });
  const saved = await plugin.writeCalendarNote({ ...note, notePath: undefined });
  const snapshot = await plugin.readCalendarNoteSnapshotByPath(saved.notePath);
  assert.equal(snapshot.error, undefined);
  assert.equal(snapshot.markdown, markdown);
  assert.equal(waits, 1);
});

test("a deleted staged Calendar note fails closed after bounded indexing retries", async () => {
  class TestFile { path = "Calendar/Events/deleted-stage.md"; stat = { mtime: 100 }; }
  const { note } = conflictFixture();
  let waits = 0;
  let upserts = 0;
  const plugin = loadMethods("src/main.ts", ["pushLinkedEventToCalendar", "readCalendarNoteSnapshotByPath"], {
    normalizeEventKitEvent, serializeEventNote, TFile: TestFile,
    window: { setTimeout(callback: () => void, delay: number) { waits++; assert.equal(delay, 25); callback(); } },
  });
  const staged = { ...note, notePath: "Calendar/Events/deleted-stage.md", syncState: "pending" as const };
  Object.assign(plugin, {
    calendarWriteOverrides: new Map([[staged.notePath, { event: staged, modifiedAt: 100 }]]),
    writeCalendarNote: async () => staged,
    app: { vault: { getFileByPath: () => null } },
    readCalendarNoteSnapshot: async () => assert.fail("missing indexed file must not reuse old bytes"),
    eventKitBridge: { upsert: async () => { upserts++; return note; } },
  });
  await assert.rejects(plugin.pushLinkedEventToCalendar({ ...note, notePath: undefined }), /note no longer exists/);
  assert.equal(waits, 3);
  assert.equal(upserts, 0);

  plugin.calendarWriteOverrides.clear();
  waits = 0;
  const missing = await plugin.readCalendarNoteSnapshotByPath("Calendar/Events/unrelated-missing.md");
  assert.match(missing.error, /no longer exists/);
  assert.equal(waits, 0, "ordinary missing paths must not be delayed");
});

test("a linked Save honors fresh read-only status even when settings still allow writing", async () => {
  const { note, external: previous } = conflictFixture();
  const external = { ...previous, title: "Before", readOnly: true };
  const event: CalendarEventRecord = {
    ...note, title: "Edited note", conflictExternal: undefined, readOnly: false,
    syncState: "clean", syncHash: eventSyncHash(external), externalModifiedAt: external.externalModifiedAt,
  };
  const original = `${serializeEventNote(event)}\nKeep body and ==highlights==.\n`;
  const plugin = loadMethods("src/main.ts", ["pushLinkedEventToCalendar"], {
    normalizeEventKitEvent, serializeEventNote, updateEventNote,
    CalendarSnapshotChangedError, calendarEventVersion, classifyLinkedChange, mergeExternalIntoLinked,
  });
  let staged: CalendarEventRecord | undefined;
  let markdown = original;
  let mutations = 0;
  Object.assign(plugin, {
    writeCalendarNote: async (next: CalendarEventRecord) => {
      staged = next;
      markdown = updateEventNote(markdown, next);
      return next;
    },
    readCalendarNoteSnapshotByPath: async () => ({ event: staged, markdown }),
    readFreshExternalEvent: async () => external,
    isSelectedWritableCalendar: () => true,
    eventKitBridge: { upsert: async () => { mutations++; return external; } },
  });
  const result = await plugin.pushLinkedEventToCalendar(event, original);
  assert.equal(mutations, 0);
  assert.equal(result.syncState, "conflict");
  assert.equal(result.conflictExternal?.readOnly, true);
  assert.match(markdown, /Keep body and ==highlights==\./);
});

test("unknown-write conflicts adopt Calendar without a mutation for either read-only state", async () => {
  for (const readOnly of [false, true]) {
    const { note, external } = conflictFixture();
    const fresh = { ...external, readOnly };
    const event: CalendarEventRecord = {
      ...note, unavailableReason: "write-result-unknown", conflictExternal: fresh,
    };
    const harness = conflictResolverHarness(event, fresh);
    let mutations = 0;
    const written: CalendarEventRecord[] = [];
    let markdown = `${serializeEventNote(event)}\nPreserved body and ==highlight==.\n`;
    harness.plugin.pushLinkedEventToCalendar = async () => { mutations++; return note; };
    harness.plugin.writeCalendarNote = async (next: CalendarEventRecord) => {
      written.push(next);
      markdown = updateEventNote(markdown, next);
      return next;
    };
    await assert.rejects(harness.plugin.resolveCalendarConflict(event, "vault"), CalendarPartialActionError);
    assert.equal(written.length, 0);
    await harness.plugin.resolveCalendarConflict(event, "external");
    assert.equal(mutations, 0);
    assert.equal(written.length, 1);
    assert.equal(written[0]?.syncState, "clean");
    assert.equal(written[0]?.unavailableReason, undefined);
    assert.equal(written[0]?.title, external.title);
    assert.match(markdown, /Preserved body and ==highlight==\./);
  }
});

for (const recovery of ["marker", "pending stage", "legacy create"] as const) {
  for (const readOnly of [false, true]) {
    for (const confirmation of [CALENDAR_DETACH_CONFIRMATION, CALENDAR_EVENT_DELETE_CONFIRMATION]) {
      test(`stale ${confirmation} preserves ${recovery} recovery before any mutation (readOnly=${readOnly})`, async () => {
        const { note, external } = conflictFixture();
        const stale = { ...note, readOnly, conflictExternal: { ...external, readOnly } };
        const current: CalendarEventRecord = {
          ...stale, clientRequestId: "synthetic-unconfirmed-request", conflictExternal: undefined,
          syncState: recovery === "pending stage" ? "pending" : "unavailable",
          unavailableReason: recovery === "marker" ? "write-result-unknown" : undefined,
          pendingDirection: recovery === "pending stage" ? "vault" : undefined,
          ...(recovery === "legacy create" ? { appleItemId: undefined, appleExternalId: undefined } : {}),
        };
        const original = `${serializeEventNote(current)}\nPrivate synthetic body and ==highlight==.\n`;
        let markdown = original;
        let writes = 0;
        let lookups = 0;
        let deletes = 0;
        const plugin = loadMethods("src/main.ts", ["detachCalendarEvent"], { detachLinkedEvent });
        Object.assign(plugin, {
          calendarNoteSnapshotForAction: async () => ({ event: current, markdown }),
          readFreshExternalEvent: async () => { lookups++; return external; },
          isSelectedWritableCalendar: () => true,
          writeCalendarNote: async (next: CalendarEventRecord) => {
            writes++;
            markdown = updateEventNote(markdown, next);
            return next;
          },
          eventKitBridge: { remove: async () => { deletes++; } },
          refreshCalendarEvents: async () => {},
        });
        await assert.rejects(plugin.detachCalendarEvent(stale, confirmation), (error: unknown) => (
          error instanceof CalendarPartialActionError && error.message === CALENDAR_WRITE_RESULT_UNKNOWN_MESSAGE
        ));
        assert.equal(lookups, 0, "reject the fresh unconfirmed record before resolving an external target");
        assert.equal(writes, 0, "keep the recovery reason and request identity in the note");
        assert.equal(deletes, 0);
        assert.equal(markdown, original, "preserve exact body, highlights, and recovery frontmatter");
      });
    }
  }
}

function ws87CalendarHarness() {
  let path = "/private/tmp/owned-version-only-helper";
  const calls: string[] = [];
  const plugin = loadMethods("src/main.ts", ["checkCalendarHelperProtocol", "checkCalendarCompanion", "resetEventKitHelperCompatibility"], {
    EventKitHelperCompatibilityError,
  });
  Object.assign(plugin, {
    unloaded: false, settings: { eventKitHelperPath: path }, calendarLoading: false,
    calendarHelperChecking: false, calendarHelperCheckToken: 0,
    calendarHelperProtocolStatus: "unchecked", calendarHelperProtocolVersion: null,
    calendarFeedback: null, refreshHomeViews() {},
    calendarHelperDiscovery: () => ({ path, source: "custom", status: "ready", available: true }),
    setCalendarFeedback(tone: string, message: string) { plugin.calendarFeedback = { tone, message }; },
    recordIssue() {}, clearIssue() {},
    eventKitBridge: {
      requireCompatibleProtocol: async () => { calls.push("version"); return 3; },
      calendars: async () => assert.fail("Protocol checking must never read Calendar data or request access"),
    },
  });
  return { plugin, calls, changePath(value: string) { path = value; plugin.settings.eventKitHelperPath = value; plugin.resetEventKitHelperCompatibility(); } };
}

test("WS8.7 Check helper verifies only the protocol and leaves Calendar access unverified", async () => {
  const { plugin, calls } = ws87CalendarHarness();
  await plugin.checkCalendarHelperProtocol();
  assert.deepEqual(calls, ["version"]);
  assert.equal(plugin.calendarHelperProtocolStatus, "compatible");
  assert.match(plugin.calendarFeedback.message, /protocol verified/iu);
  assert.match(plugin.calendarFeedback.message, /Calendar access.*not|no Calendar.*requested/iu);
  assert.equal(plugin.calendarHelperChecking, false);
});

test("WS8.7 obsolete helper checks cannot publish after path change, cancellation or unload", async () => {
  for (const invalidation of ["path", "reset", "unload"] as const) {
    const h = ws87CalendarHarness();
    const pending = deferred<number>();
    h.plugin.eventKitBridge.requireCompatibleProtocol = () => pending.promise;
    const checking = h.plugin.checkCalendarHelperProtocol();
    if (invalidation === "path") h.changePath("/private/tmp/new-helper");
    if (invalidation === "reset") h.plugin.resetEventKitHelperCompatibility();
    if (invalidation === "unload") h.plugin.unloaded = true;
    const feedback = h.plugin.calendarFeedback;
    pending.resolve(3);
    await checking;
    assert.equal(h.plugin.calendarHelperProtocolStatus, "unchecked", invalidation);
    assert.equal(h.plugin.calendarFeedback, feedback, invalidation);
  }
});

test("WS8.7 Companion after-install rescan separates missing, failure, unknown and found-unverified", () => {
  for (const status of ["missing", "incompatible", "unknown", "ready"] as const) {
    const { plugin, calls } = ws87CalendarHarness();
    plugin.calendarHelperDiscovery = () => ({ path: "/private/tmp/helper", status, available: status === "ready", message: "controlled identity/check cause" });
    plugin.checkCalendarCompanion(true);
    assert.deepEqual(calls, []);
    assert.equal(plugin.calendarHelperProtocolStatus, status === "incompatible" ? "incompatible" : "unchecked");
    assert.match(plugin.calendarFeedback.message, status === "missing" ? /still not detected/iu
      : status === "incompatible" ? /could not be verified|verification failed/iu
        : status === "unknown" ? /could not be checked|not verified/iu : /found.*not.*verified/iu);
    if (status !== "ready") assert.match(plugin.calendarFeedback.message, /controlled identity\/check cause/iu);
  }
});

test("WS8.7 model post-download recheck preserves missing versus failed or unverified causes", async () => {
  for (const code of ["selected_model_missing", "model_unavailable", "daemon_unreachable"] as const) {
    const { plugin, vaultCalls } = localSetupHarness({ name: "qwen3:4b-instruct", capabilities: ["completion"] });
    plugin.ollamaLocalClient.show = async () => { throw new LocalAiError(code, `controlled ${code} cause`); };
    await plugin.checkLocalAiConnection("models");
    const feedback = plugin.feedback.at(-1);
    assert.match(feedback, code === "selected_model_missing" ? /still not detected/iu : /installation.*not verified/iu);
    assert.match(feedback, new RegExp(`controlled ${code} cause`, "u"));
    assert.deepEqual(vaultCalls, []);
    assert.equal(plugin.settings.aiModel, "qwen3:4b-instruct");
  }
});

test("WS8.7 Ollama post-install recheck verifies the service separately from an empty model catalog", async () => {
  const { plugin } = localSetupHarness({ name: "qwen3:4b-instruct", capabilities: ["completion"] });
  plugin.ollamaLocalClient.tags = async () => [];
  await plugin.checkLocalAiConnection("ollama");
  assert.match(plugin.feedback.at(-1), /Ollama.*detected.*http:\/\/localhost:11434/iu);
  assert.match(plugin.feedback.at(-1), /no local models|0 installed models/iu);
  assert.equal(plugin.localAiState.connectionCode, "no_models_installed");
});

test("WS8.7 post-install checks do not overwrite a newer endpoint or model selection", async () => {
  for (const reason of ["host", "model", "embedding-model"] as const) {
    const { plugin } = localSetupHarness({ name: "qwen3:4b-instruct", capabilities: ["completion"] });
    const pending = deferred<{ version: string }>();
    plugin.ollamaLocalClient.version = () => pending.promise;
    const checking = plugin.checkLocalAiConnection("models");
    plugin.invalidateLocalAiState(reason);
    const feedbackCount = plugin.feedback.length;
    pending.resolve({ version: "0.40.26" });
    await checking;
    assert.equal(plugin.feedback.length, feedbackCount, reason);
    assert.equal(plugin.localAiFeedback, null, reason);
  }
});

test("WS8.7 protocol failure retains its cause without any Calendar reads", async () => {
  for (const error of [new EventKitHelperCompatibilityError(2), new Error("EventKit helper returned invalid JSON"), new Error("controlled helper exit 1")]) {
    const { plugin } = ws87CalendarHarness();
    plugin.eventKitBridge.requireCompatibleProtocol = async () => { throw error; };
    await plugin.checkCalendarHelperProtocol();
    assert.equal(plugin.calendarHelperProtocolStatus, error instanceof EventKitHelperCompatibilityError ? "incompatible" : "unchecked");
    assert.ok(plugin.calendarFeedback.message.includes(error.message));
    assert.match(plugin.calendarFeedback.message, /No Calendar access was requested/u);
    assert.equal(plugin.calendarHelperChecking, false);
  }
});

test("WS8.7 post-install recheck distinguishes API failure from model absence and inspection unknowns", async () => {
  for (const code of ["version_unavailable", "status_unavailable", "provider_catalog_unavailable", "daemon_unreachable"] as const) {
    const { plugin } = localSetupHarness({ name: "qwen3:4b-instruct", capabilities: ["completion"] });
    const method = code === "status_unavailable" ? "status" : code === "provider_catalog_unavailable" ? "tags" : "version";
    plugin.ollamaLocalClient[method] = async () => { throw new LocalAiError(code, `precise ${code} cause`); };
    await plugin.checkLocalAiConnection("ollama");
    assert.match(plugin.feedback.at(-1), /Ollama installation is not verified/u);
    assert.match(plugin.feedback.at(-1), new RegExp(`precise ${code} cause`, "u"));
    assert.doesNotMatch(plugin.feedback.at(-1), /model.*not installed|Ollama.*not installed/iu);
  }
});

test("WS8.7 unknown cloud status requires direct local-model inspection and does not mean missing installation", async () => {
  const { plugin, calls } = localSetupHarness({ name: "qwen3:4b-instruct", capabilities: ["completion"] });
  plugin.ollamaLocalClient.status = async () => ({ cloud: null });
  await plugin.checkLocalAiConnection("models");
  assert.match(plugin.feedback.at(-1), /Selected local models detected/u);
  assert.ok(calls.some((value) => value.startsWith("show:")));
  assert.equal(plugin.localAiState.workflows.qa.code, "ready");
});

test("WS8.7 service-only after-install recheck never implies selected-model verification", async () => {
  const { plugin, calls } = localSetupHarness({ name: "qwen3:4b-instruct", capabilities: ["completion"] });
  await plugin.checkLocalAiConnection("ollama");
  assert.equal(calls.some((value) => value.startsWith("show:")), false);
  assert.equal(plugin.localAiState.workflows.qa.code, "unchecked");
  assert.equal(plugin.localAiState.connectionCode, "ready");
  assert.equal(plugin.localAiState.daemonCode, "unchecked");
  assert.match(plugin.localAiState.daemonDetail, /service.*responding.*selected.*not.*verified/iu);
  assert.doesNotMatch(plugin.localAiState.daemonDetail, /models are ready/iu);
  const summary = plugin.localAiSummaries.get("http://localhost:11434");
  assert.doesNotMatch(summary.daemonDetail, /selected models are ready/iu);
  assert.match(plugin.feedback.at(-1), /Run Check setup to verify the selected models/u);
  assert.doesNotMatch(plugin.feedback.at(-1), /selected models.*ready/iu);
});

test("WS8.7 changed endpoint or model tuple rejects late results even before its invalidation callback", async () => {
  for (const field of ["ollamaHost", "aiModel", "embeddingModel"] as const) {
    const { plugin } = localSetupHarness({ name: "qwen3:4b-instruct", capabilities: ["completion"] });
    const pending = deferred<{ version: string }>();
    plugin.ollamaLocalClient.version = () => pending.promise;
    const checking = plugin.checkLocalAiConnection("models");
    plugin.settings[field] = field === "ollamaHost" ? "http://127.0.0.1:11999" : "other:local";
    const count = plugin.feedback.length;
    pending.resolve({ version: "0.40.26" });
    await checking;
    assert.equal(plugin.feedback.length, count, field);
    assert.equal(plugin.localAiSummaries.size, 0, field);
  }
});

test("WS8.7 typed model inspection failures containing missing words are never recast as model absence", async () => {
  const { plugin } = localSetupHarness({ name: "qwen3:4b-instruct", capabilities: ["completion"] });
  const failure = new LocalAiError("model_unavailable", "metadata field missing from incompatible response");
  plugin.ollamaLocalClient.show = async () => { throw failure; };
  await assert.rejects(plugin.safeShowModel("http://localhost:11434", "qwen3:4b-instruct"), (error: unknown) => error === failure);
});

test("WS8.7 embedding post-download recheck keeps its own unknown/missing/failure result and selection scope", async () => {
  for (const code of ["selected_model_missing", "model_unavailable", "daemon_unreachable"] as const) {
    const { plugin } = localSetupHarness({ name: "qwen3:4b-instruct", capabilities: ["completion"] });
    plugin.ollamaLocalClient.show = async () => { throw new LocalAiError(code, `embedding ${code} cause`); };
    await plugin.testLocalEmbeddings(true);
    assert.equal(plugin.localAiEmbeddingProbe.code, code);
    assert.match(plugin.feedback.at(-1), code === "selected_model_missing" ? /still not detected/iu : /installation is not verified/iu);
    assert.match(plugin.feedback.at(-1), new RegExp(`embedding ${code} cause`, "u"));
  }
  const { plugin } = localSetupHarness({ name: "qwen3:4b-instruct", capabilities: ["completion"] });
  const pending = deferred<{ version: string }>();
  plugin.ollamaLocalClient.version = () => pending.promise;
  const checking = plugin.testLocalEmbeddings(true);
  plugin.settings.embeddingModel = "new-embedding:local";
  const count = plugin.feedback.length;
  pending.resolve({ version: "0.40.26" });
  await checking;
  assert.equal(plugin.localAiEmbeddingProbe, null);
  assert.equal(plugin.feedback.length, count);
  assert.equal(plugin.localAiSummaries.size, 0);
});

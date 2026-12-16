import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { recordFromFrontmatter, serializeEventNote } from "../src/event-note.ts";
import { emptyReviewState, type EnrichmentReviewState } from "../src/enrichment/workflow.ts";
import { buildHomeNoteSnapshot, homeNoteDisplayTime, type HomeNoteFileLike } from "../src/home-note-list.ts";
import { isOmdInboxNote, setOmdHomeStatusInMarkdown } from "../src/inbox.ts";
import type { CalendarEventRecord } from "../src/model.ts";
import { prepareRedditTextCapture } from "../src/reddit-capture.ts";

const CAPTURED = "2026-12-06T09:30:32.625187Z";
const NOW = Date.parse("2026-12-07T12:00:00Z");
const routes = [
  {
    name: "sampled b4 engine URL output",
    path: "Sources/Web/fixture.md",
    markdown: readFileSync(new URL("./fixtures/source-metadata/engine-url-b4.md", import.meta.url), "utf8"),
    method: undefined,
  },
  {
    name: "current Reddit pasted text",
    ...prepareRedditTextCapture(
      "https://www.reddit.com/r/example/comments/abc123/a_post/?share=1",
      "A synthetic Reddit post",
      "Original pasted text.\n\n==Keep this highlight.==\n\n> Selected quotation with 中文.",
      ["research"],
      new Date(CAPTURED),
    ),
    method: "pasted_text",
  },
  {
    name: "PR29 candidate rendered clip",
    path: "Sources/Web/Clippings/fixture.md",
    markdown: readFileSync(new URL("./fixtures/source-metadata/clipper-candidate.md", import.meta.url), "utf8"),
    method: "web_clipper",
  },
];

for (const route of routes) {
  test(`${route.name}: existing metadata and body survive Inbox status changes`, () => {
    const before = fixtureNote(route.markdown);
    assert.equal(before.frontmatter.capture_method, route.method);
    assert.equal(typeof before.frontmatter.source_url, "string");
    assert.equal(typeof before.frontmatter.captured_at, "string");

    const marked = setOmdHomeStatusInMarkdown(route.markdown, "inbox");
    const inbox = fixtureNote(marked);
    assert.equal(isOmdInboxNote(route.path, inbox.frontmatter), true);
    const rows = buildHomeNoteSnapshot([file(route.path)], () => ({ frontmatter: inbox.frontmatter }), NOW);
    assert.equal(rows[0]!.inbox, true);
    assert.equal(homeNoteDisplayTime(rows[0]!, "inbox").timestamp, Date.parse(String(before.frontmatter.captured_at)));

    const reviewed = fixtureNote(setOmdHomeStatusInMarkdown(marked, "reviewed"));
    assert.equal(isOmdInboxNote(route.path, reviewed.frontmatter), false);
    assert.equal(inbox.body, before.body);
    assert.equal(reviewed.body, before.body);
    assert.deepEqual(withoutStatus(inbox.frontmatter), withoutStatus(before.frontmatter));
    assert.deepEqual(withoutStatus(reviewed.frontmatter), withoutStatus(before.frontmatter));
    assert.equal(setOmdHomeStatusInMarkdown(marked, "inbox"), marked);
  });
}

test("minimal Inbox adoption requires workflow status or the legacy folder, not all source properties", () => {
  const metadataOnly = { source_url: "https://example.test/article", captured_at: CAPTURED, capture_method: "unknown-legacy-method" };
  assert.equal(isOmdInboxNote("Notes/source.md", metadataOnly), false);
  assert.equal(isOmdInboxNote("Notes/minimal.md", { omd_home_status: "inbox" }), true);
  assert.equal(isOmdInboxNote("Inbox/legacy.md", {}), true);
  assert.equal(isOmdInboxNote("Inbox/legacy.md", { ...metadataOnly, omd_home_status: "reviewed" }), false);
  const legacy = "\uFEFF---\r\nlegacy_source: old-reader\r\ncaptured: yesterday\r\n---\r\nOriginal ==highlight==.\r\n";
  const marked = setOmdHomeStatusInMarkdown(legacy, "inbox");
  assert.equal(fixtureNote(marked).body, fixtureNote(legacy).body);
  assert.equal(fixtureNote(marked).frontmatter.legacy_source, "old-reader");
  assert.equal(fixtureNote(marked).frontmatter.captured, "yesterday");
  assert.equal(fixtureNote(marked).frontmatter.captured_at, undefined);
  assert.equal(fixtureNote(marked).frontmatter.source_url, undefined);
});

test("a needed status change normalizes mixed frontmatter note newlines while keeping body text and highlights", () => {
  const original = "\uFEFF---\r\nlegacy_source: old-reader\nomd_home_status: inbox\r\n---\nOriginal ==highlight==.\r\n\n> 中文 quotation.\n";
  assert.equal(setOmdHomeStatusInMarkdown(original, "inbox"), original);

  const reviewed = setOmdHomeStatusInMarkdown(original, "reviewed");
  assert.equal(reviewed, "\uFEFF---\r\nlegacy_source: old-reader\r\nomd_home_status: reviewed\r\n---\r\nOriginal ==highlight==.\r\n\r\n> 中文 quotation.\r\n");
  const before = fixtureNote(original);
  const after = fixtureNote(reviewed);
  assert.equal(after.body.replaceAll("\r\n", "\n"), before.body.replaceAll("\r\n", "\n"));
  assert.deepEqual(withoutStatus(after.frontmatter), withoutStatus(before.frontmatter));
  assert.equal(after.frontmatter.omd_home_status, "reviewed");
});

test("capture offsets and legacy parsed Date/epoch values identify the same instant without rewriting metadata", () => {
  const instant = Date.parse(CAPTURED);
  const values: unknown[] = [CAPTURED, "2026-12-06T22:30:32.625187+13:00", new Date(instant), instant];
  for (const captured_at of values) {
    const metadata = Object.freeze({ omd_home_status: "inbox", captured_at });
    const row = buildHomeNoteSnapshot([file("Notes/time.md")], () => ({ frontmatter: metadata }), NOW)[0]!;
    assert.deepEqual(homeNoteDisplayTime(row, "inbox"), { timestamp: instant, kind: "captured" });
    assert.deepEqual(homeNoteDisplayTime(row, "recent"), { timestamp: 2000, kind: "updated" });
    assert.equal(metadata.captured_at, captured_at);
  }
});

test("missing or unreliable capture times use file fallbacks while preserving old fields", () => {
  for (const captured_at of [undefined, null, "yesterday", "2026-12-06 09:30:32", "2099-01-01T00:00:00Z", 0]) {
    const metadata = Object.freeze({ omd_home_status: "inbox", captured_at, captured: "legacy custom field" });
    const row = buildHomeNoteSnapshot([file("Notes/old.md")], () => ({ frontmatter: metadata }), NOW)[0]!;
    assert.deepEqual(homeNoteDisplayTime(row, "inbox"), { timestamp: 1000, kind: "captured" });
    assert.equal(metadata.captured, "legacy custom field");
  }
  const noCreationTime = { ...file("Notes/no-ctime.md"), stat: { ctime: 0, mtime: 2000 } };
  const row = buildHomeNoteSnapshot([noCreationTime], () => ({ frontmatter: { omd_home_status: "inbox" } }), NOW)[0]!;
  assert.deepEqual(homeNoteDisplayTime(row, "inbox"), { timestamp: 2000, kind: "updated" });
});

test("calendar event, occurrence, external modification and sync instants remain separate through serialization and record parsing", () => {
  const event: CalendarEventRecord = {
    id: "evt_synthetic", title: "A recurring meeting", calendar: "Fixture", source: "linked", allDay: false,
    start: "2026-12-10T10:00:00+13:00", end: "2026-12-10T11:00:00+13:00",
    occurrenceDate: "2026-12-10T09:00:00+13:00", externalModifiedAt: "2026-12-06T08:00:00Z",
    lastSyncedAt: "2026-12-06T08:05:00Z", vaultModifiedAt: "2026-12-06T08:04:00Z",
    externalStartHint: "2026-12-10T09:00:00+13:00", appleCalendarId: "fixture-calendar", appleItemId: "fixture-item",
  };
  const serialized = serializeEventNote(event);
  const frontmatter = fixtureNote(serialized).frontmatter;
  const restored = recordFromFrontmatter("Calendar/Events/synthetic.md", frontmatter)!;
  assert.equal(restored.start, event.start);
  assert.equal(restored.end, event.end);
  assert.equal(restored.occurrenceDate, event.occurrenceDate);
  assert.equal(restored.externalModifiedAt, event.externalModifiedAt);
  assert.equal(restored.lastSyncedAt, event.lastSyncedAt);
  assert.equal(restored.vaultModifiedAt, undefined);
  assert.equal(restored.externalStartHint, undefined);
  assert.equal(frontmatter.captured_at, undefined);
  assert.equal(frontmatter["vault-modified-at"], undefined);
  assert.equal(frontmatter["external-start-hint"], undefined);
});

test("ordinary Review opens each intake note idle without starting Capture, URL fetching, model work or vault writes", async () => {
  const opened: string[] = [];
  const bound: EnrichmentReviewState[] = [];
  const forbiddenCalls: string[] = [];
  const forbidden = (name: string) => (): never => {
    forbiddenCalls.push(name);
    throw new Error(`Unexpected side effect: ${name}`);
  };
  class ReviewView {
    bindTarget(state: EnrichmentReviewState): void { bound.push(state); }
  }
  const view = new ReviewView();
  const plugin = {
    settings: { localWritingModel: "", ollamaHost: "http://localhost:11434" },
    captureActive: false,
    enrichmentActive: false,
    refreshHomeViews() {},
    requireReadyOmdExecutable: forbidden("OMD process/readiness"),
    runLocalAiGated: forbidden("AI gate"),
    capture: forbidden("Capture"),
    omdEnrichmentRunner: { run: forbidden("AI generation"), cancel: forbidden("AI cancellation") },
    app: {
      workspace: {
        async openLinkText(path: string) { opened.push(path); },
        async ensureSideLeaf() { return { view, async loadIfDeferred() {} }; },
      },
      vault: new Proxy({}, { get: (_, key) => forbidden(`vault.${String(key)}`) }),
    },
  };
  const source = readFileSync(new URL("../src/enrichment/controller.ts", import.meta.url), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  const dependencies: Record<string, unknown> = {
    obsidian: { Notice: forbidden("unexpected notice"), TFile: class {} },
    "./workflow.ts": { emptyReviewState },
    "./review-view.ts": { ENRICHMENT_REVIEW_VIEW_TYPE: "omd-enrichment-review", EnrichmentReviewView: ReviewView },
  };
  const exports: Record<string, unknown> = {};
  new Function("require", "exports", "fetch", compiled)(
    (name: string) => dependencies[name] ?? new Proxy({}, { get: (_, key) => forbidden(`${name}:${String(key)}`) }),
    exports,
    forbidden("network fetch"),
  );
  const Controller = exports.EnrichmentWorkflowController as new (plugin: unknown) => {
    review(file: { path: string; extension: string }): Promise<void>;
    phase: string;
  };
  // Use a fresh controller for each independent ordinary Review; switching between
  // active panes has separate cancellation behavior covered by workflow tests.
  for (const route of routes) {
    const controller = new Controller(plugin);
    await controller.review({ path: route.path, extension: "md" });
    assert.equal(controller.phase, "idle");
    assert.equal(plugin.enrichmentActive, false);
  }
  assert.deepEqual(opened, routes.map((route) => route.path));
  assert.deepEqual(bound.map((state) => state.phase), ["idle", "idle", "idle"]);
  assert.deepEqual(forbiddenCalls, []);
});

function file(path: string): HomeNoteFileLike {
  return { path, basename: "fixture", parent: { path: "Sources" }, stat: { ctime: 1000, mtime: 2000 } };
}

function withoutStatus(frontmatter: Record<string, unknown>): Record<string, unknown> {
  const { omd_home_status: _status, ...sourceFields } = frontmatter;
  return sourceFields;
}

// Fixture-only scalar/list decoder, not a substitute for Obsidian's YAML parser.
// It rejects any syntax outside these synthetic/JSON-quoted fixture values.
function fixtureNote(markdown: string): { frontmatter: Record<string, unknown>; body: string } {
  const match = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---((?:\r?\n)[\s\S]*)$/u.exec(markdown);
  assert.ok(match, "Fixture must have a closed initial frontmatter block");
  const frontmatter: Record<string, unknown> = {};
  let listKey: string | null = null;
  for (const line of match[1]!.split(/\r?\n/u)) {
    const listItem = /^  - (.+)$/u.exec(line);
    if (listItem && listKey) {
      (frontmatter[listKey] as unknown[]).push(JSON.parse(listItem[1]!) as unknown);
      continue;
    }
    const field = /^([\w-]+):(?: (.*))?$/u.exec(line);
    assert.ok(field, `Unsupported fixture YAML: ${line}`);
    const [, key, raw] = field;
    if (raw === undefined || raw === "") {
      frontmatter[key!] = [];
      listKey = key!;
    } else {
      listKey = null;
      if (/^(?:"|\[|true$|false$|null$|-?\d)/u.test(raw)) {
        frontmatter[key!] = JSON.parse(raw) as unknown;
      } else {
        assert.match(raw, /^[\w -]+$/u);
        frontmatter[key!] = raw;
      }
    }
  }
  return { frontmatter, body: match[2]! };
}

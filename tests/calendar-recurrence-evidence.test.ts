import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import ts from "typescript";
import { calendarFetchWindow, summarizeCalendarSync } from "../src/calendar-sync.ts";
import type { CalendarSyncSummary } from "../src/calendar-sync.ts";
import type { CalendarEventRecord } from "../src/model.ts";

const kit = resolve("scripts/calendar-qa-kit");
const script = join(kit, "tools/n05-external-snapshot.sh");
const python = execFileSync("python3", ["-c", "import sys;print(sys.executable)"], { encoding: "utf8" }).trim();
const calendarId = "synthetic-external";
const oldTitle = "OMD QA recurrence external";
const newTitle = "OMD QA external 3 onward";

function occurrences(edited = false): CalendarEventRecord[] {
  return Array.from({ length: 6 }, (_, index) => {
    const start = new Date(Date.UTC(2027, 0, 5 + 7 * index, 23)).toISOString();
    const series = edited && index >= 2 ? "split-series" : "original-series";
    return {
      id: `apple:${series}:occurrence:${Date.parse(start)}`,
      title: edited && index >= 2 ? newTitle : oldTitle,
      start, end: new Date(Date.parse(start) + 3600000).toISOString(),
      allDay: false, calendar: "OMD QA Future External", source: "external",
      appleCalendarId: calendarId, appleItemId: series,
      appleExternalId: `${series}@omd-home.invalid`, occurrenceDate: start,
      externalModifiedAt: "2026-12-19T12:00:00Z",
    };
  });
}

function setup(t: { after: (callback: () => void) => void }) {
  const root = mkdtempSync(join(tmpdir(), "omd recurrence evidence "));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const work = join(root, "private evidence");
  mkdirSync(work, { mode: 0o700 });
  const probe = join(root, "harmless-permission-probe");
  writeFileSync(probe, "", { mode: 0o600 });
  chmodSync(probe, 0o600);
  const supportsPrivateStorage = (statSync(probe).mode & 0o777) === 0o600 && (statSync(work).mode & 0o777) === 0o700;
  rmSync(probe);
  const statePath = join(root, "state.json");
  const callsPath = join(root, "calls.jsonl");
  const helper = join(root, "fake helper");
  writeFileSync(helper, `#!${process.execPath}
const fs = require('node:fs');
const args = process.argv.slice(2);
fs.appendFileSync(process.env.QA_CALLS, JSON.stringify(args) + '\\n');
const state = JSON.parse(fs.readFileSync(process.env.QA_STATE, 'utf8'));
if(args[0] === 'calendars') console.log(JSON.stringify({ok:true,calendars:state.calendars}));
else if(args[0] === 'events') console.log(JSON.stringify({ok:true,events:state.events}));
else process.exit(9);
`);
  chmodSync(helper, 0o755);
  const state = {
    calendars: [{ id: calendarId, title: "OMD QA Future External", allowsModifications: true }],
    events: occurrences(),
  };
  const save = () => writeFileSync(statePath, JSON.stringify(state));
  save();
  const env = { ...process.env, OMD_CALENDAR_HELPER: helper, OMD_QA_WORK: work, OMD_QA_PYTHON: python, QA_STATE: statePath, QA_CALLS: callsPath };
  const run = (...args: string[]) => spawnSync("/bin/sh", [script, ...args], { env, encoding: "utf8" });
  const calls = () => existsSync(callsPath) ? readFileSync(callsPath, "utf8").trim().split("\n").map(line => JSON.parse(line) as string[]) : [];
  const stage = (name: string) => join(work, "evidence/n05-external", name);
  return { state, save, run, calls, stage, work, root, supportsPrivateStorage };
}

function privateStorageOrRefusal(t: test.TestContext, s: ReturnType<typeof setup>) {
  if (s.supportsPrivateStorage) return true;
  const result = s.run("before-edit");
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /private.*permissions|private.*0600/iu);
  assert.deepEqual(s.calls(), []);
  assert.equal(existsSync(s.stage("before-edit")), false);
  t.diagnostic("Private 0600 storage is unsupported on this filesystem; verified fail-closed with no helper calls. Positive snapshot stage/permission checks require the POSIX CI run.");
  return false;
}

test("external recurrence has its own UID and six fixed occurrences instead of reusing QA A identity", () => {
  const original = readFileSync(join(kit, "fixtures/recurrence.ics"), "utf8");
  const external = readFileSync(join(kit, "fixtures/future-external.ics"), "utf8");
  const originalIds = [...original.matchAll(/^UID:(.+)\r$/gmu)].map(match => match[1]);
  const externalIds = [...external.matchAll(/^UID:(.+)\r$/gmu)].map(match => match[1]);
  assert.equal(externalIds.length, 1);
  assert.equal(originalIds.includes(externalIds[0]), false);
  assert.match(external, /^BEGIN:VCALENDAR\r\n/u);
  assert.doesNotMatch(external.replace(/\r\n/gu, ""), /\n/u);
  assert.match(external, /SUMMARY:OMD QA recurrence external\r\n/u);
  assert.match(external, /DTSTART:20270105T230000Z\r\n/u);
  assert.equal((external.match(/RRULE:FREQ=WEEKLY;COUNT=6\r\n/gu) ?? []).length, 1);
});

test("N05-B refuses storage that cannot guarantee private permissions before reading Calendar", t => {
  const s = setup(t);
  chmodSync(s.work, 0o777);
  const result = s.run("before-edit");
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /private.*permissions|private.*0600/iu);
  assert.deepEqual(s.calls(), []);
  assert.equal(existsSync(join(s.stage("before-edit"), "calendars.json")), false);
  assert.equal(existsSync(join(s.stage("before-edit"), "events.json")), false);
});

test("N05-B snapshots are read-only, private, ordered and preserve each stage without overwrite", (t) => {
  const s = setup(t);
  if (!privateStorageOrRefusal(t, s)) return;
  assert.equal(s.run("before-edit").status, 0);
  assert.equal(statSync(s.stage("before-edit")).mode & 0o777, 0o700);
  const before = readFileSync(join(s.stage("before-edit"), "events.json"), "utf8");
  assert.notEqual(s.run("before-edit").status, 0);
  assert.equal(readFileSync(join(s.stage("before-edit"), "events.json"), "utf8"), before);
  s.state.events = occurrences(true);
  s.save();
  for (const name of ["after-edit", "after-sync"]) {
    const result = s.run(name);
    assert.equal(result.status, 0, result.stderr);
    const summary = JSON.parse(readFileSync(join(s.stage(name), "summary.json"), "utf8"));
    assert.equal(summary.matches_expected, true);
    assert.equal(summary.stage, name);
    assert.equal(summary.event_count, 6);
    assert.equal(summary.calendar_id, calendarId);
    assert.deepEqual(summary.missing_starts, []);
    assert.equal(statSync(join(s.stage(name), "events.json")).mode & 0o777, 0o600);
  }
  assert.deepEqual(s.calls(), Array.from({ length: 3 }, () => [
    ["calendars"],
    ["events", "--start", "2027-01-01T00:00:00Z", "--end", "2027-03-01T00:00:00Z", "--calendars", calendarId],
  ]).flat());
});

test("N05-B missing earlier occurrences are preserved as source evidence and never repaired", (t) => {
  const s = setup(t);
  if (!privateStorageOrRefusal(t, s)) return;
  assert.equal(s.run("before-edit").status, 0);
  s.state.events = occurrences(true).slice(2);
  s.save();
  const result = s.run("after-edit");
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /source snapshot.*do not reimport|do not reimport.*source snapshot/iu);
  const summary = JSON.parse(readFileSync(join(s.stage("after-edit"), "summary.json"), "utf8"));
  assert.equal(summary.matches_expected, false);
  assert.equal(summary.event_count, 4);
  assert.equal(summary.missing_starts.length, 2);
  assert.equal(JSON.parse(readFileSync(join(s.stage("after-edit"), "events.json"), "utf8")).events.length, 4);
  assert.ok(s.calls().every(args => ["calendars", "events"].includes(args[0])));
});

test("N05-B rejects invalid stages, missing prior evidence, duplicate names and nonwritable calendars", (t) => {
  for (const condition of ["stage", "sequence", "duplicate", "readonly"]) {
    const s = setup(t);
    if (condition === "duplicate") s.state.calendars.push({ ...s.state.calendars[0], id: "other-id" });
    if (condition === "readonly") s.state.calendars[0].allowsModifications = false;
    s.save();
    assert.notEqual(s.run(condition === "stage" ? "invalid" : condition === "sequence" ? "after-sync" : "before-edit").status, 0, condition);
    assert.ok(s.calls().every(args => args[0] === "calendars"), condition);
    if (["stage", "sequence"].includes(condition)) assert.equal(s.calls().length, 0, condition);
  }
});

test("Calendar review - N05-B must stop if the after-edit snapshot failed", (t) => {
  const s = setup(t);
  if (!privateStorageOrRefusal(t, s)) return;
  assert.equal(s.run("before-edit").status, 0);
  s.state.events = occurrences(true).slice(2);
  s.save();
  assert.notEqual(s.run("after-edit").status, 0);
  const previousCalls = s.calls();
  s.state.events = occurrences(true);
  s.save();
  const result = s.run("after-sync");
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /after-edit snapshot failed/i);
  assert.deepEqual(s.calls(), previousCalls);
  assert.equal(existsSync(s.stage("after-sync")), false);
});

test("N05-B refuses a calendar identity switch between stages before reading its events", (t) => {
  const s = setup(t);
  if (!privateStorageOrRefusal(t, s)) return;
  assert.equal(s.run("before-edit").status, 0);
  s.state.calendars[0].id = "replacement-calendar";
  s.save();
  const result = s.run("after-edit");
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /calendar identity changed/iu);
  assert.deepEqual(s.calls().at(-1), ["calendars"]);
});

test("production Calendar refresh retains old and split future occurrences without writing", async () => {
  const syntax = ts.createSourceFile("src/main.ts", readFileSync("src/main.ts", "utf8"), ts.ScriptTarget.Latest, true);
  const member = syntax.statements.flatMap(node => ts.isClassDeclaration(node) ? [...node.members] : [])
    .find(node => node.name?.getText(syntax) === "performCalendarRefresh");
  assert.ok(member);
  const compiled = ts.transpileModule(`class Harness { ${member.getText(syntax)} }`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  interface RefreshHarness {
    calendarEvents: CalendarEventRecord[];
    performCalendarRefresh(reconcile: boolean): Promise<CalendarSyncSummary>;
  }
  const events = occurrences(true);
  const fixedWindow = calendarFetchWindow([], new Date("2026-12-19T09:00:00Z"));
  assert.ok(events.every(event => event.start >= fixedWindow.start && event.start < fixedWindow.end));
  for (const reconcile of [false, true]) {
    const plugin = new Function("Platform", "calendarFetchWindow", "summarizeCalendarSync", `${compiled}\nreturn new Harness();`)(
      { isMacOS: true }, () => fixedWindow, summarizeCalendarSync,
    ) as RefreshHarness;
    let fetches = 0;
    let writes = 0;
    Object.assign(plugin, {
      app: { vault: { getMarkdownFiles: () => [] } },
      settings: { selectedCalendarIds: [calendarId] },
      hasEventKitHelper: () => true,
      eventKitBridge: {
        events: async () => { fetches++; return events; },
        upsert: async () => { writes++; assert.fail("Unexpected recurrence write"); },
        remove: async () => { writes++; assert.fail("Unexpected recurrence deletion"); },
      },
      calendarWriteOverrides: new Map(), calendarEvents: [],
      clearIssue() {}, recordIssue() { assert.fail("Unexpected recurrence issue"); }, refreshOpenViews() {},
    });
    assert.deepEqual(await plugin.performCalendarRefresh(reconcile), { conflicts: 0, unavailable: 0, errors: 0, pending: 0 });
    assert.deepEqual(plugin.calendarEvents, events);
    assert.equal(new Set(plugin.calendarEvents.map(event => event.id)).size, 6);
    assert.deepEqual(plugin.calendarEvents.map(event => event.title), [oldTitle, oldTitle, newTitle, newTitle, newTitle, newTitle]);
    assert.equal(fetches, 1);
    assert.equal(writes, 0);
  }
});


test("N05-B refuses symlinked evidence directories before reading Calendar", (t) => {
  for (const condition of ["work", "evidence", "base"]) {
    const s = setup(t);
    const outside = join(s.root, "unrelated directory");
    mkdirSync(outside);
    if (condition === "work") {
      rmSync(s.work, { recursive: true });
      symlinkSync(outside, s.work);
    } else if (condition === "evidence") {
      symlinkSync(outside, join(s.work, "evidence"));
    } else {
      mkdirSync(join(s.work, "evidence"));
      symlinkSync(outside, join(s.work, "evidence/n05-external"));
    }
    const result = s.run("before-edit");
    assert.notEqual(result.status, 0, condition);
    assert.match(result.stderr, /must not be a symlink/u, condition);
    assert.deepEqual(s.calls(), [], condition);
    assert.equal(existsSync(join(outside, "before-edit")), false, condition);
  }
});

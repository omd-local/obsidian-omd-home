import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

const kitSource = resolve("scripts/calendar-qa-kit");
const hostPython = execFileSync("python3", ["-c", "import sys;print(sys.executable)"], { encoding: "utf8" }).trim();

type Event = Record<string, unknown>;
function setup(t: { after: (callback: () => void) => void }, mode = "normal") {
  const root = mkdtempSync(join(tmpdir(), "omd QA kit "));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  // A copied, pip-free venv models a separately installed runtime on both CI and macOS.
  // Passing Linux's /usr/bin/python3 directly would intentionally trigger the macOS stub guard.
  const runtime = join(root, "installed Python");
  execFileSync(hostPython, ["-m", "venv", "--without-pip", "--copies", runtime]);
  const python = realpathSync(join(runtime, "bin/python3"));
  const bundle = join(root, "helper bundle");
  mkdirSync(bundle);
  const kit = join(bundle, "calendar-qa");
  cpSync(kitSource, kit, { recursive: true });
  writeFileSync(join(bundle, "build-info.json"), JSON.stringify({ source_commit: "0d9153c544b1a381ca990665e370f574182a8735" }));
  const helper = join(bundle, "omd-eventkit");
  writeFileSync(helper, `#!${process.execPath}
const fs = require('node:fs');
const path = require('node:path');
const root = process.env.QA_FAKE_ROOT;
const statePath = path.join(root, 'fake-state.json');
const log = path.join(root, 'calls.jsonl');
const args = process.argv.slice(2);
fs.appendFileSync(log, JSON.stringify(args) + '\\n');
const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
if (args[0] === 'version') console.log(JSON.stringify(state.mode==='reverse-version'?{version:3,ok:true}:{ok:true,version:3}));
else if (args[0] === 'calendars') {
  if(state.mode==='denied') { console.error('Calendar access unavailable'); process.exit(1); }
  if(state.mode==='invalid-calendars') console.log('invalid JSON');
  else if(state.mode==='scalar-calendars') console.log('false');
  else if(state.mode==='invalid-calendar-entry') console.log(JSON.stringify({ok:true,calendars:[null]}));
  else console.log(JSON.stringify({ok:true,calendars:state.calendars}));
}
else if (args[0] === 'events') {
  if(state.mode==='events-denied' || (state.mode==='readback-denied' && fs.existsSync(path.join(root,'writes.jsonl')))) {
    console.error('Calendar access unavailable'); process.exit(1);
  }
  console.log(JSON.stringify({ok:true,events:state.events}));
}
else if (args[0] === 'upsert') {
  const event = JSON.parse(fs.readFileSync(0,'utf8'));
  fs.appendFileSync(path.join(root,'writes.jsonl'),JSON.stringify({args,event})+'\\n');
  if(args.includes('future') && !fs.existsSync(path.join(process.env.OMD_QA_WORK,'evidence/n05/write-attempted'))) {
    console.error('Future upsert reached helper before its write-attempted marker'); process.exit(8);
  }
  if(state.mode==='upsert-denied') { console.error('Calendar access unavailable'); process.exit(1); }
  if(args.includes('future')) {
    state.events.forEach((e,i)=>{if(i>=2 || state.mode==='wrong-span') e.title=event.title;});
  }
  fs.writeFileSync(statePath,JSON.stringify(state));
  if(state.mode==='commit-nonzero') { console.error('Response transport failed'); process.exit(7); }
  if(state.mode==='response-loss') { console.log('invalid JSON'); process.exit(0); }
  console.log(JSON.stringify({ok:true,event:{...event,id:'synthetic-created',appleItemId:'synthetic-item'}}));
} else process.exit(2);
`);
  chmodSync(helper, 0o755);
  const events: Event[] = Array.from({ length: 6 }, (_, i) => {
    const start = new Date(Date.UTC(2027, 0, 5 + 7 * i, 23)).toISOString().replace(".000Z", "Z");
    return { id: `event-${i}`, title: "OMD QA recurrence future", start,
      end: new Date(Date.parse(start) + 3600000).toISOString().replace(".000Z", "Z"),
      allDay: false, calendar: "OMD QA A", source: "test", appleCalendarId: "qa-a",
      appleItemId: "series-item", appleExternalId: "series-external", occurrenceDate: start,
      externalModifiedAt: "2026-12-19T12:00:00Z" };
  });
  const state = { mode, calendars: [{ id: "qa-a", title: "OMD QA A", allowsModifications: true }], events };
  const statePath = join(root, "fake-state.json");
  writeFileSync(statePath, JSON.stringify(state));
  const work = join(root, "private state");
  mkdirSync(join(work, "evidence"), { recursive: true, mode: 0o700 });
  const env = { ...process.env, HOME: join(root, "test home"), OMD_CALENDAR_HELPER: helper, OMD_QA_WORK: work, OMD_QA_PYTHON: python, OMD_QA_KIT: kit, QA_FAKE_ROOT: root };
  const run = (file: string, args: string[] = [], input = "") => spawnSync("/bin/sh", [join(kit, file), ...args], { env, input, encoding: "utf8" });
  const calls = () => existsSync(join(root, "calls.jsonl")) ? readFileSync(join(root, "calls.jsonl"), "utf8").trim().split("\n").map(line => JSON.parse(line) as string[]) : [];
  const writes = () => existsSync(join(root, "writes.jsonl")) ? readFileSync(join(root, "writes.jsonl"), "utf8").trim().split("\n").map(line => JSON.parse(line) as {args: string[]; event: Event}) : [];
  function checksum() {
    const files = ["omd-eventkit", "build-info.json"];
    function walk(dir: string) { for (const file of readdirSync(join(bundle, dir), { withFileTypes: true })) {
      const name = `${dir}/${file.name}`;
      if (file.isDirectory()) walk(name); else files.push(name);
    } }
    walk("calendar-qa");
    writeFileSync(join(bundle, "SHA256SUMS"), files.map(file => `${createHash("sha256").update(readFileSync(join(bundle, file))).digest("hex")}  ${file}\n`).join(""));
  }
  checksum();
  return { root, kit, helper, state, statePath, work, env, run, calls, writes, checksum };
}

test("ready-made ICS fixtures retain fixed dates, recurrence counts and CRLF without importing Calendar", () => {
  for (const name of ["boundaries", "recurrence", "scope-b", "read-only"]) {
    const content = readFileSync(join(kitSource, "fixtures", `${name}.ics`), "utf8");
    assert.match(content, /^BEGIN:VCALENDAR\r\n/u);
    assert.match(content, /END:VCALENDAR\r\n$/u);
    assert.doesNotMatch(content.replace(/\r\n/gu, ""), /\n/u);
  }
  const recurrence = readFileSync(join(kitSource, "fixtures/recurrence.ics"), "utf8");
  assert.equal((recurrence.match(/FREQ=WEEKLY;COUNT=6/gu) ?? []).length, 2);
  assert.match(recurrence, /DTSTART:20270105T230000Z/u);
  assert.match(readFileSync(join(kitSource, "fixtures/boundaries.ics"), "utf8"), /DTSTART;VALUE=DATE:20270926/u);
});

test("Finder launcher verifies with minimal GUI PATH; verify-only never accesses Calendar or needs Python", (t) => {
  const s = setup(t);
  const result = spawnSync("/bin/sh", [join(s.kit, "Start Calendar QA.command"), "--verify-only"], { env: { ...s.env, PATH: "/usr/bin:/bin", OMD_QA_PYTHON: "/no/python" }, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(s.calls(), [["version"]]);
  assert.match(result.stdout, /0d9153c544b1a381ca990665e370f574182a8735/u);
});

test("safe version accepts both JSONEncoder object-key orders without Python", (t) => {
  const s = setup(t, "reverse-version");
  const result = s.run("Start Calendar QA.command", ["--verify-only"]);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(s.calls(), [["version"]]);
});

test("tampered bundle fails before even safe helper execution; cancelled N05 never reads Calendar", (t) => {
  const s = setup(t);
  const cancelled = s.run("Start Calendar QA.command", [], "2\nwrong calendar\nq\n");
  assert.equal(cancelled.status, 0, cancelled.stderr);
  assert.deepEqual(s.calls(), [["version"]]);
  writeFileSync(join(s.kit, "fixtures/scope-b.ics"), "tampered");
  const result = s.run("Start Calendar QA.command", ["--verify-only"]);
  assert.notEqual(result.status, 0);
  assert.equal(s.calls().length, 1);
});

test("N05 preserves third occurrence identity and performs exactly one future write; evidence prevents rerun", (t) => {
  const s = setup(t);
  const result = s.run("tools/n05-future.sh");
  assert.equal(result.status, 0, result.stderr);
  const writes = s.writes();
  assert.equal(writes.length, 1);
  assert.equal(readFileSync(join(s.work, "evidence/n05/outcome.txt"), "utf8"), "verified-helper-result\n");
  assert.deepEqual(writes[0].args, ["upsert", "--span", "future", "--start-hint", "2027-01-19T23:00:00Z"]);
  assert.deepEqual(writes[0].event, { ...s.state.events[2], title: "OMD QA future 3 onward" });
  assert.notEqual(s.run("tools/n05-future.sh").status, 0);
  assert.equal(s.writes().length, 1);
});

test("N05 rejects duplicate calendars, read-only calendars and malformed series before any write", (t) => {
  for (const condition of ["duplicate", "read-only", "missing-version", "wrong-calendar", "five", "seven", "edited"]) {
    const s = setup(t);
    if (condition === "duplicate") s.state.calendars.push({ ...s.state.calendars[0], id: "duplicate-id" });
    if (condition === "read-only") s.state.calendars[0].allowsModifications = false;
    if (condition === "missing-version") delete s.state.events[2].externalModifiedAt;
    if (condition === "wrong-calendar") s.state.events[2].appleCalendarId = "not-qa-a";
    if (condition === "five") s.state.events.pop();
    if (condition === "seven") s.state.events.push({ ...s.state.events[5] });
    if (condition === "edited") s.state.events[0].title = "already edited";
    writeFileSync(s.statePath, JSON.stringify(s.state));
    assert.equal(s.run("tools/n05-future.sh").status, 78, condition);
    assert.equal(s.writes().length, 0, condition);
  }
});

test("N05 distinguishes denied and malformed read preflight from an attempted write", (t) => {
  for (const mode of ["denied", "events-denied", "invalid-calendars"]) {
    const s = setup(t, mode);
    const result = s.run("tools/n05-future.sh");
    assert.equal(result.status, 78, mode);
    assert.match(result.stderr, /before write; no upsert was sent/u, mode);
    assert.doesNotMatch(result.stderr, /may already have committed/u, mode);
    assert.equal(s.writes().length, 0, mode);
    const records = join(s.work, "evidence/n05");
    assert.equal(readFileSync(join(records, "outcome.txt"), "utf8"), "blocked-before-write\n", mode);
    assert.equal(existsSync(join(records, "write-attempted")), false, mode);
    if (mode !== "invalid-calendars") {
      const step = mode === "denied" ? "calendars" : "events-before";
      assert.match(readFileSync(join(records, `${step}.stderr`), "utf8"), /Calendar access unavailable/u);
      assert.equal(readFileSync(join(records, `${step}.exit-status`), "utf8"), "1\n");
      assert.match(result.stderr, /Terminal.*Obsidian/u);
    }
  }
});

test("N05 remains uncertain after any upsert invocation or failed readback and never retries", (t) => {
  for (const mode of ["upsert-denied", "commit-nonzero", "response-loss", "readback-denied", "wrong-span"]) {
    const s = setup(t, mode);
    const result = s.run("tools/n05-future.sh");
    assert.equal(result.status, 1, mode);
    assert.match(result.stderr, /may already have committed/u, mode);
    assert.doesNotMatch(result.stderr, /before write; no upsert was sent/u, mode);
    assert.equal(s.writes().length, 1, mode);
    const records = join(s.work, "evidence/n05");
    assert.equal(existsSync(join(records, "write-attempted")), true, mode);
    assert.equal(readFileSync(join(records, "outcome.txt"), "utf8"), "write-result-unconfirmed\n", mode);
    const retained = Object.fromEntries(readdirSync(records).map(name => [name, readFileSync(join(records, name), "utf8")]));
    const rerun = s.run("tools/n05-future.sh");
    assert.equal(rerun.status, 1, mode);
    assert.match(rerun.stderr, /existing N05 evidence/u, mode);
    assert.equal(s.writes().length, 1, mode);
    assert.deepEqual(Object.fromEntries(readdirSync(records).map(name => [name, readFileSync(join(records, name), "utf8")])), retained, mode);
  }
});

test("N05 does not reinterpret previous prewrite evidence as a safe new attempt", (t) => {
  const s = setup(t, "denied");
  assert.equal(s.run("tools/n05-future.sh").status, 78);
  const records = join(s.work, "evidence/n05");
  const retained = Object.fromEntries(readdirSync(records).map(name => [name, readFileSync(join(records, name), "utf8")]));
  s.state.mode = "normal";
  writeFileSync(s.statePath, JSON.stringify(s.state));
  const rerun = s.run("tools/n05-future.sh");
  assert.equal(rerun.status, 1);
  assert.match(rerun.stderr, /existing N05 evidence/u);
  assert.equal(s.writes().length, 0);
  assert.deepEqual(Object.fromEntries(readdirSync(records).map(name => [name, readFileSync(join(records, name), "utf8")])), retained);
});

test("N05 launcher reports prewrite blocking separately from attempted write uncertainty", (t) => {
  for (const mode of ["denied", "upsert-denied"]) {
    const s = setup(t, mode);
    const result = s.run("Start Calendar QA.command", [], "2\nOMD QA A\nq\n");
    assert.equal(result.status, 0, result.stderr);
    if (mode === "denied") {
      assert.match(result.stderr, /N05 BLOCKED before write: this attempt sent no upsert/u);
      assert.doesNotMatch(result.stderr, /may (?:already )?have committed/u);
      assert.equal(s.writes().length, 0);
    } else {
      assert.match(result.stderr, /a write may have committed or prior evidence already exists/u);
      assert.doesNotMatch(result.stderr, /N05 BLOCKED before write/u);
      assert.equal(s.writes().length, 1);
    }
  }
});

test("Terminal menu 6 checks only current-host read access and retains private denied or malformed responses", (t) => {
  for (const mode of ["normal", "denied", "invalid-calendars"]) {
    const s = setup(t, mode);
    const result = s.run("Start Calendar QA.command", [], "6\nOMD QA A\nq\n");
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(s.calls(), [["version"], ["calendars"]], mode);
    assert.equal(s.writes().length, 0, mode);
    assert.match(result.stdout, /Obsidian access does not establish Terminal access/u);
    const work = result.stdout.match(/Private results \(keep off GitHub\): (.+)/u)?.[1];
    assert.ok(work, mode);
    assert.equal(existsSync(join(work, "evidence/n05")), false, mode);
    const attempts = readdirSync(join(work, "evidence")).filter(name => name.startsWith("access-check."));
    assert.equal(attempts.length, 1, mode);
    const records = join(work, "evidence", attempts[0]);
    assert.ok(existsSync(join(records, "calendars.json")), mode);
    assert.ok(existsSync(join(records, "calendars.stderr")), mode);
    if (mode === "normal") {
      assert.match(result.stdout, /Terminal Calendar read check passed/u);
      assert.match(result.stdout, /does not resolve prior unknown writes or prove Obsidian permissions/u);
    } else {
      assert.match(result.stderr, /Calendar access check BLOCKED/u, mode);
      assert.doesNotMatch(result.stdout, /Terminal Calendar read check passed/u, mode);
      if (mode === "denied") assert.match(readFileSync(join(records, "calendars.stderr"), "utf8"), /Calendar access unavailable/u);
    }
  }
});

test("cancelled Terminal menu 6 never reads Calendar or creates a write attempt", (t) => {
  const s = setup(t);
  const result = s.run("Start Calendar QA.command", [], "6\nnot a QA account\nq\n");
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(s.calls(), [["version"]]);
  assert.equal(s.writes().length, 0);
});

test("repacking the same helper cannot bypass retained N05 evidence", (t) => {
  const s = setup(t);
  const check = () => {
    const result = s.run("Start Calendar QA.command", [], "6\nOMD QA A\nq\n");
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Terminal Calendar read check passed/u);
    const work = result.stdout.match(/Private results \(keep off GitHub\): (.+)/u)?.[1];
    assert.ok(work);
    return work;
  };
  const first = check();
  writeFileSync(join(first, "evidence/retained-record.txt"), "private prior result\n");
  mkdirSync(join(first, "evidence/n05"));
  writeFileSync(join(first, "evidence/n05/outcome.txt"), "write-result-unconfirmed\n");
  const second = check();
  assert.equal(second, first);
  assert.equal(readdirSync(join(first, "evidence")).filter(name => name.startsWith("access-check.")).length, 2);
  writeFileSync(join(s.kit, "fixtures/scope-b.ics"), readFileSync(join(s.kit, "fixtures/scope-b.ics"), "utf8") + "\r\n");
  s.checksum();
  const changedKit = check();
  assert.equal(changedKit, first, "the same helper retains its evidence even after repackaging");
  assert.equal(readFileSync(join(first, "evidence/retained-record.txt"), "utf8"), "private prior result\n");
  assert.equal(readdirSync(join(first, "evidence")).filter(name => name.startsWith("access-check.")).length, 3);
  const blocked = s.run("Start Calendar QA.command", [], "2\nOMD QA A\nq\n");
  assert.match(blocked.stderr, /prior evidence already exists/u);
  assert.equal(readFileSync(join(first, "evidence/n05/outcome.txt"), "utf8"), "write-result-unconfirmed\n");
  assert.equal(s.writes().length, 0);
});

test("N05 wrong span result fails without retrying the possibly committed write", (t) => {
  const s = setup(t, "wrong-span");
  const result = s.run("tools/n05-future.sh");
  assert.notEqual(result.status, 0);
  assert.equal(s.writes().length, 1);
  assert.match(result.stderr, /do not retry/u);
});

test("N09 preparation only reads; wrapper rejects wrong target, drops one successful response and cannot be rearmed", (t) => {
  const s = setup(t);
  const prepared = s.run("tools/n09-prepare.sh");
  assert.equal(prepared.status, 0, prepared.stderr);
  assert.deepEqual(s.calls(), [["calendars"]]);
  assert.equal(s.writes().length, 0);
  const wrapper = join(s.work, "fault/omd-eventkit-qa");
  const create = { title: "OMD QA unknown result", appleCalendarId: "qa-a", clientRequestId: "synthetic-marker" };
  const invoke = (event: Event) => spawnSync(wrapper, ["upsert", "--span", "this"], { env: { ...s.env, PATH: "/usr/bin:/bin" }, input: JSON.stringify(event), encoding: "utf8" });
  for (const bad of [{ ...create, appleCalendarId: "personal" }, { ...create, title: "personal" }, { ...create, appleItemId: "existing" }, { ...create, clientRequestId: "" }]) {
    assert.notEqual(invoke(bad).status, 0);
    assert.equal(s.writes().length, 0);
  }
  const dropped = invoke(create);
  assert.equal(dropped.status, 0, dropped.stderr);
  assert.throws(() => JSON.parse(dropped.stdout));
  assert.equal(s.writes().length, 1);
  const fault = join(s.work, "fault");
  assert.equal(existsSync(join(fault, "calendar-native-drop-next-upsert")), false);
  const response = readdirSync(join(fault, "calendar-native-private-results")).find(f => f.startsWith("response."));
  assert.ok(response);
  assert.equal(JSON.parse(readFileSync(join(fault, "calendar-native-private-results", response), "utf8")).ok, true);
  assert.notEqual(invoke(create).status, 0, "consumed wrapper must not forward a second write");
  assert.equal(s.writes().length, 1);
  const deleted = spawnSync(wrapper, ["delete"], { env: s.env, encoding: "utf8" });
  assert.notEqual(deleted.status, 0);
  assert.equal(s.calls().filter(args => args[0] === "delete").length, 0);
  writeFileSync(join(fault, "calendar-native-drop-next-upsert"), "");
  assert.notEqual(invoke(create).status, 0);
  assert.equal(s.writes().length, 1);
  assert.notEqual(s.run("tools/n09-prepare.sh").status, 0);
  assert.match(prepared.stdout, /Restore real helper override immediately after ONE Save/u);
});

function preparedWrapper(stdout: string) {
  const path = stdout.match(/QA helper override: (.+)$/mu)?.[1];
  assert.ok(path, stdout);
  return path;
}

test("N09A and N09B Finder entrypoints verify safely without Python or Calendar reads", (t) => {
  for (const name of ["Prepare N09A.command", "Prepare N09B.command"]) {
    const s = setup(t);
    const checked = spawnSync("/bin/sh", [join(s.kit, name), "--verify-only"], {
      env: { ...s.env, PATH: "/usr/bin:/bin", OMD_QA_PYTHON: "/missing/python" }, encoding: "utf8",
    });
    assert.equal(checked.status, 0, checked.stderr);
    assert.deepEqual(s.calls(), [["version"]]);
    assert.equal(existsSync(join(s.env.HOME, "Library")), false);
  }
});

test("Finder Python discovery rejects system runtime metadata and uses a private installed fixture runtime", (t) => {
  const s = setup(t);
  assert.ok(realpathSync(s.env.OMD_QA_PYTHON).startsWith(`${realpathSync(s.root)}/`),
    "the fixture must not depend on whether the host Python is an allowed macOS install path");
  const systemRuntime = join(s.root, "system Python metadata");
  writeFileSync(systemRuntime, "#!/bin/sh\nprintf '/usr/bin/python3\\n'\n");
  chmodSync(systemRuntime, 0o755);
  const blocked = spawnSync("/bin/sh", [join(s.kit, "Prepare N09A.command")], {
    env: { ...s.env, OMD_QA_PYTHON: systemRuntime }, input: "OMD QA A\nn\n", encoding: "utf8",
  });
  assert.notEqual(blocked.status, 0);
  assert.match(blocked.stderr, /Developer-tool Python is not used/u);
  assert.deepEqual(s.calls(), [["version"]]);
  const prepared = s.run("Prepare N09A.command", [], "OMD QA A\nn\n");
  assert.equal(prepared.status, 0, prepared.stderr);
  assert.doesNotMatch(prepared.stdout, /Enter its absolute executable path/u);
  assert.deepEqual(s.calls(), [["version"], ["version"], ["calendars"]]);
  assert.equal(s.writes().length, 0);
});

test("N09 Finder preparation creates fresh case-labelled sessions, instructions and one active write wrapper", (t) => {
  const s = setup(t);
  const prepare = (name: string) => s.run(`Prepare ${name}.command`, [], "OMD QA A\nn\n");
  const a = prepare("N09A");
  assert.equal(a.status, 0, a.stderr);
  const first = preparedWrapper(a.stdout);
  const secondA = prepare("N09A");
  assert.equal(secondA.status, 0, secondA.stderr);
  const second = preparedWrapper(secondA.stdout);
  const b = prepare("N09B");
  assert.equal(b.status, 0, b.stderr);
  const current = preparedWrapper(b.stdout);
  assert.equal(new Set([first, second, current]).size, 3);
  assert.match(first, /N09A\.[^/]+\/fault/u);
  assert.match(current, /N09B\.[^/]+\/fault/u);
  assert.equal(s.writes().length, 0);
  const aGuide = readFileSync(join(first, "../../NEXT-STEPS.txt"), "utf8");
  const bGuide = readFileSync(join(current, "../../NEXT-STEPS.txt"), "utf8");
  assert.match(aGuide, /N09A/u);
  assert.match(aGuide, /leave.*Calendar.*unchanged/iu);
  assert.match(bGuide, /N09B/u);
  assert.match(bGuide, /before.*first.*Sync/iu);
  assert.match(bGuide, /Use calendar version/u);
  for (const [guide, wrapper] of [[aGuide, first], [bGuide, current]]) {
    assert.ok(guide.includes(wrapper));
    assert.ok(guide.includes(s.helper));
    assert.match(guide, /restart Obsidian/iu);
    assert.match(guide, /calendar-native-private-results/u);
  }
  const create = JSON.stringify({ title: "OMD QA unknown result", appleCalendarId: "qa-a", clientRequestId: "fresh-session" });
  const invoke = (wrapper: string, args = ["upsert"]) => spawnSync(wrapper, args, { env: s.env, input: create, encoding: "utf8" });
  assert.notEqual(invoke(first).status, 0, "a new session retires old wrappers");
  assert.notEqual(invoke(second).status, 0);
  assert.equal(s.writes().length, 0);
  const config = join(current, "../calendar-native-active-session.txt");
  const savedConfig = readFileSync(config, "utf8");
  writeFileSync(config, "\n");
  assert.notEqual(invoke(current).status, 0, "empty session metadata must not act as legacy mode");
  rmSync(config);
  const missing = invoke(current);
  assert.notEqual(missing.status, 0, "missing session metadata must not permit writes");
  assert.match(missing.stderr, /session metadata missing/u);
  writeFileSync(config, savedConfig);
  const pointer = savedConfig.trim();
  const savedPointer = readFileSync(pointer, "utf8");
  rmSync(pointer);
  assert.notEqual(invoke(current).status, 0, "missing active pointer blocks writes");
  writeFileSync(pointer, savedPointer);
  assert.equal(s.writes().length, 0);
  const dropped = invoke(current);
  assert.equal(dropped.status, 0, dropped.stderr);
  assert.throws(() => JSON.parse(dropped.stdout));
  assert.equal(s.writes().length, 1);
  assert.notEqual(invoke(current).status, 0);
  assert.notEqual(invoke(current, ["delete"]).status, 0);
  assert.equal(s.writes().length, 1);
  assert.equal(invoke(first, ["version"]).status, 0, "inactive wrapper reads still reach real helper");
  assert.equal(invoke(current, ["events"]).status, 0, "consumed wrapper stays usable for recovery reads");
});

test("N09 Finder cancellation, unavailable Python and checksum tampering stop before Calendar access", (t) => {
  const cancelled = setup(t);
  assert.notEqual(cancelled.run("Prepare N09A.command", [], "cancel\n").status, 0);
  assert.deepEqual(cancelled.calls(), [["version"]]);
  const missing = setup(t);
  const badPython = join(missing.root, "python unavailable");
  writeFileSync(badPython, "#!/bin/sh\nexit 1\n");
  chmodSync(badPython, 0o755);
  const blocked = spawnSync("/bin/sh", [join(missing.kit, "Prepare N09B.command")], {
    env: { ...missing.env, OMD_QA_PYTHON: badPython }, input: "OMD QA A\n", encoding: "utf8",
  });
  assert.notEqual(blocked.status, 0);
  assert.deepEqual(missing.calls(), [["version"]]);
  const tampered = setup(t);
  writeFileSync(join(tampered.kit, "fixtures/scope-b.ics"), "tampered");
  assert.notEqual(tampered.run("Prepare N09A.command", [], "OMD QA A\nn\n").status, 0);
  assert.deepEqual(tampered.calls(), []);
});

test("menu N09 preparation selects A/B and never reuses the legacy hash directory", (t) => {
  const s = setup(t);
  const prepared = s.run("Start Calendar QA.command", [], "3\na\nOMD QA A\nn\n3\nb\nOMD QA A\nn\nq\n");
  assert.equal(prepared.status, 0, prepared.stderr);
  const wrappers = [...prepared.stdout.matchAll(/QA helper override: (.+)$/gmu)].map(match => match[1]);
  assert.equal(wrappers.length, 2);
  assert.notEqual(wrappers[0], wrappers[1]);
  assert.match(wrappers[0], /N09A\.[^/]+\/fault/u);
  assert.match(wrappers[1], /N09B\.[^/]+\/fault/u);
  assert.equal(s.writes().length, 0);
});

test("N09 preparation rejects an unsafe active-session location before reading Calendar", (t) => {
  for (const condition of ["symlink", "directory"]) {
    const s = setup(t);
    const base = join(s.env.HOME, "Library/Application Support/OMD Home Calendar QA");
    mkdirSync(base, { recursive: true });
    const pointer = join(base, "current-n09-session.txt");
    if (condition === "directory") mkdirSync(pointer);
    else symlinkSync(join(s.root, "do not touch"), pointer);
    const blocked = s.run("Prepare N09A.command", [], "OMD QA A\nn\n");
    assert.notEqual(blocked.status, 0, condition);
    assert.deepEqual(s.calls(), [["version"]], condition);
    assert.equal(s.writes().length, 0);
  }
});

test("N09 failed preflight leaves no fault directory and can be retried after restoring access", (t) => {
  for (const mode of ["denied", "invalid-calendars", "scalar-calendars", "invalid-calendar-entry", "missing-calendar", "read-only-calendar", "invalid-id"]) {
    const s = setup(t, mode);
    if (mode === "missing-calendar") {
      s.state.calendars = [];
      writeFileSync(s.statePath, JSON.stringify(s.state));
    }
    if (mode === "read-only-calendar") s.state.calendars[0].allowsModifications = false;
    if (mode === "invalid-id") s.state.calendars[0].id = " ";
    writeFileSync(s.statePath, JSON.stringify(s.state));
    const failed = s.run("tools/n09-prepare.sh");
    assert.notEqual(failed.status, 0, mode);
    assert.match(failed.stderr, /Stop:/u, mode);
    assert.equal(existsSync(join(s.work, "fault")), false, mode);
    assert.equal(readdirSync(s.work).some(name => name.startsWith(".n09-calendars.")), false, mode);
    s.state.mode = "normal";
    s.state.calendars = [{ id: "qa-a", title: "OMD QA A", allowsModifications: true }];
    writeFileSync(s.statePath, JSON.stringify(s.state));
    const retry = s.run("tools/n09-prepare.sh");
    assert.equal(retry.status, 0, retry.stderr);
    assert.equal(s.writes().length, 0);
  }
});

test("N09 existing evidence is preserved before any preflight or rearming", (t) => {
  const s = setup(t);
  mkdirSync(join(s.work, "fault"));
  const evidence = join(s.work, "fault", "keep.txt");
  writeFileSync(evidence, "retain this evidence");
  const failed = s.run("tools/n09-prepare.sh");
  assert.notEqual(failed.status, 0);
  assert.match(failed.stderr, /Restore the real helper/u);
  assert.match(failed.stderr, /fresh QA attempt/u);
  assert.equal(readFileSync(evidence, "utf8"), "retain this evidence");
  assert.deepEqual(s.calls(), []);
  assert.equal(existsSync(join(s.work, "fault/calendar-native-drop-next-upsert")), false);
});


test("N05-B menu stage cancellation does not access Calendar", (t) => {
  const s = setup(t);
  const result = s.run("Start Calendar QA.command", [], "5\ncancel\nq\n");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Snapshot stage:/u);
  assert.match(result.stdout, /Cancelled; choose a valid snapshot stage/u);
  assert.deepEqual(s.calls(), [["version"]]);
});

test("N05-B menu confirms the separate synthetic calendar and takes only a read snapshot", (t) => {
  const s = setup(t);
  const probe = join(s.work, "harmless-permission-probe");
  writeFileSync(probe, "", { mode: 0o600 });
  chmodSync(probe, 0o600);
  const privateStorage = (statSync(probe).mode & 0o777) === 0o600;
  rmSync(probe);
  s.state.calendars[0].title = "OMD QA Future External";
  for (const event of s.state.events) event.title = "OMD QA recurrence external";
  writeFileSync(s.statePath, JSON.stringify(s.state));
  const result = s.run("Start Calendar QA.command", [], "5\n1\nOMD QA Future External\nq\n");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Type OMD QA Future External/u);
  assert.equal(s.writes().length, 0);
  const resultsPath = result.stdout.match(/Private results \(keep off GitHub\): ([^\r\n]+)/u)?.[1];
  assert.ok(resultsPath);
  if (!privateStorage) {
    assert.match(result.stderr, /private.*permissions|private.*0600/iu);
    assert.doesNotMatch(result.stdout, /Snapshot matches this stage/u);
    assert.deepEqual(s.calls(), [["version"]], "safe version verification remains; unsupported storage must block Calendar reads");
    assert.equal(existsSync(join(resultsPath, "evidence/n05-external/before-edit")), false);
    t.diagnostic("Private 0600 snapshot storage is unsupported here; the menu verified version and refused before calendars/events. The POSIX CI run verifies the complete successful snapshot oracle.");
    return;
  }
  assert.match(result.stdout, /Snapshot matches this stage/u);
  assert.equal(statSync(join(resultsPath, "evidence/n05-external/before-edit/events.json")).mode & 0o777, 0o600);
  assert.deepEqual(s.calls(), [["version"], ["calendars"],
    ["events", "--start", "2027-01-01T00:00:00Z", "--end", "2027-03-01T00:00:00Z", "--calendars", "qa-a"]]);
});

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

// These are diagnostic-instrumentation regressions. They never import Engine,
// retrieve the 17 cases, contact a model, or certify WS3.2 answer quality.
const repoRoot = path.resolve(import.meta.dirname, "..");
const fixtureRoot = process.env.OMD_TRACE_TEST_HOME ?? repoRoot;
const script = path.join(repoRoot, "scripts/trace-keyword-retrieval.py");
const prelude = String.raw`
import ast, dataclasses, hashlib, importlib.util, json, os, sys
from pathlib import Path
spec = importlib.util.spec_from_file_location("retrieval_trace_unit", sys.argv[1])
m = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = m
spec.loader.exec_module(m)
home = Path(sys.argv[2])
assert not any(name == "omd" or name.startswith("omd.") for name in sys.modules)
`;

function python(body: string, args: string[] = []): Record<string, unknown> {
  const child = spawnSync("python3", ["-IB", "-c", prelude + body, script, fixtureRoot, ...args], {
    cwd: repoRoot,
    encoding: "utf8",
    timeout: 20_000,
    maxBuffer: 2 * 1024 * 1024,
  });
  assert.ifError(child.error);
  assert.equal(child.status, 0, child.stderr);
  return JSON.parse(child.stdout) as Record<string, unknown>;
}

function temporary(run: (directory: string) => void): void {
  const directory = mkdtempSync(path.join(os.tmpdir(), "omd-trace-unit-"));
  try {
    run(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

test("diagnostic imports with stdlib only and locks original nine notes and 15+2 queries", () => {
  const value = python(String.raw`
contents, questions = m.locked_inputs(home)
assert len(contents) == 10 and len(questions) == 17
assert [key for key, _ in questions] == m.IDS + ["ZH1", "ZH2"]
assert questions[4][1] == "Summarise the phase 2 answer flow in one paragraph, using only the two primary notes."
assert questions[-2:] == [("ZH1", "阳台番茄新手常见三个错误"), ("ZH2", "阳台番茄新手常见的三个错误是什么？")]
print(json.dumps({"hashes": m.HASHES, "queries": len(questions)}))
`);
  const hashes = value.hashes as Record<string, string>;
  assert.equal(Object.keys(hashes).length, 10);
  const manifest = Object.keys(hashes).sort().map((name) => {
    const digest = createHash("sha256").update(readFileSync(path.join(fixtureRoot, name))).digest("hex");
    assert.equal(digest, hashes[name]);
    return `${name}\0${digest}\n`;
  }).join("");
  // Independently derived from original replay.py, excluding its old Bridge.
  assert.equal(createHash("sha256").update(manifest).digest("hex"), "7b032aa244d0774f0f5eef350fc81f7c90443f2355b12d3ba5352ef600477303");
  assert.equal(value.queries, 17);
});

test("one-byte table corruption fails before product loading", () => temporary((directory) => {
  python(String.raw`
root = Path(sys.argv[3]); target = root / m.TABLE
target.parent.mkdir(parents=True)
target.write_bytes(m.read_file(home / m.TABLE) + b" ")
try:
    m.locked_inputs(root)
except m.DiagnosticError as exc:
    assert "hash mismatch" in str(exc)
else:
    raise AssertionError("corrupt corpus accepted")
assert "omd" not in sys.modules
print("{}")
`, [directory]);
}));

test("exact code-object tracing preserves order, repeated rows, identity and side effects", () => {
  python(String.raw`
calls = []
rows = [{"path": "z/same.md", "key": "z:2", "score": 9.25}, {"path": "a/same.md", "key": "a:1", "score": 3.5}]
rows.append(rows[0])
def instrumented(value):
    calls.append("call")
    return value
plain = instrumented(rows)
observer = m.Observer({"unit_only": instrumented}, watch={})
traced = observer.run(instrumented, rows)
assert traced is plain is rows and calls == ["call", "call"]
assert observer.returns("unit_only") == [rows]
rows[0]["score"] = 0
assert observer.returns("unit_only")[0][0]["score"] == 9.25
assert observer.returns("unit_only")[0][2]["key"] == "z:2"
observer.validate_seal()
assert sys.gettrace() is None
print("{}")
`);
});

test("same-named unrelated function is excluded by code identity", () => {
  python(String.raw`
def observed():
    return ["real unit"]
other = {}
exec("def observed():\n    return ['unrelated']\n", other)
def caller():
    return other["observed"](), observed()
observer = m.Observer({"unit_only": observed}, watch={})
assert observer.run(caller) == (["unrelated"], ["real unit"])
assert observer.returns("unit_only") == [["real unit"]]
observer.validate_seal()
print("{}")
`);
});

test("live function binding rejects a replaced unit code object", () => {
  python(String.raw`
import types
source = b"def stage():\n    return ['unit only']\n"
module = types.ModuleType("unit_source_binding")
source_path = Path("unit_source.py")
exec(compile(source, str(source_path), "exec", dont_inherit=True), module.__dict__)
assert m.source_functions(module, source_path, source, ["stage"])["stage"] is module.stage
module.stage = lambda: ["replacement"]
try: m.source_functions(module, source_path, source, ["stage"])
except m.DiagnosticError: pass
else: raise AssertionError("replacement code accepted")
print("{}")
`);
});

test("local collection revisions are immediate ordered snapshots", () => {
  python(String.raw`
def unit():
    pool = ["z", "a", "z"]
    pool.append("b")
    pool = pool[1:]
    return pool
observer = m.Observer({"unit": unit}, watch={"unit": "pool"})
assert observer.run(unit) == ["a", "z", "b"]
states = [event["value"] for event in observer.events if event["event"] == "local:pool"]
assert states == [["z", "a", "z"], ["z", "a", "z", "b"], ["a", "z", "b"]]
observer.validate_seal()
print("{}")
`);
});

test("sorting, deduping, dropping and changing captured ranks is detected", () => {
  python(String.raw`
def unit():
    return [{"path": "z", "score": 3}, {"path": "a", "score": 2}, {"path": "z", "score": 3}]
for mutation in ("sort", "dedupe", "drop", "score", "text"):
    observer = m.Observer({"unit": unit}, watch={})
    observer.run(unit)
    value = observer.events[-1]["value"]
    if mutation == "sort": value.sort(key=lambda row: row["path"])
    elif mutation == "dedupe": value.pop()
    elif mutation == "drop": observer.events.pop()
    elif mutation == "score": value[0]["score"] = 99
    else: value[0]["path"] = "changed"
    try:
        observer.validate_seal()
    except m.DiagnosticError:
        pass
    else:
        raise AssertionError("mutation accepted: " + mutation)
print("{}")
`);
});

test("tracing cleanup preserves original exceptions and existing hooks", () => {
  python(String.raw`
def explode():
    raise ValueError("unit exception")
observer = m.Observer({"unit": explode}, watch={})
try:
    observer.run(explode)
except ValueError as exc:
    assert str(exc) == "unit exception"
else: raise AssertionError("exception swallowed")
assert sys.gettrace() is None
def existing(frame, event, arg): return None
sys.settrace(existing)
try:
    try: observer.run(explode)
    except m.DiagnosticError: pass
    else: raise AssertionError("existing hook replaced")
    assert sys.gettrace() is existing
finally:
    sys.settrace(None)
print("{}")
`);
});

test("missing functions, missing actual stages and unsupported values fail closed", () => {
  python(String.raw`
try: m.Observer({"absent": None})
except m.DiagnosticError: pass
else: raise AssertionError("missing code object accepted")
try: m.Observer({}).complete()
except m.DiagnosticError as exc: assert "missing actual Bridge" in str(exc)
else: raise AssertionError("missing stages accepted")
def unit(): return object()
try: m.Observer({"unit": unit}, watch={}).run(unit)
except m.DiagnosticError: pass
else: raise AssertionError("unsupported value silently omitted")
assert sys.gettrace() is None
print("{}")
`);
});

test("material inequality is a failure and coverage omission remains a quality finding", () => {
  python(String.raw`
try: m.compare_material(([1], "source", "sparse", None, []), ([2], "source", "sparse", None, []), None)
except m.DiagnosticError as exc: assert "material mismatch" in str(exc)
else: raise AssertionError("changed output accepted")
row = m.coverage("B02", ([{"path": m.TIPS}], "source", "sparse", None, []))
assert row["missing"] == [m.MISTAKES] and row["pair_complete"] is False
assert row["answer_acceptance"] == "not_evaluated"
assert m.coverage("P06", ([], "", "sparse", None, []))["pair_complete"] is None
assert m.coverage("D01", ([], "", "sparse", None, []))["hybrid_control_only"] is True
print("{}")
`);
});

test("offline audit and exact model code-object barriers reject attempted boundaries", () => {
  python(String.raw`
offline = m.Offline()
for event in ("socket.connect", "subprocess.Popen", "os.exec", "os.posix_spawn", "os.system", "os.fork"):
    try: offline.audit(event, ())
    except m.OfflineViolation: pass
    else: raise AssertionError("boundary allowed")
def forbidden(): raise AssertionError("must never execute")
offline.forbidden.add(forbidden.__code__)
sys.setprofile(offline.profile)
try:
    try: forbidden()
    except m.OfflineViolation: pass
    else: raise AssertionError("model boundary allowed")
finally: sys.setprofile(None)
assert len(offline.attempts) == 7
print("{}")
`);
});

test("no-follow inputs and exclusive outputs refuse symlinks and overwrites", () => temporary((directory) => {
  python(String.raw`
root = Path(sys.argv[3]); original = root / "original"; link = root / "link"
m.write_new(original, b"kept")
link.symlink_to(original)
for path in (link,):
    try: m.read_file(path)
    except m.DiagnosticError: pass
    else: raise AssertionError("symlink read accepted")
for path in (original, link):
    try: m.write_new(path, b"replacement")
    except FileExistsError: pass
    else: raise AssertionError("existing output overwritten")
assert m.read_file(original) == b"kept"
capture = root / "capture"
m.write_new(capture, b"frozen bytes")
real_open = os.open
def swapping_open(path, flags, *args):
    descriptor = real_open(path, flags, *args)
    if Path(path) == capture:
        capture.rename(root / "captured-inode")
        capture.write_bytes(b"replacement path")
    return descriptor
os.open = swapping_open
try:
    assert m.verified(capture, hashlib.sha256(b"frozen bytes").hexdigest()) == b"frozen bytes"
finally:
    os.open = real_open
print("{}")
`, [directory]);
}));

test("Python syntax is valid without creating bytecode or loading product modules", () => {
  python(String.raw`
source = m.read_file(Path(sys.argv[1]))
ast.parse(source)
compile(source, sys.argv[1], "exec")
assert "omd" not in sys.modules
assert sys.dont_write_bytecode and sys.flags.isolated
print("{}")
`);
});

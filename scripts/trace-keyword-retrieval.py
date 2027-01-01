#!/usr/bin/env python3
"""Observe the original WS3 sparse retrieval cases without changing retrieval.

Run in a dedicated installed-Engine interpreter with ``python -IB``. Required
arguments: --home-repo, --wheel, --identity, --work-root (must not exist).
Identity JSON requires home_commit, engine_commit, engine_version, bridge_sha256,
retrieval_sha256 and wheel_sha256. Commits are declarations for the coordinator
to bind to Git trees; installed package files are independently checked here.
Only the nine locked synthetic notes are copied. No model task is executed.
Exit 0 means complete, transparent collection, not satisfactory retrieval or
WS3.2 acceptance. DEV24, hybrid D01 and human answer evaluation remain separate.
"""
from __future__ import annotations

import argparse
import ast
import dataclasses
import hashlib
import importlib.metadata
import inspect
import io
import json
import os
from pathlib import Path
import re
import stat
import sys
import types
import zipfile

PREFIX = "docs/benchmark-vault/"
TABLE = PREFIX + "benchmark-cases.md"
HASHES = {
    TABLE: "70d4ad7c0d07b442337e3b4f079532011660afeedb5e862879c79814963275e8",
    PREFIX + "Calendar/Events/2026-09-18-garden-swap.md": "63314999cee7fda9cc23ba2aea1dab9e1476472d0fc0d5cac569d88b32434da3",
    PREFIX + "Sources/Benchmark/8 Balcony Tomato Tips for Small-Space Beginners.md": "a1892e03405f3f87ee76c4929fd016ebef056f9e1f585f278b6dc144e8ed04cb",
    PREFIX + "Sources/Benchmark/Hydroponic Lettuce Yield Log.md": "12274de4cff3a41b7ec75ed9d97f849844c9de61dfcfc09a40422da7d5f0e333",
    PREFIX + "Sources/Benchmark/OMD Home Cloud Setup Checklist.md": "67e96e014083a5af5643d253c68773d472b7b37c31c06d44ee399d19e455e6cb",
    PREFIX + "Sources/Benchmark/OMD Home Phase 2 Answer Rules.md": "bd73aa0f3d622b8f00e58f1edf31b9f700a5430807209727ad2053c2fec9016f",
    PREFIX + "Sources/Benchmark/OMD Home Release Checklist.md": "436d2f253a4af114632d1e92d9eb3488e5d4745aee2d8da452788f1c66753625",
    PREFIX + "Sources/Benchmark/Remote Work Desk Equipment Inventory.md": "95eaaeb92148bf809cde4ef2e1a4c571a58af39232f2ed9c1e5aba10f63c9883",
    PREFIX + "Sources/Benchmark/远程办公账号安全常见三个风险.md": "b8eefe0c5b93d343055d6a55cc368a07082c806bb111c4482eef5102e548e1c0",
    PREFIX + "Sources/Benchmark/阳台番茄新手常见三个错误.md": "30f786f02bcfd17d1494400b9200a6a7f4ca3b66f155cb944cd5ff420e3922fe",
}
IDS = "P01 P02 P03 P04 P05 P06 B01 B02 B03 B04 B05 B06 D01 M01 M01-RW".split()
TIPS = "Sources/Benchmark/8 Balcony Tomato Tips for Small-Space Beginners.md"
MISTAKES = "Sources/Benchmark/阳台番茄新手常见三个错误.md"
PAIRS = {"P05": ["Sources/Benchmark/OMD Home Phase 2 Answer Rules.md", "Sources/Benchmark/OMD Home Cloud Setup Checklist.md"],
         **{key: [TIPS, MISTAKES] for key in ("B02", "B04", "B05")}}
ENGINE_FUNCTIONS = (
    "build_answer_context", "_answer_query_terms", "_answer_query_phrases",
    "_is_list_query", "_is_multi_source_query", "_is_two_source_query",
    "_is_mistake_query", "_is_comparison_query", "_recall_answer_notes",
    "_rank_answer_notes", "_answer_candidates_for_note", "_rank_answer_candidates",
    "_dedupe_ranked_answer_candidates", "_seed_multi_source_candidates",
    "_select_answer_blocks", "_answer_hits",
)
BRIDGE_FUNCTIONS = ("_answer_material", "_bounded_block_context", "_transmitted_evidence")
WATCH = {
    "build_answer_context": "terms phrases list_intent multi_source_intent two_source_intent mistake_intent comparison_intent summary_intent recalled_notes candidates ranked recalled maximum_coverage minimum_coverage selection_pool origins blocks",
    "_recall_answer_notes": "notes lexical_ranked ranked relative_floor retrieval_mode warnings",
    "_select_answer_blocks": "selected selected_keys source_counts source_paths used_chars per_source_limit remaining text",
    "_answer_material": "blocks source entries hits warnings retrieval_mode retrieval_model",
}


class DiagnosticError(RuntimeError):
    pass


class OfflineViolation(BaseException):
    """Escape product fallback handlers immediately on a forbidden attempt."""


def require(condition, message):
    if not condition:
        raise DiagnosticError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def safe_path(path, *, exists=True):
    path = Path(os.path.abspath(path))
    require(all(not part.is_symlink() for part in (path, *path.parents)), "symlink path rejected")
    if exists:
        require(path.exists(), "required input missing: " + path.name)
    return path


def verified(path, digest):
    data = read_file(path)
    require(sha(data) == digest, "source hash mismatch: " + path.name)
    return data


def read_file(path):
    """Read a regular file through one no-follow descriptor (trusted parents)."""
    path = safe_path(path, exists=False)
    require(hasattr(os, "O_NOFOLLOW"), "no-follow file reads unsupported")
    descriptor = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
    with os.fdopen(descriptor, "rb") as stream:
        require(stat.S_ISREG(os.fstat(stream.fileno()).st_mode), "regular file required")
        return stream.read()


def write_new(path, data):
    require(hasattr(os, "O_NOFOLLOW"), "no-follow file writes unsupported")
    descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    with os.fdopen(descriptor, "wb") as stream:
        stream.write(data)


def locked_inputs(home):
    contents = {name: verified(home / name, digest) for name, digest in HASHES.items()}
    rows = re.findall(r"^\| (\S+) \| `@(.*?)` \|", contents[TABLE].decode("utf-8"), re.M)
    require([key for key, _ in rows] == IDS, "original question identity/order mismatch")
    return contents, rows + [("ZH1", "阳台番茄新手常见三个错误"), ("ZH2", "阳台番茄新手常见的三个错误是什么？")]


def snapshot(value, root=None):
    """Snapshot values now; never sort/dedupe ordered collections or retain refs."""
    if isinstance(value, str) and root is not None and value.startswith(str(root) + os.sep):
        return "<work>/" + value[len(str(root)) + 1:]
    if value is None or type(value) in (str, bool, int, float):
        return value
    if isinstance(value, Path):
        if root is not None and value.is_relative_to(root):
            return "<work>/" + value.relative_to(root).as_posix()
        return "<path>/" + value.name
    if dataclasses.is_dataclass(value) and not isinstance(value, type):
        return {field.name: snapshot(getattr(value, field.name), root) for field in dataclasses.fields(value)}
    if isinstance(value, dict):
        require(all(isinstance(key, str) for key in value), "unsupported trace mapping key")
        return {key: snapshot(item, root) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [snapshot(item, root) for item in value]
    if isinstance(value, (set, frozenset)):
        items = [snapshot(item, root) for item in value]
        return {"unordered_set": sorted(items, key=lambda item: json.dumps(item, sort_keys=True))}
    raise DiagnosticError("unsupported trace value: " + type(value).__name__)


class Observer:
    """Exact code-object observer; unit fixtures are not Engine evidence."""

    def __init__(self, functions, root=None, watch=None):
        require(all(inspect.isfunction(fn) for fn in functions.values()), "missing observation function")
        self.codes = {fn.__code__: name for name, fn in functions.items()}
        require(len(self.codes) == len(functions), "ambiguous observation code object")
        self.root, self.watch = root, WATCH if watch is None else watch
        self.events, self.last, self.stack = [], {}, {}
        self.error = None
        self.seal = hashlib.sha256()

    def emit(self, frame, event, value):
        require(len(self.events) < 20000, "trace event bound exceeded")
        record = {"function": self.codes[frame.f_code], "event": event,
                  "line": frame.f_lineno, "value": snapshot(value, self.root)}
        self.events.append(record)
        self.seal.update(json.dumps(record, sort_keys=True, ensure_ascii=False, allow_nan=False).encode("utf-8") + b"\n")

    def trace(self, frame, event, arg):
        if frame.f_code not in self.codes:
            return None
        try:
            name, key = self.codes[frame.f_code], id(frame)
            if event == "call":
                self.stack[key] = frame
                self.emit(frame, "call", dict(frame.f_locals))
            elif event in ("line", "return"):
                for local in self.watch.get(name, "").split():
                    if local in frame.f_locals:
                        value = snapshot(frame.f_locals[local], self.root)
                        if (key, local) not in self.last or self.last[key, local] != value:
                            self.emit(frame, "local:" + local, frame.f_locals[local])
                            self.last[key, local] = value
                if event == "return":
                    self.emit(frame, "return", arg)
                    self.stack.pop(key, None)
                    self.last = {item: value for item, value in self.last.items() if item[0] != key}
            return self.trace
        except Exception as exc:
            self.error = str(exc)
            raise

    def run(self, function, *args):
        previous = sys.gettrace()
        require(previous is None, "existing tracing hook rejected")
        try:
            sys.settrace(self.trace)
            result = function(*args)
        finally:
            sys.settrace(previous)
        require(self.error is None and not self.stack, "incomplete observer execution")
        return result

    def returns(self, name):
        return [row["value"] for row in self.events if row["function"] == name and row["event"] == "return"]

    def validate_seal(self):
        actual = hashlib.sha256()
        for record in self.events:
            actual.update(json.dumps(record, sort_keys=True, ensure_ascii=False, allow_nan=False).encode("utf-8") + b"\n")
        require(actual.digest() == self.seal.digest(), "captured trace was altered")

    def complete(self):
        self.validate_seal()
        require(len(self.returns("_answer_material")) == 1, "missing actual Bridge material")
        contexts = self.returns("build_answer_context")
        require(len(contexts) == 1 and self.returns("_answer_query_terms"), "missing actual Engine context/terms")
        if self.returns("_answer_query_terms")[0]:
            require(self.returns("_rank_answer_notes") and self.returns("_recall_answer_notes"), "missing note ranking/recall")
        if self.returns("_recall_answer_notes") and self.returns("_recall_answer_notes")[0][0]:
            require(self.returns("_answer_candidates_for_note") and self.returns("_rank_answer_candidates"), "missing chunk/candidate ranking")
        if self.returns("_rank_answer_candidates") and self.returns("_rank_answer_candidates")[0]:
            require(self.returns("_dedupe_ranked_answer_candidates") and self.returns("_select_answer_blocks") and self.returns("_answer_hits"), "missing dedupe/selection/hits")
            require(any(row["event"] == "local:selection_pool" for row in self.events), "missing actual selection pool")
        require(self.returns("_bounded_block_context") and self.returns("_transmitted_evidence"), "missing Bridge clipping/transmission")


class Offline:
    def __init__(self):
        self.attempts = []
        self.forbidden = set()

    def audit(self, event, args):
        if event.startswith("socket.") or event in {"subprocess.Popen", "os.system", "os.posix_spawn", "os.exec", "os.fork", "os.forkpty"}:
            self.attempts.append(event)
            raise OfflineViolation("offline boundary: " + event)

    def profile(self, frame, event, arg):
        if event == "call" and frame.f_code in self.forbidden:
            self.attempts.append("model/credential:" + frame.f_code.co_name)
            raise OfflineViolation("model/credential function rejected")


def compare_material(plain, traced, observer):
    require(snapshot(plain) == snapshot(traced), "traced/untraced material mismatch")
    require(observer.returns("_answer_material") == [snapshot(traced, observer.root)], "captured material mismatch")
    observer.complete()


def coverage(case, material):
    paths = [hit["path"] for hit in snapshot(material)[0]]
    required = PAIRS.get(case, [])
    return {"paths_in_return_order": paths, "required_pair": required,
            "missing": [path for path in required if path not in paths],
            "pair_complete": all(path in paths for path in required) if required else None,
            "answer_acceptance": "not_evaluated", "hybrid_control_only": case == "D01"}


def source_functions(module, path, data, names):
    compiled = compile(data, str(path), "exec", dont_inherit=True, optimize=sys.flags.optimize)
    codes = {code.co_name: code for code in compiled.co_consts if isinstance(code, types.CodeType)}
    functions = {name: getattr(module, name, None) for name in names}
    for name, function in functions.items():
        require(inspect.isfunction(function) and function.__globals__ is module.__dict__
                and function.__code__.co_filename == str(path)
                and function.__code__ == codes.get(name), "live function/source mismatch: " + name)
    return functions


def load_runtime(home, wheel, identity, offline):
    for field in ("home_commit", "engine_commit"):
        require(re.fullmatch(r"[0-9a-f]{40}", identity.get(field, "")), "missing declared " + field)
    for field in ("bridge_sha256", "retrieval_sha256", "wheel_sha256"):
        require(re.fullmatch(r"[0-9a-f]{64}", identity.get(field, "")), "missing " + field)
    bridge_path = safe_path(home / "bridge/omd_home_bridge.py")
    bridge_bytes = verified(bridge_path, identity["bridge_sha256"])
    wheel_bytes = verified(wheel, identity["wheel_sha256"])
    distribution = importlib.metadata.distribution("omd")
    require(distribution.version == identity.get("engine_version"), "installed Engine version mismatch")
    direct = distribution.read_text("direct_url.json")
    require(not direct or not json.loads(direct).get("dir_info", {}).get("editable"), "editable Engine rejected")
    with zipfile.ZipFile(io.BytesIO(wheel_bytes)) as archive:
        files = [name for name in archive.namelist() if name.startswith("omd/") and name.endswith(".py")]
        require("omd/retrieval.py" in files and "omd/_build_info.py" in files, "wheel source/build identity absent")
        for name in files:
            require(".." not in Path(name).parts and "\\" not in name, "unsafe wheel member")
            verified(distribution.locate_file(name), sha(archive.read(name)))
        assignments = ast.parse(archive.read("omd/_build_info.py"))
        revisions = [node.value.value for node in assignments.body if isinstance(node, ast.Assign)
                     and any(isinstance(target, ast.Name) and target.id == "BUILD_REVISION" for target in node.targets)
                     and isinstance(node.value, ast.Constant)]
        require(revisions == [identity["engine_commit"]], "wheel build revision mismatch")
    import omd.retrieval as retrieval
    retrieval_path = safe_path(distribution.locate_file("omd/retrieval.py"))
    require(Path(retrieval.__file__) == retrieval_path, "checkout/shadow Engine rejected")
    retrieval_bytes = verified(retrieval_path, identity["retrieval_sha256"])
    bridge = types.ModuleType("omd_keyword_trace_bridge")
    bridge.__file__ = str(bridge_path)
    sys.modules[bridge.__name__] = bridge
    exec(compile(bridge_bytes, str(bridge_path), "exec"), bridge.__dict__)
    require(bridge.build_answer_context is retrieval.build_answer_context, "Bridge is not using installed Engine")
    functions = source_functions(retrieval, retrieval_path, retrieval_bytes, ENGINE_FUNCTIONS)
    functions.update(source_functions(bridge, bridge_path, bridge_bytes, BRIDGE_FUNCTIONS))
    for module in (bridge, retrieval):
        for name in ("execute_text_task", "prepare_text_task", "create_text_task_consent", "load_api_key", "store_api_key", "delete_api_key", "discover_provider_models", "validate_selected_model", "request_ollama_json", "_semantic_note_scores", "_semantic_candidate_scores"):
            fn = getattr(module, name, None)
            if inspect.isfunction(fn):
                offline.forbidden.add(fn.__code__)
    Observer(functions)  # Reject missing/aliased private stages before collection.
    return bridge, functions, {"bridge_sha256": sha(bridge_bytes),
                               "retrieval_sha256": sha(read_file(retrieval_path)),
                               "installed_python_files_checked": len(files),
                               "functions": [{"name": name, "source": "bridge" if name in BRIDGE_FUNCTIONS else "retrieval",
                                              "first_line": fn.__code__.co_firstlineno} for name, fn in functions.items()]}


def replay(home, wheel, identity, work):
    contents, questions = locked_inputs(home)  # Integrity before any product import.
    require(not work.exists(), "work root already exists")
    work.parent.mkdir(parents=True, exist_ok=True)
    work.mkdir()
    for name in ("home", "tmp", "cache", "vault"):
        (work / name).mkdir()
    for name, data in contents.items():
        if name != TABLE:
            target = work / "vault" / name.removeprefix(PREFIX)
            target.parent.mkdir(parents=True, exist_ok=True)
            write_new(target, data)
    os.environ.clear()
    os.environ.update(HOME=str(work / "home"), TMPDIR=str(work / "tmp"), XDG_CACHE_HOME=str(work / "cache"),
                      PYTHONDONTWRITEBYTECODE="1", PATH="/bin:/usr/bin")
    require(sys.getprofile() is None and sys.gettrace() is None, "existing instrumentation hook rejected")
    offline = Offline()
    sys.addaudithook(offline.audit)
    bridge, functions, binding = load_runtime(home, wheel, identity, offline)
    rows = []
    try:
        sys.setprofile(offline.profile)
        for case, query in questions:
            request = dict(vault=str(work / "vault"), provider="ollama", query=query, limit=8,
                           hybrid_retrieval_enabled=False, semantic_rerank_enabled=False)
            plain = bridge._answer_material(request)
            observer = Observer(functions, work)
            traced = observer.run(bridge._answer_material, request)
            require(not offline.attempts, "offline boundary attempted")
            compare_material(plain, traced, observer)
            require(traced[2] == "sparse" and traced[3] is None, "unexpected model/hybrid mode")
            rows.append({"id": case, "query": query, "non_interference": "pass", "trace_complete": True,
                         "material": snapshot(traced), "coverage": coverage(case, traced), "trace": observer.events})
    finally:
        sys.setprofile(None)
    locked_inputs(home)
    for name, data in contents.items():
        if name != TABLE:
            verified(work / "vault" / name.removeprefix(PREFIX), sha(data))
    verified(home / "bridge/omd_home_bridge.py", identity["bridge_sha256"])
    verified(importlib.metadata.distribution("omd").locate_file("omd/retrieval.py"), identity["retrieval_sha256"])
    return {"schema": 1, "collection_status": "complete", "non_interference": "pass", "identity": identity,
            "binding": binding, "corpus_sha256": HASHES, "configuration": {"sparse": True, "limit": 8, "generation": False},
            "trace_semantics": "Array positions are actual observed order, never recomputed ranks. Local snapshots describe state at the reported line after preceding execution; unobserved branch reasons are not inferred. section:N keys are body-context indices, not original file offsets.",
            "summary": {"cases": len(rows), "notes": 9, "pairs_complete": sum(row["coverage"]["pair_complete"] is True for row in rows), "pairs_total": 4},
            "acceptance": "diagnostic only; DEV24/human/A11/A12 and hybrid D01 remain pending", "results": rows}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("home-repo", "wheel", "identity", "work-root"):
        parser.add_argument("--" + name, required=True, type=Path)
    args = parser.parse_args()
    require(sys.flags.isolated and sys.dont_write_bytecode, "use python -IB")
    home, wheel, identity_path = (safe_path(path) for path in (args.home_repo, args.wheel, args.identity))
    work = safe_path(args.work_root, exists=False)
    require(not work.exists() and not work.is_relative_to(home), "new work root must be outside Home source")
    identity = json.loads(read_file(identity_path))
    require(isinstance(identity, dict) and set(identity) == {"home_commit", "engine_commit", "engine_version", "bridge_sha256", "retrieval_sha256", "wheel_sha256"}, "unexpected identity fields")
    try:
        result = replay(home, wheel, identity, work)
    except BaseException as exc:
        if work.is_dir():
            write_new(work / "failure.json", json.dumps({"collection_status": "failed", "error_type": type(exc).__name__, "error": str(exc)}, ensure_ascii=False, indent=2).encode("utf-8"))
        raise
    payload = (json.dumps(result, ensure_ascii=False, indent=2, allow_nan=False) + "\n").encode("utf-8")
    write_new(work / "result.json", payload)
    print(json.dumps({"collection_status": "complete", "cases": 17, "non_interference": "pass", "result_sha256": sha(payload)}))


if __name__ == "__main__":
    main()

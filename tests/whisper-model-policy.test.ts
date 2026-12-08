import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createCaptureRequest } from "../src/capture-request.ts";
import { bridgeErrorMessage, captureErrorMessage, OmdBridge, spawnProcess, type SpawnOptions } from "../src/omd-bridge.ts";

const nodeRequire = createRequire(import.meta.url);
const root = fileURLToPath(new URL("../", import.meta.url));

async function withDesktop<T>(run: () => Promise<T>): Promise<T> {
  const runtime = globalThis as typeof globalThis & { window?: unknown };
  const previous = runtime.window;
  Object.defineProperty(runtime, "window", { value: { require: nodeRequire, setTimeout, clearTimeout }, configurable: true });
  try {
    return await run();
  } finally {
    if (previous === undefined) Reflect.deleteProperty(runtime, "window");
    else Object.defineProperty(runtime, "window", { value: previous, configurable: true });
  }
}

test("plugin transcription children enforce cached models without changing the user's environment", async () => {
  const keys = ["HF_HUB_OFFLINE", "TRANSFORMERS_OFFLINE", "HF_HUB_DISABLE_TELEMETRY"] as const;
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  for (const key of keys) process.env[key] = "0";
  try {
    await withDesktop(async () => {
      const script = `process.stdout.write(JSON.stringify(Object.fromEntries(${JSON.stringify(keys)}.map(k => [k,process.env[k]]))))`;
      const guarded = await spawnProcess(process.execPath, ["-e", script], { localWhisperModelsOnly: true });
      assert.deepEqual(JSON.parse(guarded.stdout), Object.fromEntries(keys.map((key) => [key, "1"])));
      const unrelated = await spawnProcess(process.execPath, ["-e", script]);
      assert.deepEqual(JSON.parse(unrelated.stdout), Object.fromEntries(keys.map((key) => [key, "0"])));
      for (const key of keys) assert.equal(process.env[key], "0");
    });
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

test("Capture and transcript repair request offline models while ordinary bridge actions stay unchanged", async () => {
  await withDesktop(async () => {
    const bridge = new OmdBridge(() => "/opt/omd", () => "python3", () => "/bridge.py");
    const calls: Array<{ args: string[]; options: SpawnOptions }> = [];
    const managed = bridge as unknown as {
      spawnManagedProcess: (command: string, args: string[], options: SpawnOptions) => Promise<{ stdout: string; stderr: string; code: number }>;
    };
    managed.spawnManagedProcess = async (_command, args, options) => {
      calls.push({ args, options });
      const request = options.stdin ? JSON.parse(options.stdin) : null;
      if (request?.action === "retranscribe_transcript_range") return {
        stdout: JSON.stringify({ ok: true, transcript: { context_start_seconds: 0, context_end_seconds: 3, language: "en", segments: [{ start: 1, end: 2, text: "cached words" }], chunk_languages: ["en"], quality_warnings: [] } }),
        stderr: "", code: 0,
      };
      if (request?.action === "search") return { stdout: JSON.stringify({ ok: true, hits: [] }), stderr: "", code: 0 };
      return { stdout: "", stderr: JSON.stringify({ v: 1, event: "error", ts: 1, kind: "transcribe_failed", message: "LocalEntryNotFoundError: offline mode and no cached snapshot" }), code: 1 };
    };
    await assert.rejects(bridge.capture("/opt/omd", createCaptureRequest({ source: "/tmp/audio.mp3" }), "/vault", { enabled: false, model: "", host: "" }, { douyinCookiesPath: "", xhsCookiesPath: "" }, () => {}), /Whisper model/u);
    const capture = calls.find((call) => call.args.includes("--json-events"));
    assert.equal(capture?.options.localWhisperModelsOnly, true);
    await bridge.retranscribeTranscriptRange({ vaultPath: "/vault", configDir: ".obsidian", sessionId: "safe-session" }, "/vault/media.wav", 1, 2, "en");
    const repair = calls.find((call) => call.options.stdin?.includes('"action":"retranscribe_transcript_range"'));
    assert.equal(repair?.options.localWhisperModelsOnly, true);
    await bridge.search("/vault", "hello");
    const search = calls.find((call) => call.options.stdin?.includes('"action":"search"'));
    assert.notEqual(search?.options.localWhisperModelsOnly, true);
    bridge.dispose();
  });
});

test("missing cached Whisper models have manual setup recovery without disguising other failures", () => {
  const failure = (kind: string, message: string) => JSON.stringify({ v: 1, event: "error", ts: 1, kind, message });
  const message = captureErrorMessage(failure("transcribe_failed", "LocalEntryNotFoundError: Cannot find an appropriate cached snapshot folder and outgoing traffic has been disabled."));
  assert.match(message, /Whisper model/u);
  assert.match(message, /Open setup guide/u);
  assert.match(message, /Terminal/u);
  assert.doesNotMatch(captureErrorMessage(failure("fetch_failed", "LocalEntryNotFoundError offline mode"), "https://example.org/"), /Whisper model/u);
  assert.doesNotMatch(captureErrorMessage(failure("transcribe_failed", "ffmpeg could not decode source")), /Whisper model/u);
  assert.match(bridgeErrorMessage({ code: "local_whisper_model_missing", action: "retranscribe_transcript_range" }, "fallback"), /Open setup guide/u);
  const hiddenCause = captureErrorMessage(failure("transcribe_failed", "mlx_whisper produced no JSON for this run in /private/user-cache/_whisper/run-secret"));
  assert.match(hiddenCause, /check the separately installed model and tools/u);
  assert.doesNotMatch(hiddenCause, /not installed|incomplete|private|run-secret/u);
});

test("cancelling Capture or repair takes precedence over simultaneous missing-model failures", async () => {
  await withDesktop(async () => {
    for (const operation of ["capture", "repair"]) {
      const controller = new AbortController();
      const bridge = new OmdBridge(() => "/opt/omd", () => "python3", () => "/bridge.py");
      const managed = bridge as unknown as {
        spawnManagedProcess: () => Promise<{ stdout: string; stderr: string; code: number }>;
      };
      managed.spawnManagedProcess = async () => {
        controller.abort();
        return {
          stdout: JSON.stringify({ ok: false, error: { code: "local_whisper_model_missing", action: "retranscribe_transcript_range" } }),
          stderr: JSON.stringify({ v: 1, event: "error", ts: 1, kind: "transcribe_failed", message: "LocalEntryNotFoundError offline mode" }),
          code: 1,
        };
      };
      const pending = operation === "capture"
        ? bridge.capture("/opt/omd", createCaptureRequest({ source: "/tmp/audio.mp3" }), "/vault", { enabled: false, model: "", host: "" }, { douyinCookiesPath: "", xhsCookiesPath: "" }, () => {}, controller.signal)
        : bridge.retranscribeTranscriptRange({ vaultPath: "/vault", configDir: ".obsidian", sessionId: "safe-session" }, "/vault/media.wav", 1, 2, "en", controller.signal);
      await assert.rejects(pending, (error) => error instanceof Error && error.name === "AbortError", operation);
      bridge.dispose();
    }
  });
});

test("an unsafe selected faster-whisper installation stops before the Capture process", async () => {
  const previous = process.env.OMD_WHISPER_BACKEND;
  process.env.OMD_WHISPER_BACKEND = "faster";
  const temporary = await mkdtemp(join(tmpdir(), "omd-home-whisper-interpreter-"));
  const executable = join(temporary, "omd");
  await writeFile(executable, "#!/actual/engine/python\n");
  try {
    await withDesktop(async () => {
      const calls: string[][] = [];
      const bridge = new OmdBridge(() => executable, () => "/different/bridge/python", () => "/bridge.py");
      const managed = bridge as unknown as {
        spawnManagedProcess: (command: string, args: string[], options: SpawnOptions) => Promise<{ stdout: string; stderr: string; code: number }>;
      };
      managed.spawnManagedProcess = async (command, args, options) => {
        calls.push(args);
        if (args[0] === "inspect") return { stdout: JSON.stringify({ detected_type: "audio_file" }), stderr: "", code: 0 };
        assert.equal(command, "/actual/engine/python");
        assert.equal(JSON.parse(options.stdin ?? "{}").action, "check_local_whisper_compatibility");
        return { stdout: JSON.stringify({ ok: false, error: { code: "local_whisper_setup_required", action: "check_local_whisper_compatibility" } }), stderr: "", code: 1 };
      };
      await assert.rejects(bridge.capture(executable, createCaptureRequest({ source: "/tmp/audio.mp3" }), "/vault", { enabled: false, model: "", host: "" }, { douyinCookiesPath: "", xhsCookiesPath: "" }, () => {}), /tokenizers 0\.15\.2 or newer/u);
      assert.equal(calls.length, 2);
      assert.deepEqual(calls[1], ["/bridge.py"]);
      bridge.dispose();
    });
  } finally {
    await rm(temporary, { recursive: true, force: true });
    if (previous === undefined) delete process.env.OMD_WHISPER_BACKEND;
    else process.env.OMD_WHISPER_BACKEND = previous;
  }
});

test("an unused optional faster-whisper installation does not block webpage or PDF Capture", async () => {
  const previous = process.env.OMD_WHISPER_BACKEND;
  process.env.OMD_WHISPER_BACKEND = "faster";
  try {
    await withDesktop(async () => {
      for (const [source, detectedType] of [["https://example.org/", "generic_url"], ["/tmp/document.pdf", "document_file"]]) {
        const calls: string[][] = [];
        const bridge = new OmdBridge(() => "/opt/omd", () => "/other/python", () => "/bridge.py");
        const managed = bridge as unknown as {
          spawnManagedProcess: (command: string, args: string[], options: SpawnOptions) => Promise<{ stdout: string; stderr: string; code: number }>;
        };
        managed.spawnManagedProcess = async (_command, args, options) => {
          calls.push(args);
          assert.equal(options.stdin, undefined);
          if (args[0] === "inspect") return { stdout: JSON.stringify({ detected_type: detectedType }), stderr: "", code: 0 };
          return { stdout: "", stderr: JSON.stringify({ v: 1, event: "error", ts: 1, kind: "fetch_failed", message: "source offline" }), code: 1 };
        };
        await assert.rejects(bridge.capture("/opt/omd", createCaptureRequest({ source }), "/vault", { enabled: false, model: "", host: "" }, { douyinCookiesPath: "", xhsCookiesPath: "" }, () => {}), /capture failed/u);
        assert.equal(calls.length, 2);
        assert.ok(calls[1]?.includes("--json-events"));
        bridge.dispose();
      }
    });
  } finally {
    if (previous === undefined) delete process.env.OMD_WHISPER_BACKEND;
    else process.env.OMD_WHISPER_BACKEND = previous;
  }
});

test("transcript repair exposes an allowlisted missing-model error without raw paths", () => {
  const script = [
    "import json",
    "import bridge.omd_home_bridge as bridge",
    "exc = bridge.BridgeSafeError(bridge.LOCAL_WHISPER_MODEL_MISSING_MESSAGE, code='local_whisper_model_missing')",
    "print(json.dumps(bridge._error_payload(exc, 'retranscribe_transcript_range')))",
  ].join("\n");
  const result = spawnSync("python3", ["-c", script], { cwd: root, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const error = JSON.parse(result.stdout);
  assert.equal(error.code, "local_whisper_model_missing");
  assert.match(error.message, /Open setup guide/u);
  assert.doesNotMatch(error.message, /\/Users\/|token|https?:/iu);
});

test("old tokenizers fail closed only for the selected faster-whisper backend", () => {
  const script = [
    "import json, os",
    "import bridge.omd_home_bridge as bridge",
    "outcomes = {}",
    "for backend, version in [('mlx', '0.13.3'), ('faster', '0.13.3'), ('faster-whisper', '0.15.2'), ('faster_whisper', '0.22.1'), ('faster', 'unknown')]:",
    "    os.environ['OMD_WHISPER_BACKEND'] = backend",
    "    bridge.importlib.metadata.version = lambda name: version",
    "    try:",
    "        bridge._check_local_whisper_compatibility()",
    "        outcomes[backend + ':' + version] = 'allowed'",
    "    except bridge.BridgeSafeError as exc:",
    "        outcomes[backend + ':' + version] = bridge._error_payload(exc, 'check_local_whisper_compatibility')",
    "print(json.dumps(outcomes))",
  ].join("\n");
  const result = spawnSync("python3", ["-c", script], { cwd: root, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const outcomes = JSON.parse(result.stdout);
  assert.equal(outcomes["mlx:0.13.3"], "allowed");
  assert.equal(outcomes["faster-whisper:0.15.2"], "allowed");
  assert.equal(outcomes["faster_whisper:0.22.1"], "allowed");
  for (const key of ["faster:0.13.3", "faster:unknown"]) {
    assert.equal(outcomes[key].code, "local_whisper_setup_required");
    assert.match(outcomes[key].message, /Open setup guide/u);
  }
});

test("repair distinguishes missing or partial models from decoding failures and keeps cached transcription working", () => {
  const script = [
    "import json, shutil, subprocess, sys, tempfile, types",
    "from pathlib import Path",
    "import bridge.omd_home_bridge as bridge",
    "root = Path(tempfile.mkdtemp(prefix='omd-home-offline-repair-'))",
    "try:",
    "    (root / '.obsidian').mkdir()",
    "    request = {'vault': str(root), 'config_dir': '.obsidian', 'session_id': 'safe-session'}",
    "    cache = bridge._repair_cache_directory(request, create=True)",
    "    media = cache / 'source.wav'",
    "    media.write_bytes(b'audio')",
    "    audio = types.ModuleType('omd._audio')",
    "    audio.duration_seconds = lambda path: 40.0",
    "    reel = types.ModuleType('omd.reel')",
    "    reel.DEFAULT_MODEL = 'original-selected-model'",
    "    sys.modules['omd'] = types.ModuleType('omd')",
    "    sys.modules['omd._audio'] = audio",
    "    sys.modules['omd.reel'] = reel",
    "    bridge._clip_repair_audio = lambda source, output, start, end: output.write_bytes(b'clip')",
    "    results = {}",
    "    for state in ['empty', 'partial', 'decode', 'no-json', 'cached']:",
    "        def transcribe(clip, workdir, model, language):",
    "            assert model == 'original-selected-model' and language == 'en'",
    "            if state == 'empty': raise subprocess.CalledProcessError(1, ['mlx_whisper'], stderr='LocalEntryNotFoundError: outgoing traffic has been disabled; /Users/private/cache')",
    "            if state == 'partial': raise FileNotFoundError('/Users/private/cache/weights.npz')",
    "            if state == 'decode': raise RuntimeError('ffmpeg cannot decode /Users/private/source')",
    "            if state == 'no-json': raise SystemExit(1)",
    "            return {'language': 'en', 'segments': [{'start': 9, 'end': 12, 'text': 'cached words'}]}",
    "        reel.transcribe = transcribe",
    "        try:",
    "            results[state] = bridge._retranscribe_transcript_range({**request, 'media_path': str(media), 'start_seconds': 10, 'end_seconds': 20, 'context_seconds': 8, 'language': 'en'})",
    "        except Exception as exc:",
    "            results[state] = bridge._error_payload(exc, 'retranscribe_transcript_range')",
    "    print(json.dumps(results))",
    "finally:",
    "    shutil.rmtree(root)",
  ].join("\n");
  const result = spawnSync("python3", ["-c", script], { cwd: root, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const outcomes = JSON.parse(result.stdout);
  for (const state of ["empty", "partial"]) {
    assert.equal(outcomes[state].code, "local_whisper_model_missing", state);
    assert.match(outcomes[state].message, /install the model separately in Terminal/u);
  }
  assert.notEqual(outcomes.decode.code, "local_whisper_model_missing");
  assert.equal(outcomes["no-json"].code, "local_whisper_transcription_failed");
  assert.match(outcomes["no-json"].message, /check the separately installed model and tools/u);
  assert.equal(outcomes.cached.segments[0].text, "cached words");
  assert.doesNotMatch(JSON.stringify(outcomes), /Users\/private/u);
});

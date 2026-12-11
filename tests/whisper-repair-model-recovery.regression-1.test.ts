import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));

// Regression: ISSUE-024-01 — b6's string SystemExit hid Whisper setup guidance.
// Found by /qa on 2026-12-11 using a separately installed b6 engine.
// Report: private QA release-024/whisper-model-policy-2026-12-11.md
void test("repair recovers b6's MLX fatal message while preserving unrelated exits", () => {
  const script = [
    "import json, shutil, sys, tempfile, types",
    "from pathlib import Path",
    "import bridge.omd_home_bridge as bridge",
    "root = Path(tempfile.mkdtemp(prefix='omd-home-whisper-fatal-'))",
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
    "    fixtures = {'b6-text': 'error: mlx_whisper produced no JSON for this run in /Users/private/cache/run-secret', 'numeric': 1, 'success-exit': 0, 'other-code': 2, 'decode': 'error: ffmpeg cannot decode /Users/private/source', 'other-text': 'error: unrelated tool failed'}",
    "    results = {}",
    "    for state, code in fixtures.items():",
    "        def transcribe(clip, workdir, model, language):",
    "            assert model == 'original-selected-model' and language == 'en'",
    "            raise SystemExit(code)",
    "        reel.transcribe = transcribe",
    "        try:",
    "            bridge._retranscribe_transcript_range({**request, 'media_path': str(media), 'start_seconds': 10, 'end_seconds': 20, 'context_seconds': 8, 'language': 'en'})",
    "        except bridge.BridgeSafeError as exc:",
    "            results[state] = bridge._error_payload(exc, 'retranscribe_transcript_range')",
    "        except SystemExit as exc:",
    "            results[state] = {'propagated': True, 'unchanged': exc.code == code}",
    "    print(json.dumps(results))",
    "finally:",
    "    shutil.rmtree(root)",
  ].join("\n");
  const result = spawnSync("python3", ["-c", script], { cwd: root, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const outcomes = JSON.parse(result.stdout) as Record<string, {
    code?: string;
    message?: string;
    propagated?: boolean;
    unchanged?: boolean;
  }>;
  for (const state of ["b6-text", "numeric"]) {
    assert.equal(outcomes[state].code, "local_whisper_transcription_failed", state);
    const message = outcomes[state].message ?? "";
    assert.match(message, /Open setup guide/u);
    assert.match(message, /check the separately installed model and tools/u);
    assert.doesNotMatch(message, /not installed|incomplete/u);
  }
  for (const state of ["success-exit", "other-code", "decode", "other-text"]) {
    assert.deepEqual(outcomes[state], { propagated: true, unchanged: true }, state);
  }
  assert.doesNotMatch(JSON.stringify(outcomes), /Users\/private|run-secret/u);
});

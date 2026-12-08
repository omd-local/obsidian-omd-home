import assert from "node:assert/strict";
import test from "node:test";
import { captureErrorMessage } from "../src/omd-bridge.ts";

const source = "https://www.xiaohongshu.com/explore/example";
const optionalToolsGuide = "https://github.com/omd-local/markdown-everything#optional-transcription-and-ocr";

const failures = [
  {
    kind: "xhs_audio_extract_failed",
    phase: /video downloaded, but OMD could not extract its audio/u,
    tool: "ffmpeg",
  },
  {
    kind: "xhs_transcription_failed",
    phase: /audio was prepared, but local transcription could not finish/u,
    tool: "Whisper",
  },
] as const;

for (const failure of failures) {
  for (const terminalEvent of ["error", "fatal"] as const) {
    test(`${failure.kind} ${terminalEvent} directs recovery to the selected engine and optional tools`, () => {
      const stderr = [
        JSON.stringify({ v: 1, ts: 1, event: terminalEvent, kind: failure.kind, message: "Private backend detail SECRET" }),
        JSON.stringify({ v: 1, ts: 2, event: "stage", message: "Cleaning up" }),
      ].join("\n");

      const message = captureErrorMessage(stderr, source);

      assert.match(message, failure.phase);
      assert.ok(message.includes(failure.tool));
      assert.match(message, /omd doctor/u);
      assert.match(message, /same OMD executable.+Settings → OMD Home → Capture and processing/u);
      assert.ok(message.includes(optionalToolsGuide));
      assert.match(message, /Retry capture/u);
      assert.doesNotMatch(message, /Check setup|AI answers|SECRET|No note|No transcript/u);
    });
  }
}

test("a Rednote formatting failure still reports that the transcript was created", () => {
  const stderr = JSON.stringify({ v: 1, ts: 1, event: "error", kind: "xhs_polish_failed", message: "Formatting failed" });

  const message = captureErrorMessage(stderr, source);

  assert.match(message, /transcript was created.+Markdown polish could not finish/u);
  assert.doesNotMatch(message, /No note|No transcript/u);
});

const captureEvent = (event: string, kind: string, message: string) => JSON.stringify({ v: 1, ts: 1, event, kind, message });
const genericPageFailure = "OMD could not load the page. Check the local browser capture setup and try again.";
const notFoundDiagnostic = "direct webpage conversion failed (requests.exceptions.HTTPError: 404 Client Error: Not Found for url: https://example.com/missing); trying public HTML/RSS fallback";
const manualPageFallback = "Open the page in your browser, save it as HTML or PDF, then drop that local file into OMD. OMD does not bypass access controls or platform restrictions.";

test("b6 warn-only webpage failure preserves its HTTP diagnostic without a fabricated terminal error", () => {
  const rawEvents = [
    { event: "recognition_resolved", recognition: { ocr: { requested: "eng", effective: "eng", source: "explicit" }, asr: { requested: "auto", mode: "auto-detect", effective: null, source: "explicit" } }, v: 1, ts: 1 },
    { event: "stage", work_v: 2, stage_id: "convert", state: "indeterminate", elapsed_s: 0, attempt: 1, peak_memory_bytes: 29179904, name: "converting", v: 1, ts: 1 },
    { event: "warn", message: notFoundDiagnostic, v: 1, ts: 2 },
    { event: "warn", message: "webpage fallback unavailable: unsupported response type: text/html; charset=utf-8", v: 1, ts: 3 },
    { event: "warn", message: manualPageFallback, v: 1, ts: 3 },
    { event: "stage_state", work_v: 2, stage_id: "convert", state: "failed", elapsed_s: 0.47, attempt: 1, peak_memory_bytes: 34455552, v: 1, ts: 3 },
  ];
  const stderr = rawEvents.map((event) => JSON.stringify(event)).join("\n");

  const message = captureErrorMessage(stderr, "https://example.com/missing");

  assert.match(message, /page.+not found.+HTTP 404/iu);
  assert.match(message, /Check.+URL.+browser.+Retry capture/u);
  assert.doesNotMatch(message, /browser capture setup|https?:\/\/|requests\.exceptions/u);
  for (const warning of [
    "Fallback authentication failed: cookies rejected",
    "ConnectionError: connection refused while loading fallback",
  ]) {
    const laterFailure = [...rawEvents.slice(0, 4), { event: "warn", message: warning, v: 1, ts: 3 }, ...rawEvents.slice(4)];
    assert.doesNotMatch(captureErrorMessage(laterFailure.map((event) => JSON.stringify(event)).join("\n"), "https://example.com/missing"), /HTTP 404/u);
  }
});

test("a confirmed webpage HTTP 404 survives generic final errors and trailing cleanup", () => {
  const stderr = [
    captureEvent("warn", "", notFoundDiagnostic),
    captureEvent("warn", "", "webpage fallback unavailable: unsupported response type: text/html"),
    captureEvent("error", "error", genericPageFailure),
    captureEvent("stage", "", "Cleaning up"),
  ].join("\n");

  const message = captureErrorMessage(stderr, "https://example.com/missing");

  assert.match(message, /page.+not found.+HTTP 404/iu);
  assert.match(message, /Check.+URL.+browser.+Retry capture/u);
  assert.doesNotMatch(message, /browser capture setup|https?:\/\/|requests\.exceptions/u);
});

test("ordinary numbers, URLs and progress messages cannot become HTTP 404 failures", () => {
  for (const diagnostic of [
    "The page has 404 words and conversion could not finish.",
    "Conversion failed for https://example.com/HTTP:404.",
    "Conversion failed for https://example.com/404?status=404.",
  ]) {
    const stderr = [captureEvent("warn", "", diagnostic), captureEvent("error", "error", genericPageFailure)].join("\n");
    assert.doesNotMatch(captureErrorMessage(stderr, "https://example.com/404"), /HTTP 404/u);
  }
  const progressOnly = [captureEvent("stage", "", "HTTP 404"), captureEvent("error", "error", genericPageFailure)].join("\n");
  assert.doesNotMatch(captureErrorMessage(progressOnly, "https://example.com/404"), /HTTP 404/u);
});

test("newer access failures and terminal cancellation or network failures take priority over an earlier 404", () => {
  for (const terminal of [
    captureEvent("fatal", "cookies_rejected", "Cookies rejected"),
    captureEvent("error", "error", "HTTP Error 403: Forbidden"),
    captureEvent("error", "cancelled", "Capture cancelled"),
    captureEvent("error", "error", "The request timed out while loading the browser page"),
    captureEvent("error", "error", "ConnectionError: connection refused by the browser"),
  ]) {
    const stderr = [captureEvent("warn", "", notFoundDiagnostic), terminal].join("\n");
    assert.doesNotMatch(captureErrorMessage(stderr, "https://www.xiaohongshu.com/explore/example"), /HTTP 404/u);
  }
  const deniedFallback = [
    captureEvent("warn", "", notFoundDiagnostic),
    captureEvent("warn", "", "HTTP Error 403: Forbidden"),
    captureEvent("error", "error", genericPageFailure),
  ].join("\n");
  assert.doesNotMatch(captureErrorMessage(deniedFallback, "https://example.com/missing"), /HTTP 404/u);
  const networkFallback = [
    captureEvent("warn", "", notFoundDiagnostic),
    captureEvent("warn", "", "ConnectionError: connection refused while loading fallback"),
    captureEvent("error", "error", genericPageFailure),
  ].join("\n");
  assert.doesNotMatch(captureErrorMessage(networkFallback, "https://example.com/missing"), /HTTP 404/u);
  const authenticationFallback = [
    captureEvent("warn", "", notFoundDiagnostic),
    captureEvent("warn", "", "Fallback authentication failed: cookies rejected"),
    captureEvent("error", "error", genericPageFailure),
  ].join("\n");
  assert.doesNotMatch(captureErrorMessage(authenticationFallback, "https://example.com/missing"), /HTTP 404/u);
});

test("a confirmed 404 cannot replace file or conversion-specific failures", () => {
  for (const [kind, message, source] of [
    ["file_not_found", "File not found", "/tmp/report-404.pdf"],
    ["unsupported_extension", "Unsupported extension", "https://example.com/archive"],
    ["parse_failed", "The converter created empty output", "https://example.com/article"],
  ]) {
    const stderr = [captureEvent("warn", "", notFoundDiagnostic), captureEvent("error", kind, message)].join("\n");
    assert.doesNotMatch(captureErrorMessage(stderr, source), /HTTP 404/u);
  }
});

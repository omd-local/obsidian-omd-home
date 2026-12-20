import assert from "node:assert/strict";
import test from "node:test";
import {
  canOpenOllamaDesktopApp,
  openOllamaDesktopApp,
  type OllamaAppExecFile,
  type OllamaAppLaunchOptions,
} from "../src/ollama-app.ts";

test("canOpenOllamaDesktopApp limits the native opener to macOS", () => {
  assert.equal(canOpenOllamaDesktopApp("darwin"), true);
  assert.equal(canOpenOllamaDesktopApp("win32"), false);
  assert.equal(canOpenOllamaDesktopApp("linux"), false);
});

test("openOllamaDesktopApp launches the installed macOS app without a shell", async () => {
  const calls: Array<{ executable: string; args: string[]; options: OllamaAppLaunchOptions }> = [];
  const execFile: OllamaAppExecFile = (executable, args, options, callback) => {
    calls.push({ executable, args, options });
    callback(null);
  };

  const parent = process.env;
  try {
    process.env = { ...parent, ANTHROPIC_API_KEY: "synthetic", OMD_WHISPER_BACKEND: "synthetic" };
    await openOllamaDesktopApp(execFile, "darwin");
  } finally {
    process.env = parent;
  }

  assert.equal(calls.length, 1);
  const [{ executable, args, options }] = calls;
  assert.equal(executable, "/usr/bin/open");
  assert.deepEqual(args, ["-a", "Ollama"]);
  assert.equal(options.timeout, 5_000);
  assert.equal(options.windowsHide, true);
  assert.ok(options.env);
  assert.equal(options.env.PATH, process.env.PATH);
  assert.equal(options.env.ANTHROPIC_API_KEY, undefined);
  assert.equal(options.env.OMD_WHISPER_BACKEND, undefined);
});

test("openOllamaDesktopApp rejects unavailable process APIs and launch failures", async () => {
  await assert.rejects(
    openOllamaDesktopApp(null, "darwin"),
    /process APIs are unavailable/u,
  );
  await assert.rejects(
    openOllamaDesktopApp(() => undefined, "linux"),
    /macOS only/u,
  );
  await assert.rejects(
    openOllamaDesktopApp((_executable, _args, _options, callback) => {
      callback(new Error("missing app"));
    }, "darwin"),
    /could not be opened/u,
  );
});

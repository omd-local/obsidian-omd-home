import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { buildConnectionSummary, deriveLocalAiDaemonCode, describeDaemonReadiness } from "../src/local-ai-readiness.ts";
import { LocalAiError } from "../src/ollama-local-types.ts";

const host = "http://localhost:12000";
const cli = { state: "ready" as const, executable: "/Applications/Ollama.app/Contents/Resources/ollama", detail: "verified" };

test("empty model catalogs give exact feature-scoped recovery rather than an incomplete command", () => {
  for (const workflow of ["qa", "capture", "enrichment", "embedding"] as const) {
    const model = workflow === "embedding" ? "bge-m3" : "my-local-text:latest";
    const message = describeDaemonReadiness("no_models_installed", { model, host, workflow, cli });
    assert.ok(message.includes(`OLLAMA_HOST='${host}' '${cli.executable}' pull ${model}`));
    assert.match(message, /Check setup/u);
    assert.match(message, workflow === "embedding" ? /embedding/iu : /text/iu);
    if (workflow === "embedding") assert.doesNotMatch(message, /text model/iu);
  }
});

test("model recovery never offers a partial, unsafe, remote, or missing-CLI install command", () => {
  assert.doesNotMatch(describeDaemonReadiness("no_models_installed"), /ollama pull/u);
  const input = { model: "my-text", host, workflow: "enrichment" as const, cli };
  for (const override of [
    { model: "" }, { model: "x; echo nope" }, { model: "x:cloud" },
    { host: "https://remote.test:1234" },
    { cli: { state: "missing" as const, executable: null, detail: "Missing CLI" } },
  ]) {
    const message = describeDaemonReadiness("no_models_installed", { ...input, ...override });
    assert.doesNotMatch(message, /\bpull\b/u);
    assert.match(message, /Settings.*OMD Home.*Check setup/u);
  }
  const windows = describeDaemonReadiness("no_models_installed", { model: "my-text", host, workflow: "enrichment", windows: true });
  assert.ok(windows.includes('cmd.exe /d /c "set OLLAMA_HOST=http://localhost:12000&& ollama pull my-text"'));
});

test("the production safety gate gives recovery for the exact invoked workflow and preserves its draft", async () => {
  const source = ts.createSourceFile("main.ts", readFileSync("src/main.ts", "utf8"), ts.ScriptTarget.Latest, true);
  const method = source.statements.flatMap((node) => ts.isClassDeclaration(node) ? [...node.members] : [])
    .find((node) => node.name?.getText(source) === "runLocalAiSafetyGate");
  assert.ok(method);
  const compiled = ts.transpileModule(`class Harness { ${method.getText(source)} }`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  const plugin = new Function("LocalAiError", "deriveLocalAiDaemonCode", "buildConnectionSummary", "describeDaemonReadiness", "isAbortError", "isModelReadinessCode", `${compiled}\nreturn new Harness();`)(
    LocalAiError, deriveLocalAiDaemonCode, buildConnectionSummary, describeDaemonReadiness, () => false, () => true,
  );
  const draft = { title: "Unsaved review", content: "Keep my work" };
  Object.assign(plugin, {
    ollamaCli: cli,
    ollamaLocalClient: { status: async () => ({ cloud: { disabled: true } }), tags: async () => [] },
    localAiSummaries: new Map(), localAiState: { activeAction: "" },
    syncLocalAiState() {}, setLocalAiFailure() {}, draft,
    safeShowModel: async () => assert.fail("An empty catalog must not inspect or generate a model"),
  });
  for (const workflow of ["qa", "capture", "enrichment"] as const) {
    await assert.rejects(plugin.runLocalAiSafetyGate({ enabled: true, workflow, provider: "ollama", host, model: "exact-model" }),
      (error: unknown) => error instanceof LocalAiError && error.code === "no_models_installed"
        && error.message.includes("pull exact-model") && error.message.includes("Check setup"));
    assert.equal(plugin.draft, draft);
  }
  plugin.ollamaLocalClient.tags = async () => [{ name: "another-local-model", capabilities: ["completion"] }];
  plugin.safeShowModel = async () => { throw new LocalAiError("selected_model_missing", "Missing selected model"); };
  plugin.storeLiveGateModelResult = () => {};
  await assert.rejects(plugin.runLocalAiSafetyGate({ enabled: true, workflow: "enrichment", provider: "ollama", host, model: "missing-text" }),
    (error: unknown) => error instanceof LocalAiError && error.code === "selected_model_missing"
      && error.message.includes("pull missing-text") && error.message.includes("Check setup"));
  assert.equal(plugin.draft, draft);
});

import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { detectOllamaCli, OLLAMA_CLI_CHECKING, type OllamaCliState } from "../src/ollama-cli.ts";
import { classifyEmbeddingSetup, localModelNamesMatch, localModelPullCommand, textModelInstallGuidance } from "../src/local-ai-readiness.ts";

const command = localModelPullCommand as (model: string, host: string, windows: boolean, executable?: string | null) => string | null;
const host = "http://localhost:11434";
const model = "qwen3:4b-instruct";
const appCli = "/Applications/Ollama.app/Contents/Resources/ollama";
const environment = { platform: "darwin", home: "/Users/Sam's Mac", path: "/usr/bin:/bin" };
const ready: OllamaCliState = { state: "ready", executable: appCli, detail: "Using Ollama.app’s built-in command. No Terminal command-line setup is needed." };

test("a detected app CLI generates an absolute command without relying on a Terminal PATH entry", () => {
  assert.equal(command(model, host, false, "/Applications/Ollama.app/Contents/Resources/ollama"),
    `OLLAMA_HOST='${host}' '/Applications/Ollama.app/Contents/Resources/ollama' pull ${model}`);
});

test("discovery verifies the bundled macOS CLI even when no ollama command is on PATH", async () => {
  const calls: unknown[] = [];
  const result = await detectOllamaCli(async (exe, args, options) => {
    calls.push({ exe, args, options });
    return { code: 0, stdout: "ollama version is 0.15.0", stderr: "" };
  }, environment, async (exe) => exe === appCli);
  assert.deepEqual(result, ready);
  assert.deepEqual(calls, [{ exe: appCli, args: ["--version"], options: {
    timeoutMs: 2000, maxStdoutChars: 4096, maxStderrChars: 4096, shell: false,
  } }]);
});

test("discovery supports user Applications with spaces and apostrophes", async () => {
  const userCli = environment.home + "/Applications/Ollama.app/Contents/Resources/ollama";
  const result = await detectOllamaCli(async () => ({ code: 0, stdout: "ollama version is 0.15.0", stderr: "" }), environment, async (exe) => exe === userCli);
  assert.equal(result?.executable, userCli);
});

test("discovery accepts a local client version when its daemon is stopped", async () => {
  const result = await detectOllamaCli(async () => ({ code: 1, stdout: "", stderr: "Warning: could not connect to a running Ollama instance\nWarning: client version is 0.15.0" }), environment, async (exe) => exe === appCli);
  assert.equal(result?.state, "ready");
});

test("a broken app falls through to a verified standard CLI path", async () => {
  const result = await detectOllamaCli(async (exe) => {
    if (exe === appCli) throw new Error("Timed out");
    return { code: 0, stdout: "ollama version is 0.15.0", stderr: "" };
  }, environment, async (exe) => [appCli, "/opt/homebrew/bin/ollama"].includes(exe));
  assert.equal(result?.executable, "/opt/homebrew/bin/ollama");
  assert.match(result?.detail ?? "", /full path/u);
});

test("missing and unusable CLIs produce repair instructions without a misleading install command", async () => {
  const missing = await detectOllamaCli(async () => assert.fail("Missing files must not be executed"), environment, async () => false);
  assert.equal(missing?.state, "missing");
  assert.equal(missing?.executable, null);
  assert.match(missing?.detail ?? "", /Move Ollama.app to Applications.+open.+Check setup/u);
  const unavailable = await detectOllamaCli(async () => ({ code: 0, stdout: "unrelated executable", stderr: "" }), environment, async (exe) => exe === appCli);
  assert.equal(unavailable?.state, "unavailable");
  assert.equal(unavailable?.executable, null);
  assert.match(unavailable?.detail ?? "", /Reopen.+reinstall.+Check setup/u);
});

test("discovery bounds probes, ignores relative/control-character PATH entries and does not run a shell", async () => {
  const calls: string[] = [];
  const result = await detectOllamaCli(async (exe, args, options) => {
    calls.push(exe);
    assert.deepEqual(args, ["--version"]);
    assert.equal(options.shell, false);
    throw new Error("unusable");
  }, { ...environment, path: ".:relative:/unsafe\npath:/custom/bin" }, async () => true);
  assert.equal(result?.state, "unavailable");
  assert.equal(calls.length, 4);
  assert.ok(calls.every((exe) => exe.startsWith("/") && !exe.includes("\n")));
});

test("non-macOS platforms retain their existing command flow without filesystem or process probes", async () => {
  for (const platform of ["win32", "linux"]) {
    assert.equal(await detectOllamaCli(async () => assert.fail("Unexpected process"), { ...environment, platform }, async () => assert.fail("Unexpected file access")), undefined);
  }
  assert.equal(command(model, host, true), `cmd.exe /d /c "set OLLAMA_HOST=${host}&& ollama pull ${model}"`);
});

class Element {
  children: Element[] = [];
  parent: Element | null = null;
  textContent = "";
  tag = "";
  attr: Record<string, string> = {};
  disabled = false;
  events: Record<string, () => Promise<void>> = {};
  createEl(tag: string, options: { text?: string; attr?: Record<string, string>; href?: string } = {}): Element {
    const el = new Element(); el.tag = tag; el.textContent = options.text ?? "";
    el.attr = { ...options.attr, ...(options.href ? { href: options.href } : {}) };
    this.appendChild(el); return el;
  }
  appendChild(el: Element): void {
    if (el.parent) el.parent.children = el.parent.children.filter((child) => child !== el);
    el.parent = this; this.children.push(el);
  }
  createDiv(options = {}): Element { return this.createEl("div", options); }
  createSpan(options = {}): Element { return this.createEl("span", options); }
  addClass(): void {}
  setAttribute(key: string, value: string): void { this.attr[key] = value; }
  addEventListener(event: string, action: () => unknown): void {
    this.events[event] = async () => { action(); await new Promise<void>((resolve) => setImmediate(resolve)); };
  }
  all(): Element[] { return [this, ...this.children.flatMap((el) => el.all())]; }
  text(): string { return this.all().map((el) => el.textContent).join("\n"); }
}

function methods(file: string, names: string[]): string {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  return source.statements.filter(ts.isClassDeclaration).flatMap((node) => [...node.members])
    .filter((node) => node.name && names.includes(node.name.getText(source))).map((node) => node.getText(source)).join("\n");
}

function card(cli: OllamaCliState) {
  const writes: string[] = [];
  const plugin = {
    ollamaCli: cli, settings: { ollamaHost: host },
    localAiState: { daemonCode: "selected_model_missing", connectionCode: "ready", daemonDetail: "Selected model missing.", models: [], catalogCheckedAt: 1,
      workflows: { qa: { model, enabled: true, code: "selected_model_missing" } } },
    aiSetupBusy: () => false, captureFailureForCurrentIssue: () => null, checkLocalAiConnection: async () => {},
  };
  const compiled = ts.transpileModule(`class Card { constructor(plugin) { this.plugin = plugin; } ${methods("src/home-view.ts", ["renderLocalAiAttention", "renderLocalModelInstall"])} }`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const instance = new Function("textModelInstallGuidance", "localModelNamesMatch", "localModelPullCommand", "canOpenOllamaDesktopApp", "formatIssueTime", "process", "navigator", "plugin", compiled + "\nreturn new Card(plugin);")(
    textModelInstallGuidance, localModelNamesMatch, localModelPullCommand, () => false, () => "now", { platform: "darwin" }, { clipboard: { writeText: async (text: string) => { writes.push(text); } } }, plugin,
  );
  const body = new Element(); instance.renderLocalAiAttention(body);
  return { body, plugin, writes };
}

test("Home copies the verified app path and explains that Terminal command-line setup is unnecessary", async () => {
  const { body, writes } = card(ready);
  assert.match(body.text(), /Ollama.app found/u);
  assert.equal(body.all().filter((el) => el.tag === "code")[0]?.textContent, command(model, host, false, appCli));
  await body.all().find((el) => el.textContent === "Copy install command")!.events.click();
  assert.deepEqual(writes, [command(model, host, false, appCli)]);
  assert.match(body.text(), /Command copied.+Terminal/u);
  assert.doesNotMatch(writes[0], /\]\(http/u);
});

test("Home withholds installation while checking and shows official repair guidance when CLI is absent", () => {
  for (const cli of [OLLAMA_CLI_CHECKING, { state: "missing", executable: null, detail: "Move Ollama.app to Applications and open it, then choose Check setup." }, { state: "unavailable", executable: null, detail: "Reinstall Ollama, then choose Check setup." }] as OllamaCliState[]) {
    const { body } = card(cli);
    assert.equal(body.all().filter((el) => el.tag === "code").length, 0);
    assert.equal(body.all().filter((el) => el.textContent === "Copy install command").length, 0);
    assert.ok(body.all().some((el) => el.textContent === "Check setup"));
    assert.match(body.text(), new RegExp(cli.detail.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"), "u"));
    assert.equal(body.all().some((el) => el.attr.href === "https://ollama.com/download/mac"), cli.state !== "checking");
  }
});

test("Home rejects a stale app command when CLI detection is rechecking", async () => {
  const { body, plugin, writes } = card(ready);
  plugin.ollamaCli = { ...OLLAMA_CLI_CHECKING };
  await body.all().find((el) => el.textContent === "Copy install command")!.events.click();
  assert.deepEqual(writes, []);
  assert.match(body.text(), /Check setup.+settings changed/u);
});

test("text and embedding setup reuse the same verified executable and suppress unavailable commands", () => {
  const input = { model, host, models: [], catalogChecked: true, connectionCode: "ready" as const, code: "selected_model_missing" as const };
  assert.equal(textModelInstallGuidance({ ...input, cli: ready })?.pullCommand, command(model, host, false, appCli));
  assert.equal(classifyEmbeddingSetup({ ...input, model: "bge-m3", cli: ready }).pullCommand, command("bge-m3", host, false, appCli));
  for (const cli of [OLLAMA_CLI_CHECKING, { state: "missing", executable: null, detail: "Move Ollama.app to Applications." }] as OllamaCliState[]) {
    assert.equal(textModelInstallGuidance({ ...input, cli })?.pullCommand, null);
    assert.equal(classifyEmbeddingSetup({ ...input, cli }).pullCommand, null);
    assert.equal(classifyEmbeddingSetup({ ...input, cli }).detail, cli.detail);
  }
});

test("CLI readiness is separate from the daemon and never implies a missing model was installed", async () => {
  const h = card(ready);
  await h.body.all().find((el) => el.textContent === "Copy install command")!.events.click();
  assert.equal(h.plugin.localAiState.daemonCode, "selected_model_missing");
  assert.equal(h.plugin.ollamaCli.state, "ready");
  assert.match(h.body.text(), /After download: Check setup/u);
});

test("setup checks refresh CLI discovery, share in-flight work and avoid updates after unload", async () => {
  let finish!: (state: OllamaCliState) => void;
  let probes = 0;
  let renders = 0;
  const compiled = ts.transpileModule(`class Plugin { ${methods("src/main.ts", ["checkOllamaCli", "beginLocalAiAction"])} }`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const plugin = new Function("detectOllamaCli", "OLLAMA_CLI_CHECKING", "spawnProcess", "process", compiled + "\nreturn new Plugin();")(
    () => { probes++; return new Promise<OllamaCliState>((resolve) => { finish = resolve; }); }, OLLAMA_CLI_CHECKING, () => assert.fail("Probe boundary"), { platform: "darwin" },
  );
  Object.assign(plugin, { localAiActionToken: 0, unloaded: false, syncLocalAiState() {}, refreshHomeViews() { renders++; }, settingTab: { refreshLocalAiSection() { renders++; } } });
  plugin.beginLocalAiAction("check-connection");
  const pending = plugin.checkOllamaCli();
  assert.equal(probes, 1);
  assert.equal(plugin.ollamaCli.state, "checking");
  assert.equal(plugin.ollamaCli.executable, null);
  finish(ready); await pending;
  assert.equal(plugin.ollamaCli.executable, appCli);
  assert.equal(renders, 2);
  plugin.beginLocalAiAction("refresh-models");
  const second = plugin.checkOllamaCli();
  assert.equal(probes, 2);
  plugin.unloaded = true;
  finish(ready); await second;
  assert.equal(renders, 2);
  assert.equal(plugin.ollamaCli.state, "checking");
});

for (const kind of ["text", "embedding"] as const) {
  test(`${kind} Settings show the app command or actionable CLI repair instead of a bare command`, () => {
    for (const cli of [ready, OLLAMA_CLI_CHECKING, { state: "missing", executable: null, detail: "Move Ollama.app to Applications and open it, then choose Check setup." }] as OllamaCliState[]) {
      const body = new Element();
      class Setting {
        settingEl: Element;
        descEl: Element;
        constructor(container: Element) { this.settingEl = container.createDiv(); this.descEl = this.settingEl.createDiv(); }
        setName(): this { return this; }
        setDesc(text: string): this { this.descEl.textContent = text; return this; }
        addDropdown(callback: (dropdown: unknown) => void): this {
          const dropdown = { addOption() { return this; }, addOptions() { return this; }, setValue() { return this; }, setDisabled() { return this; }, onChange() { return this; } };
          callback(dropdown); return this;
        }
        addButton(callback: (button: unknown) => void): this {
          const el = this.settingEl.createEl("button");
          const button = { buttonEl: el, setButtonText(value: string) { el.textContent = value; return this; }, setDisabled(value: boolean) { el.disabled = value; return this; }, onClick() { return this; } };
          callback(button); return this;
        }
      }
      const method = kind === "text" ? "modelReadinessRail" : "embeddingModelSetting";
      const compiled = ts.transpileModule(`class Settings { ${methods("src/settings.ts", [method])} }`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
      const tab = new Function("Setting", "textModelInstallGuidance", "classifyEmbeddingSetup", "localModelNamesMatch", "modelIsCloudBacked", "modelSupportsEmbedding", "process", "Platform", compiled + "\nreturn new Settings();")(
        Setting, textModelInstallGuidance, classifyEmbeddingSetup, localModelNamesMatch, () => false, () => true, { platform: "darwin" }, { isWin: false },
      );
      tab.plugin = { ollamaCli: cli, settings: { aiProvider: "ollama", ollamaHost: host, embeddingModel: "bge-m3" }, aiSetupBusy: () => false, localAiState: { connectionCode: "ready", models: [], catalogCheckedAt: 1 } };
      if (kind === "text") tab.modelReadinessRail(body, "Answer model", { model, code: "selected_model_missing", detail: "Missing model" });
      else tab.embeddingModelSetting(body);
      const codes = body.all().filter((el) => el.tag === "code");
      assert.equal(codes.length, cli.state === "ready" ? 1 : 0);
      if (codes.length) assert.equal(codes[0].textContent, command(kind === "text" ? model : "bge-m3", host, false, appCli));
      assert.ok(body.all().some((el) => el.textContent === "Check setup"));
      if (cli.state !== "ready") assert.match(body.text(), /Checking the Ollama|Move Ollama/u);
    }
  });
}

test("CLI checking or absence does not expose a command that the user cannot execute", () => {
  assert.equal(command(model, host, false, null), null);
});

test("full CLI paths are safely quoted, including spaces and apostrophes", () => {
  const executable = "/Users/Sam's Mac/Applications/Ollama.app/Contents/Resources/ollama";
  assert.equal(command(model, host, false, executable),
    `OLLAMA_HOST='${host}' '/Users/Sam'"'"'s Mac/Applications/Ollama.app/Contents/Resources/ollama' pull ${model}`);
  for (const path of ["relative/ollama", "/tmp/ollama\nother", "/tmp/ollama\0", ""]) {
    assert.equal(command(model, host, false, path), null);
  }
});

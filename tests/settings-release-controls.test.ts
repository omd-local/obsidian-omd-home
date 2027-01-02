import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import * as providerHelpers from "../src/ai-provider.ts";
import * as readinessHelpers from "../src/local-ai-readiness.ts";
import * as captureHelpers from "../src/capture-request.ts";
import * as discoveryHelpers from "../src/omd-discovery.ts";
import * as omniboxHelpers from "../src/omnibox-utils.ts";
import { renderSocialCaptureGuideLinks } from "../src/social-capture-guide.ts";
import { canOpenOllamaDesktopApp } from "../src/ollama-app.ts";
import { formatDisplayTime } from "../src/display-time.ts";

// Execute production settings callbacks against a minimal Obsidian component boundary.
// This deliberately exercises behavior, not source-text shape or desktop automation.
type Harness = Record<string, any>;

class Element {
  isConnected = true;
  open = false;
  id = "";
  textContent = "";
  hidden = false;
  focused = false;
  classes = new Set<string>();
  children: Element[] = [];
  listeners = new Map<string, (event?: Harness) => unknown>();
  attributes = new Map<string, string>();
  style = { display: "" };
  addClass(...names: string[]) {
    // Obsidian delegates to DOMTokenList.add, which validates every token first.
    for (const name of names) {
      if (name === "") throw new DOMException("The token provided must not be empty.", "SyntaxError");
      if (/[\t\n\f\r ]/u.test(name)) throw new DOMException("The token provided contains whitespace.", "InvalidCharacterError");
    }
    for (const name of names) this.classes.add(name);
  }
  removeClass(...names: string[]) { for (const name of names) this.classes.delete(name); }
  toggleClass(name: string, active: boolean) { if (active) this.classes.add(name); else this.classes.delete(name); }
  createEl(_tag: string, options?: { text?: string; attr?: Record<string, string> }) {
    const child = new Element();
    child.textContent = options?.text ?? "";
    for (const [name, value] of Object.entries(options?.attr ?? {})) child.setAttribute(name, value);
    this.children.push(child);
    return child;
  }
  createDiv(options?: { text?: string; attr?: Record<string, string> }) { return this.createEl("div", options); }
  createSpan(options?: { text?: string; attr?: Record<string, string> }) { return this.createEl("span", options); }
  empty() { this.children = []; }
  setText(text: string) { this.textContent = text; }
  focus() { this.focused = true; }
  toggleAttribute(name: string, value: boolean) { if (name === "open") this.open = value; }
  setAttribute(name: string, value: string) { this.attributes.set(name, value); }
  removeAttribute(name: string) { this.attributes.delete(name); }
  addEventListener(name: string, callback: (event?: Harness) => unknown) { this.listeners.set(name, callback); }
  querySelector() { return null; }
}

class Control {
  value: string | boolean = "";
  disabled = false;
  label = "";
  inputEl = new Element();
  buttonEl = new Element();
  selectEl = { options: [] as Array<{ value: string; label: string; disabled: boolean; title: string }> };
  callback: (value: any) => unknown = () => {};
  setValue(value: string | boolean) { this.value = value; return this; }
  getValue() { return this.value; }
  setDisabled(value: boolean) { this.disabled = value; return this; }
  setPlaceholder(_value: string) { return this; }
  setButtonText(value: string) { this.label = value; return this; }
  setCta() { return this; }
  setDestructive() { this.buttonEl.addClass("mod-destructive"); return this; }
  setWarning() { return this; }
  addOption(value: string, label: string) { this.selectEl.options.push({ value, label, disabled: false, title: "" }); return this; }
  addOptions(options: Record<string, string>) { for (const [value, label] of Object.entries(options)) this.addOption(value, label); return this; }
  onChange(callback: (value: any) => unknown) { this.callback = callback; return this; }
  onClick(callback: () => unknown) { this.callback = callback; return this; }
  async change(value: string | boolean) { this.value = value; await this.callback(value); }
  async click() { await this.callback(undefined); }
}

function createHarness(methods: string[] = [], apiVersion = "1.15.1") {
  const rows: Array<{
    name: string;
    description: string;
    settingEl: Element;
    controlEl: Element;
    texts: Control[];
    dropdowns: Control[];
    toggles: Control[];
    buttons: Control[];
  }> = [];
  const notices: string[] = [];
  const apiVersionChecks: string[] = [];
  const requireApiVersion = (minimum: string): boolean => {
    apiVersionChecks.push(minimum);
    const current = apiVersion.split(".").map(Number);
    const requested = minimum.split(".").map(Number);
    for (let index = 0; index < 3; index += 1) {
      if (current[index] !== requested[index]) return current[index]! > requested[index]!;
    }
    return true;
  };
  class Setting {
    name = "";
    description = "";
    settingEl = new Element();
    controlEl = new Element();
    texts: Control[] = [];
    dropdowns: Control[] = [];
    toggles: Control[] = [];
    buttons: Control[] = [];
    constructor(_container: unknown) { rows.push(this); }
    setName(value: string) { this.name = value; return this; }
    setDesc(value: string) { this.description = value; return this; }
    setHeading() { return this; }
    setClass(value: string) { this.settingEl.addClass(value); return this; }
    addText(callback: (control: Control) => unknown) { const c = new Control(); this.texts.push(c); callback(c); return this; }
    addDropdown(callback: (control: Control) => unknown) { const c = new Control(); this.dropdowns.push(c); callback(c); return this; }
    addToggle(callback: (control: Control) => unknown) { const c = new Control(); this.toggles.push(c); callback(c); return this; }
    addButton(callback: (control: Control) => unknown) { const c = new Control(); if (apiVersion === "1.11.4" || apiVersion === "1.12.4") Object.defineProperty(c, "setDestructive", { get() { throw new Error("Legacy Obsidian must not access setDestructive"); } }); this.buttons.push(c); callback(c); return this; }
  }
  const source = ts.createSourceFile("settings.ts", readFileSync("src/settings.ts", "utf8"), ts.ScriptTarget.Latest, true);
  const declaration = source.statements.find((node): node is ts.ClassDeclaration => ts.isClassDeclaration(node) && node.name?.text === "OmdHomeSettingTab")!;
  const names = new Set(["answerModelSetting", "modelSetting", "saveModelValue", "saveAnswerModel", "saveSettingsInOrder", "changeAnswerProvider", "autoCheckHostedProvider", "runAiSetupAction", "modelReadinessRail", "settingsDisclosure", "renderOmdSetup", "renderCookiePathSetting", "ollamaEndpointSetting", ...methods]);
  const members = declaration.members.filter((node) => ts.isPropertyDeclaration(node) || (node.name && names.has(node.name.getText(source))));
  const helpers = source.statements.filter((node) => ts.isFunctionDeclaration(node) || ts.isVariableStatement(node)).map((node) => node.getText(source).replace(/^export /u, ""));
  const code = ts.transpileModule(`${helpers.join("\n")}\nclass Harness { ${members.map((m) => m.getText(source)).join("\n")} }`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  const dependencies = { ...providerHelpers, ...readinessHelpers, ...captureHelpers, ...discoveryHelpers, ...omniboxHelpers, renderSocialCaptureGuideLinks, canOpenOllamaDesktopApp, formatDisplayTime, Setting, TextComponent: Control, requireApiVersion,
    Platform: { isMacOS: true },
    window: {
      setTimeout: (callback: () => void, delay: number) => globalThis.setTimeout(callback, delay),
      clearTimeout: (timer: ReturnType<typeof setTimeout>) => globalThis.clearTimeout(timer),
    },
    Notice: class { constructor(message: string) { notices.push(message); } } };
  const tab = new Function(...Object.keys(dependencies), `${code}\nreturn new Harness();`)(...Object.values(dependencies)) as Harness;
  let saveCalls = 0;
  tab.plugin = {
    settings: {
      aiProvider: "ollama", aiModel: "qwen3:4b-instruct", aiModels: { ...providerHelpers.DEFAULT_AI_MODELS },
      localWritingModel: "qwen3:4b-instruct", omdExecutable: "omd", pythonExecutable: "", pythonBridgePath: "",
      captureOcrLanguage: "eng", captureAsrLanguage: "auto-detect",
      douyinCookiesPath: "", xhsCookiesPath: "",
      eventKitHelperPath: "", selectedCalendarIds: [], defaultExternalCalendarId: "",
    },
    enrichmentCapability: { status: "ready", message: "OMD ready" },
    hostedAiState: null,
    localAiState: { models: [], workflows: { qa: { model: "qwen3:4b-instruct", code: "unchecked", detail: "Check setup" }, enrichment: { model: "qwen3:4b-instruct", code: "unchecked", detail: "Check setup" } } },
    aiSetupBusy: () => false,
    aiSetupRevision: () => 0,
    invalidateLocalAiState: () => {},
    ensureHostedCredentialState: async (provider: string) => {
      tab.plugin.hostedAiState = { provider, credential: { source: "missing" }, activeAction: "" };
    },
    checkHostedAiConnection: async () => false,
    saveSettings: async () => { saveCalls += 1; },
    usesAutomaticOmdDiscovery: () => true,
    externalCalendars: [],
    calendarFeedback: null,
    calendarLoading: false,
    calendarHelperProtocolStatus: "compatible",
    resolvedEventKitHelperPath: () => tab.plugin.settings.eventKitHelperPath || "/vault/.obsidian/plugins/omd-home/omd-eventkit",
    hasEventKitHelper: () => true,
    calendarHelperDiscovery: () => ({ status: "ready" }),
    resetEventKitHelperCompatibility: () => {},
    refreshExternalCalendars: async () => {},
    refreshCalendarEvents: async () => {},
    captureLanguageAvailability: () => ({ status: "supported", message: "Ready", ocrPresets: [{ value: "eng", label: "English" }], customOcr: true, ocrBackendAvailable: true, ocrInstalledPacks: ["eng", "deu"], asrAutoDetect: true, asrExplicit: true }),
  };
  if (!methods.includes("display")) tab.display = () => {};
  if (!methods.includes("refreshSettings")) tab.refreshSettings = () => {};
  tab.rerenderLocalAiSection = () => {};
  const row = (name: string) => { const value = rows.findLast((item) => item.name === name); assert.ok(value, `Missing setting ${name}`); return value; };
  return { tab, rows, row, notices, apiVersionChecks, container: new Element(), saveCalls: () => saveCalls };
}

const declarativeMethods = ["getSettingDefinitions", "prepareDefinitionContainer", "renderLegacySettings", "display", "refreshSettings", "renderSetupGuide", "renderCaptureSection", "renderHomeSettings"];

test("settings registration indexes child names without reading state or touching the DOM", () => {
  const h = createHarness(declarativeMethods);
  h.tab.plugin = new Proxy({}, { get() { throw new Error("Registration must not read plugin state"); } });
  h.tab.containerEl = new Proxy({}, { get() { throw new Error("Registration must not change the DOM"); } });
  const definitions = h.tab.getSettingDefinitions();
  assert.deepEqual(definitions.map((definition: Harness) => definition.name), ["Setup guide", "Capture and processing", "AI answers", "Calendar", "Home"]);
  const expectedSections: Record<string, string[]> = {
    "Capture and processing": ["Image text language", "Speech language", "Custom image text language", "Douyin cookies", "Xiaohongshu / Rednote cookies", "OMD executable override", "Python executable override", "OMD Home bridge override"],
    "AI answers": ["Answer provider", "Developer key", "Answer model", "Keyword + semantic search", "Embedding model", "Semantic rerank", "Local writing model", "Ollama endpoint", "Allow DeepSeek API answers"],
    "Calendar": ["Default calendar", "Helper override", "Refresh calendars"],
    "Home": ["Open OMD Home on launch"],
  };
  for (const [name, aliases] of Object.entries(expectedSections)) {
    const definition = definitions.find((item: Harness) => item.name === name)!;
    for (const alias of aliases) assert.ok(definition.aliases.includes(alias), `${name}: ${alias}`);
  }
  assert.equal(h.saveCalls(), 0);
});

test("modern definitions and the legacy settings fallback render the same native sections", async () => {
  const h = createHarness(declarativeMethods);
  h.tab.containerEl = h.container;
  const rendered: string[] = [];
  h.tab.renderCaptureSection = () => { rendered.push("capture"); };
  h.tab.renderLocalAiSection = () => { rendered.push("ai"); };
  h.tab.renderCalendarSection = () => { rendered.push("calendar"); };
  let guideOpens = 0;
  h.tab.plugin.openSetupGuide = () => { guideOpens += 1; };
  const modernRows = h.tab.getSettingDefinitions().map((definition: Harness) => {
    const setting = { settingEl: new Element() };
    definition.render(setting);
    return setting;
  });
  assert.deepEqual(rendered, ["capture", "ai", "calendar"]);
  assert.ok(h.container.classes.has("omd-settings"));
  assert.ok(modernRows[2].settingEl.classes.has("omd-settings-local-ai"));
  await h.row("Setup guide").buttons[0]!.click();
  assert.equal(guideOpens, 1);
  await h.row("Open OMD Home on launch").toggles[0]!.change(false);
  assert.equal(h.tab.plugin.settings.openOnLaunch, false);
  assert.equal(h.saveCalls(), 1);
  rendered.length = 0;
  h.tab.display();
  assert.deepEqual(rendered, ["capture", "ai", "calendar"]);
});

test("settings refresh gates the native update API on Obsidian1.13 without probing legacy members", () => {
  for (const version of ["1.11.4", "1.12.4", "1.13.0", "1.15.1"]) {
    const h = createHarness(["refreshSettings"], version);
    const modern = version === "1.13.0" || version === "1.15.1";
    let modernUpdates = 0;
    let legacyRenders = 0;
    h.tab.renderLegacySettings = () => { legacyRenders += 1; };
    Object.defineProperty(h.tab, "update", { get() {
      assert.ok(modern, "Legacy Obsidian must not access update");
      return () => { modernUpdates += 1; };
    } });
    h.tab.refreshSettings();
    assert.deepEqual(h.apiVersionChecks, ["1.13.0"]);
    assert.equal(modernUpdates, modern ? 1 : 0, version);
    assert.equal(legacyRenders, modern ? 0 : 1, version);
  }
});

test("stored key removal stays destructive on modern and legacy Obsidian", async () => {
  for (const version of ["1.11.4", "1.12.4", "1.13.0", "1.15.1"]) {
    const modern = version === "1.13.0" || version === "1.15.1";
    const h = createHarness(["hostedCredentialSetting"], version);
    h.tab.plugin.settings.aiProvider = "deepseek";
    h.tab.plugin.hostedAiState = { provider: "deepseek", credential: { source: "keychain", keychainPresent: true, keychainSupported: true } };
    let removals = 0;
    h.tab.plugin.deleteHostedApiKey = async () => { removals += 1; };
    h.tab.hostedCredentialSetting(h.container, "deepseek");
    const remove = h.row("Developer key").buttons.find((button) => button.label === "Remove key")!;
    assert.deepEqual(h.apiVersionChecks, ["1.13.0"]);
    assert.ok(remove.buttonEl.classes.has(modern ? "mod-destructive" : "mod-warning"));
    await remove.click();
    assert.equal(removals, 1);
  }
});

test("custom answer and writing model drafts survive setup rerenders", async () => {
  const h = createHarness();
  h.tab.customModelModes.add("qa");
  h.tab.customModelModes.add("enrichment");
  h.tab.answerModelSetting(h.container, "ollama");
  await h.row("Answer model").texts[0]!.change("中文模型-very-long-custom-model:latest");
  h.tab.answerModelSetting(h.container, "ollama");
  assert.equal(h.row("Answer model").texts[0]!.value, "中文模型-very-long-custom-model:latest");
  h.tab.modelSetting(h.container, "Local writing model", "Description", "localWritingModel", "enrichment");
  await h.row("Local writing model").texts[0]!.change("writer-custom:4b");
  h.tab.modelSetting(h.container, "Local writing model", "Description", "localWritingModel", "enrichment");
  assert.equal(h.row("Local writing model").texts[0]!.value, "writer-custom:4b");
  assert.equal(h.saveCalls(), 0, "draft changes must not persist before Save model");
});

test("typing a custom Ollama port keeps the editor alive and saves only on request", async () => {
  const h = createHarness();
  h.tab.plugin.settings.ollamaHost = "http://localhost:11434";
  const invalidations: Array<[string, boolean | undefined]> = [];
  h.tab.plugin.invalidateLocalAiState = (reason: string, refreshSettings?: boolean) => {
    invalidations.push([reason, refreshSettings]);
  };
  let embeddingRefreshes = 0;
  h.tab.ollamaEndpointSetting(h.container, () => { embeddingRefreshes += 1; });
  const row = h.row("Ollama endpoint");
  const input = row.texts[0]!;

  for (const value of [
    "http://localhost:2",
    "http://localhost:22",
    "http://localhost:224",
    "http://localhost:2243",
    "http://localhost:22434",
  ]) {
    await input.change(value);
    assert.equal(input.inputEl.isConnected, true, value);
    assert.equal(h.tab.plugin.settings.ollamaHost, "http://localhost:11434", value);
  }
  assert.deepEqual(invalidations, []);
  assert.equal(embeddingRefreshes, 0);
  assert.equal(h.saveCalls(), 0);

  await row.buttons.find((button) => button.label === "Save endpoint")!.click();
  assert.equal(h.tab.plugin.settings.ollamaHost, "http://localhost:22434");
  assert.deepEqual(invalidations, [["host", false]]);
  assert.equal(embeddingRefreshes, 1);
  assert.equal(h.saveCalls(), 1);
});

test("hosted model drafts stay separate for each provider and save only on request", async () => {
  const h = createHarness();
  h.tab.customModelModes.add("qa");
  const render = (provider: string) => {
    h.tab.plugin.settings.aiProvider = provider;
    h.tab.plugin.settings.aiModel = "";
    h.tab.plugin.hostedAiState = { provider, models: [], credential: { source: "keychain" } };
    h.tab.answerModelSetting(h.container, provider);
    return h.row("Answer model");
  };
  await render("openai").texts[0]!.change("openai-custom-v1");
  const anthropic = render("anthropic");
  assert.equal(anthropic.texts[0]!.value, "");
  await anthropic.texts[0]!.change("anthropic-custom-v2");
  const openai = render("openai");
  assert.equal(openai.texts[0]!.value, "openai-custom-v1");
  assert.equal(h.saveCalls(), 0);
  await openai.buttons.find((button) => button.label === "Save model")!.click();
  assert.equal(h.tab.plugin.settings.aiModels.openai, "openai-custom-v1");
  assert.equal(h.tab.plugin.settings.aiModels.anthropic, "");
  assert.equal(h.saveCalls(), 1);
});

test("AI setup disables model controls during a pending check and restores drafts after failure", async () => {
  const h = createHarness();
  h.tab.customModelModes.add("qa");
  h.tab.answerModelSetting(h.container, "ollama");
  await h.row("Answer model").texts[0]!.change("unverified-model:latest");
  let busy = false;
  let reject!: (reason: Error) => void;
  const action = new Promise<void>((_resolve, fail) => { reject = fail; });
  h.tab.plugin.aiSetupBusy = () => busy;
  h.tab.rerenderLocalAiSection = () => h.tab.answerModelSetting(h.container, "ollama");
  const pending = h.tab.runAiSetupAction(() => {
    busy = true;
    return action.finally(() => { busy = false; });
  });
  assert.equal(h.row("Answer model").texts[0]!.disabled, true);
  assert.equal(h.row("Answer model").dropdowns[0]!.disabled, true);
  reject(new Error("setup unavailable"));
  await assert.rejects(pending, /setup unavailable/u);
  assert.equal(h.row("Answer model").texts[0]!.disabled, false);
  assert.equal(h.row("Answer model").texts[0]!.value, "unverified-model:latest");
});

test("local model controls retain long Unicode names and disable incompatible models", () => {
  const h = createHarness();
  const name = `多语言模型-${"long-name-".repeat(10)}:latest`;
  h.tab.plugin.settings.aiModel = name;
  h.tab.plugin.settings.localWritingModel = name;
  h.tab.plugin.localAiState.catalogCheckedAt = Date.now();
  h.tab.plugin.localAiState.models = [
    readinessHelpers.buildModelEntry({ name, capabilities: ["completion"] }),
    readinessHelpers.buildModelEntry({ name: "downloaded-unverified", capabilities: [] }),
    readinessHelpers.buildModelEntry({ name: "embedding-only", capabilities: ["embedding"] }),
    readinessHelpers.buildModelEntry({ name: "remote:cloud", capabilities: ["completion"], remoteHost: "https://ollama.com", remoteModel: "remote" }),
  ];
  h.tab.answerModelSetting(h.container, "ollama");
  h.tab.modelSetting(h.container, "Local writing model", "Description", "localWritingModel", "enrichment");
  for (const label of ["Answer model", "Local writing model"]) {
    const dropdown = h.row(label).dropdowns[0]!;
    assert.equal(dropdown.value, name);
    assert.equal(dropdown.selectEl.options.find((option) => option.value === name)?.label, name);
    assert.equal(dropdown.selectEl.options.find((option) => option.value === "embedding-only")?.disabled, true);
    assert.equal(dropdown.selectEl.options.find((option) => option.value === "downloaded-unverified")?.disabled, false);
    assert.equal(dropdown.selectEl.options.some((option) => option.value === "remote:cloud"), false);
  }
});

test("each hosted provider gates model controls on credentials and uses its own catalog", () => {
  const h = createHarness();
  for (const provider of ["openai", "anthropic", "deepseek"]) {
    h.tab.plugin.settings.aiProvider = provider;
    h.tab.plugin.settings.aiModel = `${provider}-model`;
    h.tab.plugin.hostedAiState = { provider, models: [{ name: `${provider}-model` }], credential: { source: "missing" } };
    h.tab.answerModelSetting(h.container, provider);
    assert.equal(h.row("Answer model").dropdowns[0]!.disabled, true);
    assert.equal(h.row("Answer model").dropdowns[0]!.value, "__credential__");
    h.tab.plugin.hostedAiState.credential.source = "env";
    h.tab.answerModelSetting(h.container, provider);
    assert.equal(h.row("Answer model").dropdowns[0]!.disabled, false);
    assert.equal(h.row("Answer model").dropdowns[0]!.value, `${provider}-model`);
  }
});

test("OpenAI model choices keep incompatible selections visible and disable unsupported or unverified ids", () => {
  const h = createHarness();
  h.tab.plugin.settings.aiProvider = "openai";
  h.tab.plugin.settings.aiModel = "gpt-4";
  h.tab.plugin.settings.aiModels.openai = "gpt-4";
  h.tab.plugin.hostedAiState = {
    provider: "openai",
    credential: { source: "env" },
    models: [
      {
        name: "gpt-4",
        supportsCompletion: false,
        capabilities: [],
        answerCompatibility: "unsupported",
        answerCompatibilityReason: "The backend says gpt-4 does not support this answer contract.",
      },
      {
        name: "future-openai-model",
        supportsCompletion: false,
        capabilities: [],
        answerCompatibility: "unverified",
        answerCompatibilityReason: "The backend has not verified future-openai-model.",
      },
      {
        name: "gpt-4.1",
        supportsCompletion: true,
        capabilities: ["completion"],
        answerCompatibility: "supported",
        answerCompatibilityReason: "The backend verified gpt-4.1.",
      },
    ],
  };

  h.tab.answerModelSetting(h.container, "openai");
  const dropdown = h.row("Answer model").dropdowns[0]!;
  const option = (name: string) => dropdown.selectEl.options.find((entry) => entry.value === name)!;
  assert.equal(dropdown.value, "gpt-4", "the saved incompatible selection remains visible");
  assert.equal(option("gpt-4").disabled, true);
  assert.match(option("gpt-4").label, /unsupported/iu);
  assert.match(option("gpt-4").title, /does not support/iu);
  assert.equal(option("future-openai-model").disabled, true);
  assert.match(option("future-openai-model").label, /unverified/iu);
  assert.match(option("future-openai-model").title, /has not verified/iu);
  assert.equal(option("gpt-4.1").disabled, false);
  assert.equal(option("gpt-4.1").label, "gpt-4.1");
  assert.equal(h.tab.plugin.settings.aiModels.openai, "gpt-4", "rendering must not switch the model");
  assert.equal(h.saveCalls(), 0);
});

test("saved unsupported speech mode remains visible and can be cleared", async () => {
  const h = createHarness();
  h.tab.plugin.settings.captureAsrLanguage = "zh";
  const availability = h.tab.plugin.captureLanguageAvailability();
  h.tab.plugin.captureLanguageAvailability = () => ({ ...availability, asrExplicit: false });
  h.tab.renderOmdSetup(h.container);
  const row = h.row("Speech language");
  assert.ok(row.dropdowns[0]!.selectEl.options.some((option) => option.value === row.dropdowns[0]!.value), "selected value must exist in the rendered options");
  assert.match(row.description, /unavailable|not supported/iu);
  const clear = row.buttons.find((button) => button.label === "Clear preference");
  assert.ok(clear, "saved unsupported preference needs a recovery control");
  await clear.click();
  assert.equal(h.tab.plugin.settings.captureAsrLanguage, "inherit-adapter-default");
  assert.equal(h.saveCalls(), 1);
});

test("clearing the custom OCR field clears the saved preference", async () => {
  const h = createHarness();
  h.tab.plugin.settings.captureOcrLanguage = "deu+eng";
  h.tab.renderOmdSetup(h.container);
  const text = h.row("Custom image text language").texts[0]!;
  text.setValue("");
  await text.inputEl.listeners.get("change")!();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(h.tab.plugin.settings.captureOcrLanguage, "");
  assert.equal(h.saveCalls(), 1);
  assert.equal(h.notices.length, 0);
});

test("unavailable saved OCR stays visible instead of claiming no preference", () => {
  const h = createHarness();
  h.tab.plugin.settings.captureOcrLanguage = "chi_sim+eng";
  h.tab.renderOmdSetup(h.container);
  const row = h.row("Image text language");
  assert.equal(row.dropdowns[0]!.value, "chi_sim+eng");
  assert.match(row.description, /unavailable|not supported/iu);
  assert.ok(row.dropdowns[0]!.selectEl.options.some((option) => option.value === "chi_sim+eng" && option.disabled));
  assert.ok(row.buttons.some((button) => button.label === "Clear preference"));
});

test("recognition dropdowns save capture defaults without invalidating local AI", async () => {
  const h = createHarness();
  const invalidations: string[] = [];
  h.tab.plugin.invalidateLocalAiState = (reason: string) => { invalidations.push(reason); };
  h.tab.renderOmdSetup(h.container);

  await h.row("Image text language").dropdowns[0]!.change("eng");
  await h.row("Speech language").dropdowns[0]!.change("zh");

  assert.equal(h.tab.plugin.settings.captureOcrLanguage, "eng");
  assert.equal(h.tab.plugin.settings.captureAsrLanguage, "zh");
  assert.equal(h.saveCalls(), 2);
  assert.deepEqual(invalidations, [], "capture-only language defaults must not cancel or stale a running Q&A request");
});

test("fresh recognition defaults render as English and Auto-detect speech", () => {
  const h = createHarness();
  h.tab.renderOmdSetup(h.container);

  const ocr = h.row("Image text language").dropdowns[0]!;
  const asr = h.row("Speech language").dropdowns[0]!;
  assert.equal(ocr.value, "eng");
  assert.equal(ocr.selectEl.options.find((option) => option.value === "eng")?.label, "English");
  assert.equal(asr.value, "auto-detect");
  assert.equal(asr.selectEl.options.find((option) => option.value === "auto-detect")?.label, "Auto-detect speech");
});

test("fresh defaults keep readable labels while converter detection is pending", () => {
  const h = createHarness();
  h.tab.plugin.captureLanguageAvailability = () => ({
    status: "unchecked",
    message: "Detection is still running.",
    ocrPresets: [],
    customOcr: false,
    ocrBackendAvailable: null,
    ocrInstalledPacks: null,
    asrAutoDetect: false,
    asrExplicit: false,
  });
  h.tab.renderOmdSetup(h.container);

  const ocr = h.row("Image text language");
  const asr = h.row("Speech language");
  assert.equal(ocr.dropdowns[0]!.value, "eng");
  assert.equal(ocr.dropdowns[0]!.selectEl.options.find((option) => option.value === "eng")?.label, "English");
  assert.equal(asr.dropdowns[0]!.value, "auto-detect");
  assert.equal(asr.dropdowns[0]!.selectEl.options.find((option) => option.value === "auto-detect")?.label, "Auto-detect speech");
  assert.match(ocr.description, /still being checked/iu);
  assert.match(asr.description, /still being checked/iu);
  assert.equal(ocr.buttons.some((button) => button.label === "Clear preference"), false);
  assert.equal(asr.buttons.some((button) => button.label === "Clear preference"), false);
});

test("social cookie settings expose English and Chinese setup guides without changing stored access", () => {
  const h = createHarness();
  h.tab.renderOmdSetup(h.container);
  const access = h.container.children.find((child) => child.children.some((node) => node.textContent === "Social capture access"));
  assert.ok(access);
  const links = access.children.flatMap((child) => child.children).filter((child) => child.attributes.has("href"));
  assert.equal(links.length, 2);
  assert.match(links[0]!.textContent, /Cookie setup guide.*English/u);
  assert.match(links[1]!.textContent, /中文/u);
  const destinations = links.map((link) => {
    assert.equal(link.attributes.get("target"), "_blank");
    assert.equal(link.attributes.get("rel"), "noopener noreferrer");
    const destination = new URL(link.attributes.get("href")!);
    assert.equal(destination.origin, "https://github.com");
    assert.match(destination.pathname, /^\/omd-local\/obsidian-omd-home\/blob\/main\/docs\//u);
    return destination;
  });
  assert.ok(destinations[0]!.pathname.endsWith("/docs/social-capture-cookies.md"));
  assert.equal(destinations[1]!.pathname, destinations[0]!.pathname.replace(/\.md$/u, ".zh-CN.md"));
  assert.equal(h.saveCalls(), 0);
  assert.equal(h.tab.plugin.settings.douyinCookiesPath, "");
  assert.equal(h.tab.plugin.settings.xhsCookiesPath, "");
});

test("social cookie settings reject invalid paths inline and persist only absolute paths or clear", async () => {
  const h = createHarness();
  h.tab.renderOmdSetup(h.container);
  const row = h.row("Douyin cookies");
  const input = row.texts[0]!;
  const validation = row.settingEl.children.find((child: Element) => (
    child.id === "omd-settings-douyin-cookies-validation"
  ));
  assert.ok(validation);
  assert.equal(input.inputEl.attributes.get("dir"), "ltr");
  assert.equal(input.inputEl.attributes.get("aria-describedby"), validation.id);
  const clear = row.buttons.find((button) => button.label === "Clear");
  assert.ok(clear);
  assert.equal(clear.buttonEl.hidden, true);

  for (const invalid of [
    "relative/cookies.txt",
    "x".repeat(omniboxHelpers.MAX_LOCAL_ACCESS_PATH_CHARS + 1),
    "/Users/test/cookies\0.txt",
  ]) {
    await input.change(invalid);
    assert.equal(h.tab.plugin.settings.douyinCookiesPath, "", invalid);
    assert.equal(h.saveCalls(), 0, invalid);
    assert.equal(input.inputEl.attributes.get("aria-invalid"), "true", invalid);
    assert.notEqual(validation.textContent, "", invalid);
  }

  await input.change("/Users/test/抖音 access/cookies.txt");
  assert.equal(h.tab.plugin.settings.douyinCookiesPath, "/Users/test/抖音 access/cookies.txt");
  assert.equal(h.saveCalls(), 1);
  assert.equal(input.inputEl.attributes.get("aria-invalid"), undefined);
  assert.equal(validation.textContent, "");
  assert.equal(clear.buttonEl.hidden, false);

  await clear.click();
  assert.equal(h.tab.plugin.settings.douyinCookiesPath, "");
  assert.equal(h.saveCalls(), 2);
  assert.equal(input.value, "");
  assert.equal(clear.buttonEl.hidden, true);
  assert.equal(clear.buttonEl.style.display, "none", "Clear must be visually absent even when the host theme overrides [hidden]");
  assert.equal(input.inputEl.focused, true);
});

test("social cookie Clear appears before a slow save finishes and remains usable after failure", async () => {
  const h = createHarness();
  let release!: () => void;
  const pendingSave = new Promise<void>((resolve) => { release = resolve; });
  h.tab.plugin.saveSettings = async () => { await pendingSave; };
  h.tab.renderOmdSetup(h.container);
  const row = h.row("Xiaohongshu / Rednote cookies");
  const input = row.texts[0]!;
  const clear = row.buttons.find((button) => button.label === "Clear")!;

  const change = input.change("/Users/test/小红书 cookies.txt");
  assert.equal(clear.buttonEl.hidden, false);
  release();
  await change;

  h.tab.plugin.saveSettings = async () => { throw new Error("disk unavailable"); };
  await assert.rejects(input.change("/Users/test/new-xhs-cookies.txt"), /disk unavailable/u);
  assert.equal(clear.buttonEl.hidden, false);
});

test("Calendar helper Use automatic visibility follows the override without a rerender", async () => {
  const h = createHarness(["renderCalendarSection"]);
  h.tab.renderCalendarSection(h.container);
  const row = h.row("Helper override");
  const input = row.texts[0]!;
  const useBundled = row.buttons.find((button) => button.label === "Use automatic")!;

  assert.equal(useBundled.buttonEl.hidden, true, "automatic mode hides the recovery action semantically");
  assert.equal(useBundled.buttonEl.style.display, "none", "automatic mode remains hidden when a host theme overrides [hidden]");

  await input.change("/tmp/custom-omd-eventkit");
  assert.equal(useBundled.buttonEl.hidden, false, "a custom override reveals its recovery action immediately");
  assert.equal(useBundled.buttonEl.style.display, "");

  await useBundled.click();
  assert.equal(h.tab.plugin.settings.eventKitHelperPath, "");
  assert.equal(input.value, "");
  assert.equal(useBundled.buttonEl.hidden, true, "restoring automatic mode hides the recovery action immediately");
  assert.equal(useBundled.buttonEl.style.display, "none", "restored automatic mode is visually hidden under Obsidian themes");
  assert.equal(input.inputEl.focused, true, "focus returns to the helper path after restoring automatic mode");
  assert.equal(h.saveCalls(), 1);
});

test("missing Calendar companion offers installation and a permission-free rescan without changing selections", async () => {
  const h = createHarness(["renderCalendarSection"]);
  let installs = 0;
  let rescans = 0;
  let calendarReads = 0;
  h.tab.plugin.hasEventKitHelper = () => false;
  h.tab.plugin.openCompanionInstallGuide = () => { installs += 1; };
  h.tab.plugin.checkCalendarCompanion = () => { rescans += 1; };
  h.tab.plugin.refreshExternalCalendars = async () => { calendarReads += 1; };
  h.tab.renderCalendarSection(h.container);
  const connection = h.row("Calendar component not installed");
  const install = connection.buttons.find((button) => button.label === "Install OMD Companion")!;
  assert.ok(install);
  assert.equal(install.buttonEl.hidden, false);
  await install.click();
  assert.equal(installs, 1);
  const check = connection.buttons.find((button) => button.label === "Check setup")!;
  assert.ok(check);
  await check.click();
  assert.equal(rescans, 1);
  assert.equal(calendarReads, 0, "detection must not request Calendar permission or read events");
  assert.equal(h.saveCalls(), 0);
  assert.deepEqual(h.tab.plugin.settings.selectedCalendarIds, []);
  assert.equal(h.tab.plugin.settings.defaultExternalCalendarId, "");
});

test("an existing Calendar component skips installation and connects only after the user clicks", async () => {
  const h = createHarness(["renderCalendarSection"]);
  let reads = 0;
  let versions = 0;
  h.tab.plugin.calendarHelperProtocolStatus = "unchecked";
  h.tab.plugin.checkCalendarHelperProtocol = async () => { versions += 1; h.tab.plugin.calendarHelperProtocolStatus = "compatible"; };
  h.tab.plugin.refreshExternalCalendars = async () => { reads += 1; };
  h.tab.renderCalendarSection(h.container);
  const connection = h.row("Calendar component found; not verified");
  const install = connection.buttons.find((button) => button.label === "Install OMD Companion")!;
  assert.ok(install);
  assert.equal(install.buttonEl.hidden, true);
  assert.equal(reads, 0);
  const verify = connection.buttons.find((button) => button.label === "Check helper")!;
  await verify.click();
  assert.equal(versions, 1);
  assert.equal(reads, 0);
  const connect = h.row("Calendar connection").buttons.find((button) => button.label === "Connect Apple Calendar")!;
  assert.ok(connect);
  await connect.click();
  assert.equal(reads, 1);
});

test("WS8.7 Check helper is a distinct protocol-only action, not implicit Calendar connection", async () => {
  const h = createHarness(["renderCalendarSection"]);
  let versions = 0;
  let reads = 0;
  h.tab.plugin.settings.eventKitHelperPath = "/private/tmp/owned-helper";
  h.tab.plugin.calendarHelperProtocolStatus = "unchecked";
  h.tab.plugin.checkCalendarHelperProtocol = async () => { versions += 1; };
  h.tab.plugin.refreshExternalCalendars = async () => { reads += 1; };
  h.tab.renderCalendarSection(h.container);
  const row = h.rows.findLast((item) => item.name === "Calendar helper not checked");
  assert.ok(row);
  await row.buttons.find((button) => button.label === "Check helper")!.click();
  assert.equal(versions, 1);
  assert.equal(reads, 0);
});

test("Calendar status states preserve feedback and recovery controls under DOM class-token rules", async (t) => {
  const cases = [
    { discovery: "ready", protocol: "unchecked", available: true, title: "Calendar component found; not verified", statusClass: "" },
    { discovery: "unknown", protocol: "unchecked", available: false, title: "Calendar setup not verified", statusClass: "" },
    { discovery: "ready", protocol: "compatible", available: true, title: "Calendar connection", statusClass: "is-ready" },
    { discovery: "missing", protocol: "unchecked", available: false, title: "Calendar component not installed", statusClass: "is-unavailable" },
  ];
  for (const state of cases) {
    await t.test(state.title, () => {
      const h = createHarness(["renderCalendarSection"]);
      h.tab.plugin.calendarHelperProtocolStatus = state.protocol;
      h.tab.plugin.calendarHelperDiscovery = () => ({ status: state.discovery });
      h.tab.plugin.hasEventKitHelper = () => state.available;
      h.tab.plugin.calendarFeedback = { tone: "neutral", message: "The last component check remains visible.", at: Date.now() };

      h.tab.renderCalendarSection(h.container);

      const connection = h.row(state.title);
      assert.ok(connection.settingEl.classes.has("omd-settings-calendar-status"));
      assert.equal(connection.settingEl.classes.has("is-ready"), state.statusClass === "is-ready");
      assert.equal(connection.settingEl.classes.has("is-unavailable"), state.statusClass === "is-unavailable");
      const renderedText = (element: Element): string => [element.textContent, ...element.children.map(renderedText)].join("\n");
      assert.match(renderedText(h.container), /The last component check remains visible\./u);
      assert.match(renderedText(h.container), /Advanced Calendar helper/u);
      assert.equal(h.row("Default calendar").dropdowns[0]!.value, "");
      assert.equal(h.row("Helper override").texts[0]!.value, "");
      assert.equal(h.saveCalls(), 0);
    });
  }
});

test("Calendar installation recheck keeps its feedback and override after a verified component becomes unchecked", async () => {
  const h = createHarness(["renderCalendarSection"]);
  let rescans = 0;
  let calendarReads = 0;
  h.tab.plugin.checkCalendarCompanion = (afterInstallation: boolean) => {
    assert.equal(afterInstallation, true);
    rescans += 1;
    h.tab.plugin.calendarHelperProtocolStatus = "unchecked";
    h.tab.plugin.calendarFeedback = { tone: "neutral", message: "Component found; protocol and Calendar access are not verified.", at: Date.now() };
  };
  h.tab.plugin.refreshExternalCalendars = async () => { calendarReads += 1; };
  h.tab.renderCalendarSection(h.container);
  await h.row("Calendar connection").buttons.find((button) => button.label === "Recheck after installation")!.click();

  assert.equal(rescans, 1);
  assert.equal(calendarReads, 0);
  assert.ok(h.row("Calendar component found; not verified").buttons.find((button) => button.label === "Check helper"));
  const renderedText = (element: Element): string => [element.textContent, ...element.children.map(renderedText)].join("\n");
  assert.match(renderedText(h.container), /Component found; protocol and Calendar access are not verified\./u);
  assert.match(renderedText(h.container), /Advanced Calendar helper/u);
  assert.equal(h.row("Default calendar").dropdowns[0]!.value, "");
  assert.equal(h.row("Helper override").texts[0]!.value, "");
});

test("WS8.7 native recovery controls pass explicit recheck intent without installation side effects", async () => {
  const h = createHarness(["answerProviderStatusSetting", "modelReadinessRail", "renderCalendarSection"]);
  const calls: unknown[] = [];
  h.tab.runAiSetupAction = async (action: () => Promise<void>) => await action();
  h.tab.plugin.checkLocalAiConnection = async (context: unknown) => { calls.push(context); };
  h.tab.plugin.checkCalendarCompanion = (afterInstallation: unknown) => { calls.push(afterInstallation); };
  h.tab.plugin.hasEventKitHelper = () => false;
  h.tab.answerProviderStatusSetting(h.container, "ollama");
  await h.row("Answer setup").buttons.find((button) => button.label === "Recheck after installation")!.click();
  h.tab.modelReadinessRail(h.container, "Answer model", { model: "qwen3:4b-instruct", code: "unchecked", detail: "Not verified" });
  await h.row("Verify answer model").buttons.find((button) => button.label === "Recheck after model download")!.click();
  h.tab.renderCalendarSection(h.container);
  await h.row("Calendar component not installed").buttons.find((button) => button.label === "Recheck after installation")!.click();
  assert.deepEqual(calls, ["ollama", "models", true]);
  assert.equal(h.saveCalls(), 0);
  assert.deepEqual(h.tab.plugin.settings.selectedCalendarIds, []);
});

test("Check setup remains permission-free when the external installation finishes after rendering", async () => {
  const h = createHarness(["renderCalendarSection"]);
  let available = false;
  let rescans = 0;
  let reads = 0;
  h.tab.plugin.hasEventKitHelper = () => available;
  h.tab.plugin.calendarHelperProtocolStatus = "unchecked";
  h.tab.plugin.checkCalendarCompanion = () => { rescans += 1; };
  h.tab.plugin.refreshExternalCalendars = async () => { reads += 1; };
  h.tab.plugin.checkCalendarHelperProtocol = async () => { h.tab.plugin.calendarHelperProtocolStatus = "compatible"; };
  h.tab.renderCalendarSection(h.container);
  const check = h.row("Calendar component not installed").buttons.find((button) => button.label === "Check setup")!;
  available = true;
  await check.click();
  assert.equal(rescans, 1);
  assert.equal(reads, 0, "the old Check setup action must never become an implicit Calendar connection");
  const found = h.row("Calendar component found; not verified");
  await found.buttons.find((button) => button.label === "Check helper")!.click();
  const connect = h.row("Calendar connection").buttons.find((button) => button.label === "Connect Apple Calendar");
  assert.ok(connect);
  await connect.click();
  assert.equal(reads, 1);
});

test("switching from a custom helper to missing automatic setup updates the button action as well as its label", async () => {
  const h = createHarness(["renderCalendarSection"]);
  let available = true;
  let rescans = 0;
  let reads = 0;
  h.tab.plugin.settings.eventKitHelperPath = "/tmp/custom-helper";
  h.tab.plugin.hasEventKitHelper = () => available;
  h.tab.plugin.checkCalendarCompanion = () => { rescans += 1; };
  h.tab.plugin.refreshExternalCalendars = async () => { reads += 1; };
  h.tab.renderCalendarSection(h.container);
  const connection = h.row("Calendar connection");
  const action = connection.buttons[0]!;
  available = false;
  await h.row("Helper override").buttons.find((button) => button.label === "Use automatic")!.click();
  assert.equal(action.label, "Check setup");
  available = true;
  await action.click();
  assert.equal(rescans, 1);
  assert.equal(reads, 0);
});

test("social cookie settings accept one dropped local file and reject ambiguous drops", async () => {
  const h = createHarness();
  h.tab.renderOmdSetup(h.container);
  const row = h.row("Douyin cookies");
  let prevented = false;
  await row.settingEl.listeners.get("drop")!({
    preventDefault() { prevented = true; },
    dataTransfer: {
      files: [{ path: "/Users/test/抖音 access/douyin cookies.txt" }],
      getData() { return ""; },
    },
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(prevented, true);
  assert.equal(h.tab.plugin.settings.douyinCookiesPath, "/Users/test/抖音 access/douyin cookies.txt");
  assert.equal(row.texts[0]!.value, "/Users/test/抖音 access/douyin cookies.txt");
  assert.equal(h.saveCalls(), 1);
  assert.equal(row.buttons.find((button) => button.label === "Clear")?.buttonEl.hidden, false);

  await row.settingEl.listeners.get("drop")!({
    preventDefault() {},
    dataTransfer: {
      files: [{ path: "/tmp/one.txt" }, { path: "/tmp/two.txt" }],
      getData() { return ""; },
    },
  });
  const validation = row.settingEl.children.find((child: Element) => (
    child.id === "omd-settings-douyin-cookies-validation"
  ));
  assert.match(validation?.textContent ?? "", /one local cookies\.txt file/u);
  assert.equal(h.saveCalls(), 1);
});

test("failed settings persistence reports a retryable error and does not poison later saves", async () => {
  const h = createHarness();
  let attempts = 0;
  h.tab.plugin.saveSettings = async () => { if (++attempts === 1) throw new Error("disk unavailable"); };
  await assert.rejects(h.tab.saveModelValue("localWritingModel", "writer:new"), /disk unavailable/u);
  assert.ok(h.notices.some((notice) => /could not save|saving.+failed/iu.test(notice)));
  await h.tab.saveModelValue("localWritingModel", "writer:newer");
  assert.equal(attempts, 2);
  assert.equal(h.tab.plugin.settings.localWritingModel, "writer:newer");
});

test("writing model and provider changes share one ordered persistence queue", async () => {
  const h = createHarness();
  let release!: () => void;
  const firstSave = new Promise<void>((resolve) => { release = resolve; });
  let saves = 0;
  let active = 0;
  let maximum = 0;
  h.tab.plugin.saveSettings = async () => { active += 1; maximum = Math.max(maximum, active); if (++saves === 1) await firstSave; active -= 1; };
  const writing = h.tab.saveModelValue("localWritingModel", "writer:new");
  const provider = h.tab.changeAnswerProvider("openai");
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(maximum, 1);
  release();
  await Promise.all([writing, provider]);
  assert.equal(saves, 2);
});

test("switching to a hosted provider automatically loads models when a saved credential exists", async () => {
  const h = createHarness();
  const checkedProviders: string[] = [];
  const busyRenders: boolean[] = [];
  h.tab.plugin.ensureHostedCredentialState = async (provider: string) => {
    h.tab.plugin.hostedAiState = {
      provider,
      credential: { source: "keychain" },
      activeAction: "",
    };
  };
  h.tab.plugin.checkHostedAiConnection = async () => {
    checkedProviders.push(h.tab.plugin.settings.aiProvider);
    h.tab.plugin.hostedAiState.activeAction = "check-connection";
    await Promise.resolve();
    h.tab.plugin.hostedAiState.activeAction = "";
    return true;
  };
  h.tab.plugin.aiSetupBusy = () => h.tab.plugin.hostedAiState?.activeAction === "check-connection";
  h.tab.rerenderLocalAiSection = () => busyRenders.push(h.tab.plugin.aiSetupBusy());

  assert.equal(await h.tab.changeAnswerProvider("anthropic"), true);
  assert.deepEqual(checkedProviders, ["anthropic"]);
  assert.ok(busyRenders.includes(true), "automatic setup must render its checking state");
  assert.equal(busyRenders.at(-1), false);
});

test("switching to a hosted provider does not request its catalog without a saved credential", async () => {
  const h = createHarness();
  let checks = 0;
  h.tab.plugin.ensureHostedCredentialState = async (provider: string) => {
    h.tab.plugin.hostedAiState = {
      provider,
      credential: { source: "missing" },
      activeAction: "",
    };
  };
  h.tab.plugin.checkHostedAiConnection = async () => { checks += 1; return true; };

  assert.equal(await h.tab.changeAnswerProvider("deepseek"), true);
  assert.equal(checks, 0);
});

test("a delayed hosted credential lookup cannot start setup after the provider changes again", async () => {
  const h = createHarness();
  let releaseOpenAi!: () => void;
  const openAiCredential = new Promise<void>((resolve) => { releaseOpenAi = resolve; });
  const checkedProviders: string[] = [];
  h.tab.plugin.ensureHostedCredentialState = async (provider: string) => {
    if (provider === "openai") await openAiCredential;
    h.tab.plugin.hostedAiState = {
      provider,
      credential: { source: "env" },
      activeAction: "",
    };
  };
  h.tab.plugin.checkHostedAiConnection = async () => {
    checkedProviders.push(h.tab.plugin.settings.aiProvider);
    return true;
  };

  const openAi = h.tab.changeAnswerProvider("openai");
  await Promise.resolve();
  await Promise.resolve();
  const anthropic = h.tab.changeAnswerProvider("anthropic");
  releaseOpenAi();
  await Promise.all([openAi, anthropic]);

  assert.deepEqual(checkedProviders, ["anthropic"]);
  assert.equal(h.tab.plugin.settings.aiProvider, "anthropic");
});

test("automatic provider setup does not repeat a manual check completed during the settings save", async () => {
  const h = createHarness();
  let releaseSave!: () => void;
  const pendingSave = new Promise<void>((resolve) => { releaseSave = resolve; });
  let checks = 0;
  let aiSetupRevision = 0;
  h.tab.plugin.settings.aiModels.anthropic = "claude-sonnet-5";
  h.tab.plugin.saveSettings = async () => await pendingSave;
  h.tab.plugin.ensureHostedCredentialState = async () => {};
  h.tab.plugin.checkHostedAiConnection = async () => {
    aiSetupRevision += 1;
    checks += 1;
    return true;
  };
  h.tab.plugin.aiSetupRevision = () => aiSetupRevision;

  const switching = h.tab.changeAnswerProvider("anthropic");
  await Promise.resolve();
  await Promise.resolve();
  h.tab.plugin.hostedAiState = {
    provider: "anthropic",
    credential: { source: "keychain" },
    activeAction: "",
    checkedAt: Date.now(),
    checkedModel: "claude-sonnet-5",
    checkedAnswerCompatibility: "supported",
    checkedAnswerContract: "strict_json_schema",
    code: "ready",
    models: [{ name: "claude-sonnet-5", supportsCompletion: true }],
  };
  await h.tab.plugin.checkHostedAiConnection();
  releaseSave();
  await switching;

  assert.equal(checks, 1);
});

test("automatic provider setup does not repeat a failed manual check completed during the settings save", async () => {
  const h = createHarness();
  let releaseSave!: () => void;
  const pendingSave = new Promise<void>((resolve) => { releaseSave = resolve; });
  let aiSetupRevision = 0;
  let checks = 0;
  h.tab.plugin.settings.aiModels.openai = "gpt-4.1";
  h.tab.plugin.saveSettings = async () => await pendingSave;
  h.tab.plugin.ensureHostedCredentialState = async () => {};
  h.tab.plugin.aiSetupRevision = () => aiSetupRevision;
  h.tab.plugin.checkHostedAiConnection = async () => {
    aiSetupRevision += 1;
    checks += 1;
    return false;
  };

  const switching = h.tab.changeAnswerProvider("openai");
  await Promise.resolve();
  await Promise.resolve();
  h.tab.plugin.hostedAiState = {
    provider: "openai",
    credential: { source: "keychain" },
    activeAction: "",
    checkedAt: Date.now(),
    checkedModel: undefined,
    code: "transport_error",
    models: [],
  };
  await h.tab.plugin.checkHostedAiConnection();
  releaseSave();
  await switching;

  assert.equal(checks, 1);
});

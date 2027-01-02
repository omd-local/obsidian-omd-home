import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import ts from "typescript";
import { isLocalImageSource, parseCaptureSourceInput, registeredCommandRefs, socialCaptureProvider } from "../src/omnibox-utils.ts";

type Harness = Record<string, any>;

function loadMethods(file: string, names: string[], dependencies: Record<string, unknown> = {}): Harness {
  const source = ts.createSourceFile(file, readFileSync(resolve(file), "utf8"), ts.ScriptTarget.Latest, true);
  const members = source.statements.flatMap((node) => ts.isClassDeclaration(node) ? [...node.members] : []);
  const methods = names.map((name) => {
    const member = members.find((node) => node.name?.getText(source) === name);
    assert.ok(member, `Missing production member ${name}`);
    return member.getText(source);
  });
  const compiled = ts.transpileModule(
    `class Harness { ${methods.join("\n")} }`,
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } },
  ).outputText;
  return new Function(...Object.keys(dependencies), `${compiled}\nreturn new Harness();`)(
    ...Object.values(dependencies),
  ) as Harness;
}

function deferred<T>() {
  let resolveValue!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => { resolveValue = resolvePromise; });
  return { promise, resolve: resolveValue };
}

class FakeElement {
  hidden = false;
  parent: FakeElement | null = null;
  children: FakeElement[] = [];
  text = "";
  disabled = false;
  listeners = new Map<string, EventListener>();

  // The reachable preview now appends a real content-search button. Model its
  // existing DOM boundary rather than bypassing that production action.
  createEl(_tag: string, options: { text?: string } = {}): FakeElement {
    return this.createDiv(options);
  }

  addEventListener(name: string, listener: EventListener): void {
    this.listeners.set(name, listener);
  }

  contains(other: FakeElement): boolean {
    return this === other || this.children.some((child) => child.contains(other));
  }

  empty(): void {
    for (const child of this.children) child.parent = null;
    this.children = [];
    this.text = "";
  }

  createDiv(options: { text?: string } = {}): FakeElement {
    const child = new FakeElement();
    child.parent = this;
    child.text = options.text ?? "";
    this.children.push(child);
    return child;
  }

  remove(): void {
    if (!this.parent) return;
    this.parent.children = this.parent.children.filter((child) => child !== this);
    this.parent = null;
  }

  visibleText(): string[] {
    return [this.text, ...this.children.flatMap((child) => child.visibleText())].filter(Boolean);
  }
}

function omniboxHarness(looksCapturable: (query: string) => boolean = () => false): Harness {
  const box = loadMethods("src/omnibox.ts", [
    "execute",
    "beginSubmission",
    "beginResult",
    "finishResult",
    "cancelPendingResult",
    "clearResultShell",
    "dispose",
  ], {
    looksCapturable,
    isLocalImageSource,
    parseCaptureSourceInput,
    registeredCommandRefs,
    socialCaptureProvider,
    captureRequestFromSettings: (source: string) => ({ source }),
    normalizeCaptureSource: (source: string) => source,
    Notice: class {},
  });
  Object.assign(box, {
    previewTimer: null,
    vaultEvents: [],
    resultGeneration: 0,
    resultController: null,
    resultOutput: null,
    disposed: false,
    input: { value: "" },
    results: new FakeElement(),
    resultPanel: new FakeElement(),
    setResultsVisible(visible: boolean) { this.resultPanel.hidden = !visible; },
  });
  return box;
}

function livePreviewHarness() {
  const timers = new Map<number, () => void>();
  let nextTimer = 0;
  let files = [{ path: "Inbox/needle.md", basename: "needle" }];
  const opened: string[] = [];
  const box = loadMethods("src/omnibox.ts", ["preview", "scheduleVaultPreview", "dispose"], {
    window: {
      setTimeout(callback: () => void) { timers.set(++nextTimer, callback); return nextTimer; },
      clearTimeout(timer: number) { timers.delete(timer); },
    },
    looksCapturable: () => false,
    registeredCommandRefs,
    Notice: class {},
  });
  Object.assign(box, {
    disposed: false,
    previewTimer: null,
    notePreviewQuery: null,
    vaultEvents: [],
    input: { value: "needle" },
    rows: [] as Array<{ detail: string; action: () => void }>,
    resultPanel: new FakeElement(),
    results: new FakeElement(),
    app: {
      vault: { getFileByPath: (path: string) => files.find((file) => file.path === path) ?? null, offref() {} },
      workspace: { openLinkText(path: string) { opened.push(path); } },
    },
    searchVault: () => files,
    showRows(rows: Array<{ detail: string; action: () => void }>) {
      this.rows = rows;
      for (const row of rows) this.results.createDiv({ text: row.detail });
    },
    cancelPendingResult() {},
  });
  return { box, timers, opened, setFiles(next: typeof files) { files = next; } };
}

test("vault preview refresh preserves the query and coalesces changes without asking AI", async () => {
  const host = livePreviewHarness();
  await host.box.preview();
  host.setFiles([{ path: "Archive/needle.md", basename: "needle" }]);
  host.box.scheduleVaultPreview();
  host.box.scheduleVaultPreview();
  assert.deepEqual(host.box.results.visibleText(), [], "stale paths disappear before the refresh timer");
  assert.equal(host.timers.size, 1);
  for (const [timer, callback] of host.timers) { host.timers.delete(timer); callback(); }
  assert.equal(host.box.input.value, "needle");
  assert.deepEqual(host.box.results.visibleText(), [
    "Archive/needle.md",
    "Search note contents",
    "Search Markdown bodies locally. No AI is used.",
  ]);
  host.box.scheduleVaultPreview();
  host.box.dispose();
  assert.equal(host.timers.size, 0);
  assert.equal(host.box.notePreviewQuery, null);
});

test("a stale preview row cannot open a replacement note or a different query", async () => {
  const host = livePreviewHarness();
  await host.box.preview();
  const stale = host.box.rows[0];
  host.setFiles([{ path: "Inbox/needle.md", basename: "replacement" }]);
  stale.action();
  assert.deepEqual(host.opened, []);
  await host.box.preview();
  const current = host.box.rows[0];
  current.action();
  assert.deepEqual(host.opened, ["Inbox/needle.md"]);
  host.box.input.value = "changed";
  current.action();
  assert.deepEqual(host.opened, ["Inbox/needle.md"]);
});

test("a second @ submission wins even when the first answer completes last", async () => {
  const first = deferred<void>();
  const second = deferred<void>();
  const signals = new Map<string, AbortSignal>();
  const box = omniboxHarness();
  box.plugin = {
    settings: {},
    async askOmd(query: string, output: FakeElement, signal: AbortSignal) {
      signals.set(query, signal);
      await (query === "Q1" ? first.promise : second.promise);
      // Deliberately ignore cancellation here. The Omnibox-owned output surface
      // must still prevent a misbehaving late producer from replacing Q2.
      output.createDiv({ text: `answer:${query}` });
    },
  };

  box.input.value = "@Q1";
  const firstRun = box.execute();
  box.input.value = "@Q2";
  const secondRun = box.execute();

  assert.equal(signals.get("Q1")?.aborted, true);
  assert.equal(signals.get("Q2")?.aborted, false);
  second.resolve();
  await secondRun;
  first.resolve();
  await firstRun;

  assert.deepEqual(box.results.visibleText(), ["answer:Q2"]);
});

test("a late plain-text answer cannot overwrite a newer @ answer", async () => {
  const firstAnswer = deferred<void>();
  const answer = deferred<void>();
  let firstSignal: AbortSignal | undefined;
  const box = omniboxHarness();
  box.plugin = {
    settings: {},
    async askOmd(query: string, output: FakeElement, signal: AbortSignal) {
      if (query === "no local match") {
        firstSignal = signal;
        await firstAnswer.promise;
        output.empty();
        output.createDiv({ text: "late answer" });
      } else {
        await answer.promise;
        output.createDiv({ text: "new answer" });
      }
    },
  };

  box.input.value = "no local match";
  const firstRun = box.execute();
  box.input.value = "@new question";
  const answerRun = box.execute();

  assert.equal(firstSignal?.aborted, true);
  answer.resolve();
  await answerRun;
  firstAnswer.resolve();
  await firstRun;

  assert.equal(box.resultPanel.hidden, false);
  assert.deepEqual(box.results.visibleText(), ["new answer"]);
});

test("a late plain-text answer cannot restore the result shell after a later command", async () => {
  const answer = deferred<void>();
  let commandRuns = 0;
  const box = omniboxHarness();
  box.commands = {
    commands: { run: { id: "app:command", name: "Run command" } },
    executeCommandById: () => { commandRuns += 1; return true; },
  };
  box.plugin = {
    settings: {},
    async askOmd(_query: string, output: FakeElement) {
      await answer.promise;
      output.createDiv({ text: "late answer" });
    },
  };

  box.input.value = "no local match";
  const answerRun = box.execute();
  box.input.value = ">run";
  await box.execute();
  answer.resolve();
  await answerRun;

  assert.equal(commandRuns, 1);
  assert.equal(box.resultPanel.hidden, true);
  assert.deepEqual(box.results.visibleText(), []);
});

test("submitting +, captures, and commands clears a pending @ result shell", async () => {
  for (const next of [
    {
      query: "+Quick note",
      setup(box: Harness) { box.createQuickNote = async () => {}; },
    },
    {
      query: "https://example.com/article",
      setup(box: Harness) {
        box.plugin.captureWithOmd = async () => {};
      },
    },
    {
      query: "/fixtures/简体中文.png",
      setup(box: Harness) {
        box.plugin.openCaptureModal = () => {};
      },
    },
    {
      query: ">run",
      setup(box: Harness) {
        box.commands = {
          commands: { run: { id: "app:command", name: "Run command" } },
          executeCommandById: () => true,
        };
      },
    },
  ]) {
    const pending = deferred<void>();
    let signal: AbortSignal | undefined;
    const box = omniboxHarness((query) => query.startsWith("https://") || query.startsWith("/"));
    box.plugin = {
      settings: {},
      async askOmd(_query: string, output: FakeElement, requestSignal: AbortSignal) {
        signal = requestSignal;
        output.createDiv({ text: "Loading answer" });
        await pending.promise;
        output.createDiv({ text: "late answer" });
      },
    };
    next.setup(box);

    box.input.value = "@question";
    const answerRun = box.execute();
    assert.equal(box.resultPanel.hidden, false, next.query);
    assert.deepEqual(box.results.visibleText(), ["Loading answer"], next.query);

    box.input.value = next.query;
    await box.execute();

    assert.equal(signal?.aborted, true, next.query);
    assert.equal(box.resultPanel.hidden, true, next.query);
    assert.deepEqual(box.results.visibleText(), [], next.query);

    pending.resolve();
    await answerRun;
    assert.equal(box.resultPanel.hidden, true, next.query);
    assert.deepEqual(box.results.visibleText(), [], next.query);
  }
});

test("disposing an Omnibox aborts its pending plain-text answer request", async () => {
  const pending = deferred<void>();
  let signal: AbortSignal | undefined;
  const box = omniboxHarness();
  box.plugin = {
    settings: {},
    async askOmd(_query: string, output: FakeElement, requestSignal: AbortSignal) {
      signal = requestSignal;
      await pending.promise;
      output.createDiv({ text: "late answer" });
    },
  };
  box.input.value = "no local match";
  const run = box.execute();
  box.dispose();
  assert.equal(signal?.aborted, true);
  pending.resolve();
  await run;
  assert.deepEqual(box.results.visibleText(), []);
});

test("plain text asks the vault while a URL starts capture", async () => {
  const asked: string[] = [];
  const captured: string[] = [];
  const box = omniboxHarness((query) => query.startsWith("https://"));
  box.searchVault = () => { assert.fail("Enter must not open a local search result"); };
  box.plugin = {
    settings: {},
    async askOmd(query: string) { asked.push(query); },
    async searchWithOmd() { assert.fail("Plain text must use Ask vault"); },
    async captureWithOmd(request: { source: string }) { captured.push(request.source); },
  };

  box.input.value = "What did I save about orchids?";
  await box.execute();
  box.input.value = "https://example.com/article";
  await box.execute();

  assert.deepEqual(asked, ["What did I save about orchids?"]);
  assert.deepEqual(captured, ["https://example.com/article"]);
});

test("aborting a cloud @ request closes obsolete consent without sending evidence", async () => {
  const decision = deferred<boolean>();
  const opened = deferred<void>();
  const notices: string[] = [];
  let closed = 0;
  let executions = 0;
  const plugin = loadMethods("src/main.ts", ["askOmd", "assertCloudConsentStillCurrent"], {
    cloudAnswerPermissionEnabled: () => true,
    selectedAiModel: () => "gpt-test",
    aiProviderLabel: () => "OpenAI API",
    isAbortError: (error: unknown) => error instanceof Error && error.name === "AbortError",
    Notice: class { constructor(value: string) { notices.push(value); } },
    CloudAnswerConsentModal: class {
      openAndWait() { opened.resolve(); return decision.promise; }
      close() { closed += 1; decision.resolve(false); }
    },
  });
  Object.assign(plugin, {
    unloaded: false,
    settings: { aiProvider: "openai", aiModels: { openai: "gpt-test" } },
    app: { vault: { getMarkdownFiles: () => [] } },
    cloudAnswerConsentGeneration: 0,
    cloudAnswerConsentModals: new Set(),
    assertCloudPreviewStillCurrent() {},
    qaRetrievalOptions: () => ({}),
    requireReadyOmdExecutable: async () => "/Applications/OMD/bin/omd",
    previewCloudAnswer: async () => ({
      provider: "openai",
      model: "gpt-test",
      endpoint: "http://localhost:11434",
      retrieval: {},
      preview: {
        evidence: [{ path: "Note.md", title: "Note", evidence: "Approved excerpt", score: 1 }],
        preview: {
          model: "gpt-test",
          destination_domain: "api.openai.com",
          estimated_input_tokens: 10,
          character_count: 40,
          data_handling_summary: "Selected excerpts only",
          policy_url: null,
        },
      },
    }),
    executeCloudAnswer: async () => { executions += 1; return { text: "obsolete", evidence: [] }; },
    clearIssue() {},
    recordIssue() {},
    setLocalAiFeedback() {},
    reportLocalAiWorkflowIssue() {},
    renderAiAnswer() {},
  });
  const output = new FakeElement();
  const controller = new AbortController();
  const answer = plugin.askOmd("Q1", output, controller.signal);
  await opened.promise;
  controller.abort();
  await answer;

  assert.equal(closed, 1);
  assert.equal(executions, 0);
  assert.equal(plugin.cloudAnswerConsentModals.size, 0);
  assert.deepEqual(notices, []);
  assert.deepEqual(output.visibleText(), []);
});

test("changing a cloud route away and back invalidates an already-open approval", async () => {
  const decision = deferred<boolean>();
  const opened = deferred<void>();
  let closed = 0;
  let executions = 0;
  const plugin = loadMethods("src/main.ts", [
    "askOmd",
    "assertCloudConsentStillCurrent",
    "invalidateCloudAnswerConsent",
  ], {
    cloudAnswerPermissionEnabled: () => true,
    selectedAiModel: () => "gpt-test",
    aiProviderLabel: () => "OpenAI API",
    isAbortError: () => false,
    LocalAiError: class LocalAiError extends Error {
      constructor(_code: string, detail: string) { super(detail); }
    },
    Notice: class {},
    CloudAnswerConsentModal: class {
      openAndWait() { opened.resolve(); return decision.promise; }
      close() { closed += 1; }
    },
  });
  Object.assign(plugin, {
    unloaded: false,
    settings: { aiProvider: "openai", aiModels: { openai: "gpt-test" } },
    app: { vault: { getMarkdownFiles: () => [] } },
    cloudAnswerConsentGeneration: 0,
    cloudAnswerConsentModals: new Set(),
    qaRetrievalOptions: () => ({}),
    requireReadyOmdExecutable: async () => "/Applications/OMD/bin/omd",
    previewCloudAnswer: async () => ({
      provider: "openai",
      model: "gpt-test",
      endpoint: "http://localhost:11434",
      retrieval: {},
      preview: {
        evidence: [{ path: "Note.md", title: "Note", evidence: "Approved excerpt", score: 1 }],
        preview: {
          model: "gpt-test",
          destination_domain: "api.openai.com",
          estimated_input_tokens: 10,
          character_count: 40,
          data_handling_summary: "Selected excerpts only",
          policy_url: null,
        },
      },
    }),
    assertCloudPreviewStillCurrent() {},
    executeCloudAnswer: async () => { executions += 1; return { text: "stale", evidence: [] }; },
    clearIssue() {},
    recordIssue() {},
    setLocalAiFeedback() {},
    reportLocalAiWorkflowIssue() {},
    renderAiAnswer() {},
  });
  const output = new FakeElement();
  const answer = plugin.askOmd("Q1", output);
  await opened.promise;
  plugin.invalidateCloudAnswerConsent();
  plugin.invalidateCloudAnswerConsent();
  decision.resolve(true);
  await answer;

  assert.equal(closed, 1);
  assert.equal(executions, 0);
  assert.equal(plugin.cloudAnswerConsentModals.size, 0);
});

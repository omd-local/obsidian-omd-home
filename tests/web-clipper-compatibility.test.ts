import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { buildHomeNoteSnapshot } from "../src/home-note-list.ts";
import { isOmdInboxNote, setOmdHomeStatusInMarkdown } from "../src/inbox.ts";
import { emptyReviewState, type EnrichmentReviewState } from "../src/enrichment/workflow.ts";

const clipPath = "Sources/Web/Clippings/阅读 — Original article.md";
const capturedAt = "2026-12-13T09:30:00+13:00";
const properties = {
  source_url: "https://example.test/article?topic=reading&lang=zh-CN",
  captured_at: capturedAt,
  capture_method: "web_clipper",
  omd_home_status: "inbox",
};

test("the companion is an importable manual create-note template with shared OMD properties", () => {
  const value: unknown = JSON.parse(readFileSync(new URL("../docs/web-clipper/omd-home.json", import.meta.url), "utf8"));
  assert.ok(isRecord(value));
  assert.equal(value.schemaVersion, "0.1.0");
  for (const key of ["name", "noteNameFormat", "path", "noteContentFormat"]) {
    assert.equal(typeof value[key], "string", `The upstream import contract requires ${key}`);
    assert.ok(value[key], `${key} must not be empty`);
  }
  assert.equal(value.behavior, "create");
  assert.deepEqual(value.triggers, [], "Users choose this template without overriding existing site rules");
  assert.equal("vault" in value, false, "The template must not select a contributor's vault");
  assert.match(String(value.noteNameFormat), /\{\{title\}\}/u);
  assert.equal(value.path, "Sources/Web/Clippings");
  assert.ok(Array.isArray(value.properties));
  const propertyTypes = new Set(["text", "multitext", "number", "checkbox", "date", "datetime"]);
  const byName = new Map<string, Record<string, unknown>>();
  for (const property of value.properties as unknown[]) {
    assert.ok(isRecord(property));
    assert.equal(typeof property.name, "string");
    assert.equal(typeof property.value, "string");
    assert.ok(propertyTypes.has(String(property.type)));
    assert.ok(!byName.has(String(property.name)), "Duplicate Properties must not compete for Inbox state");
    byName.set(String(property.name), property);
  }
  for (const [name, expectedValue, type] of [
    ["source_url", "{{url}}", "text"],
    ["captured_at", "{{date}}", "datetime"],
    ["capture_method", "web_clipper", "text"],
    ["omd_home_status", "inbox", "text"],
  ]) {
    assert.equal(byName.get(name)?.value, expectedValue, `${name} must match the shared intake contract`);
    assert.equal(byName.get(name)?.type, type);
  }
  assert.doesNotMatch(String(value.noteContentFormat), /^---(?:\r?\n|$)/u,
    "Use the official Properties serializer instead of hand-writing YAML around page values");
  assert.match(String(value.noteContentFormat), /\{\{content\}\}/u);
  assert.match(String(value.noteContentFormat), /## Highlights/u);
  assert.match(String(value.noteContentFormat), /\{\{highlights\|/u);
  assert.doesNotMatch(JSON.stringify(value), /\{\{\s*["']/u,
    "Saving this template must not require an Interpreter prompt");
  assert.equal("context" in value, false);
});

test("an explicitly opted-in clip enters Inbox outside the legacy folder without source-only adoption", () => {
  assert.equal(isOmdInboxNote(clipPath, properties), true);
  assert.equal(isOmdInboxNote(clipPath, { source_url: properties.source_url }), false);
  assert.equal(isOmdInboxNote(clipPath, { ...properties, omd_home_status: "reviewed" }), false);
});

test("a clipped note uses its offset capture instant in the existing Home snapshot", () => {
  const file = {
    path: clipPath,
    basename: '阅读: "Original article"',
    parent: { path: "Sources/Web/Clippings" },
    stat: { ctime: 1_700_000_000_000, mtime: 1_700_000_000_500 },
  };
  const rows = buildHomeNoteSnapshot([file], () => ({ frontmatter: properties }), Date.parse(capturedAt) + 1_000);
  assert.equal(rows[0]?.inbox, true);
  assert.equal(rows[0]?.capturedAt, Date.parse("2026-12-12T20:30:00Z"));
  assert.equal(rows[0]?.title, file.basename);
});

test("finishing clip review changes only status and preserves original text, highlights and Properties", () => {
  for (const lineEnding of ["\n", "\r\n"]) {
    for (const bom of ["", "\uFEFF"]) {
      const markdown = bom + [
        "---",
        `source_url: ${JSON.stringify(properties.source_url)}`,
        `captured_at: ${JSON.stringify(capturedAt)}`,
        "capture_method: web_clipper",
        "omd_home_status: inbox",
        `author: ${JSON.stringify('A "quoted" author: 作者')}`,
        "tags:",
        "  - reading/研究",
        "---",
        "",
        '# 阅读 — "Original article": unchanged',
        "",
        "Original paragraph with ==inline highlight== and [source](https://example.test/article).",
        "",
        "> 原文引语：保留格式、空白和 Unicode。",
        "",
        "```text",
        "omd_home_status: inbox",
        "## Highlights",
        "```",
        "",
        "## Highlights",
        "",
        "A **selected passage** with a [fragment link](https://example.test/article#:~:text=passage).",
        "",
      ].join(lineEnding);
      const reviewed = setOmdHomeStatusInMarkdown(markdown, "reviewed");
      assert.equal(reviewed, markdown.replace("omd_home_status: inbox", "omd_home_status: reviewed"));
      assert.equal(setOmdHomeStatusInMarkdown(reviewed, "reviewed"), reviewed);
    }
  }
});

test("opening an ordinary clipped note in the real Review controller runs no Capture, AI or vault write", async () => {
  const state = { opened: [] as string[], bound: [] as EnrichmentReviewState[], forbidden: [] as string[] };
  const forbidden = (name: string) => () => {
    state.forbidden.push(name);
    throw new Error(`Idle Review must not invoke ${name}`);
  };
  class ReviewView {
    bindTarget(reviewState: EnrichmentReviewState): void { state.bound.push(reviewState); }
  }
  const view = new ReviewView();
  const plugin = {
    settings: { localWritingModel: "", ollamaHost: "http://localhost:11434" },
    captureActive: false,
    enrichmentActive: false,
    refreshHomeViews() {},
    requireReadyOmdExecutable: forbidden("OMD readiness/process"),
    runLocalAiGated: forbidden("local AI"),
    capture: forbidden("Capture"),
    omdEnrichmentRunner: { run: forbidden("suggestion generation"), cancel: forbidden("generation cancellation") },
    app: {
      workspace: {
        async openLinkText(path: string) { state.opened.push(path); },
        async ensureSideLeaf() { return { view, async loadIfDeferred() {} }; },
      },
      vault: new Proxy({}, { get: (_target, key) => forbidden(`vault.${String(key)}`) }),
    },
  };
  const source = readFileSync(new URL("../src/enrichment/controller.ts", import.meta.url), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  const dependencies: Record<string, unknown> = {
    obsidian: { Notice: forbidden("unexpected notice"), TFile: class {} },
    "./workflow.ts": { emptyReviewState },
    "./review-view.ts": { ENRICHMENT_REVIEW_VIEW_TYPE: "omd-enrichment-review", EnrichmentReviewView: ReviewView },
  };
  const exported: Record<string, unknown> = {};
  new Function("require", "exports", "fetch", compiled)((name: string) => dependencies[name]
    ?? new Proxy({}, { get: (_target, key) => forbidden(`${name}:${String(key)}`) }), exported, forbidden("network fetch"));
  const Controller = exported.EnrichmentWorkflowController as new (plugin: unknown) => {
    review(file: { path: string; extension: string }): Promise<void>;
    phase: EnrichmentReviewState["phase"] | null;
  };
  const controller = new Controller(plugin);
  await controller.review({ path: clipPath, extension: "md" });
  assert.deepEqual(state.opened, [clipPath]);
  assert.equal(state.bound.length, 1);
  assert.equal(state.bound[0]?.targetPath, clipPath);
  assert.equal(controller.phase, "idle");
  assert.equal(plugin.enrichmentActive, false);
  assert.deepEqual(state.forbidden, []);
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

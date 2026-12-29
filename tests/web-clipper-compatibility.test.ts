import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildHomeNoteSnapshot } from "../src/home-note-list.ts";
import { isOmdInboxNote, setOmdHomeStatusInMarkdown } from "../src/inbox.ts";
import { createOrdinaryReviewHost } from "./helpers/ordinary-review-host.ts";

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
  const markdown = [
    "---",
    `source_url: ${JSON.stringify(properties.source_url)}`,
    `captured_at: ${JSON.stringify(capturedAt)}`,
    "capture_method: web_clipper",
    "omd_home_status: inbox",
    "---",
    "",
    "# 阅读 — Original article",
    "",
    "Original paragraph with ==inline highlight==.",
    "",
  ].join("\n");
  const host = await createOrdinaryReviewHost({ [clipPath]: markdown });
  try {
    const controller = host.newController();
    await controller.review(host.files.get(clipPath)!);
    assert.deepEqual(host.opened, [clipPath]);
    assert.equal(host.bound.length, 1);
    assert.equal(host.bound[0]?.targetPath, clipPath);
    assert.equal(controller.phase, "idle");
    assert.equal(host.plugin.enrichmentActive, false);
    assert.ok(host.reads.includes(clipPath), "Review reads the clipped note without changing it");
    assert.deepEqual(host.ledgerReads, [clipPath]);
    await host.assertReadOnly();
  } finally {
    await host.cleanup();
  }
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

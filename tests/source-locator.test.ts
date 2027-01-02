import assert from "node:assert/strict";
import test from "node:test";
import { captureSourceAnchor, readSourceAnchors, resolveSourceAnchor, sourceAnchorsForHit } from "../src/source-locator.ts";

function anchorFor(source: string, quote: string) {
  const start = source.indexOf(quote);
  const anchor = captureSourceAnchor(source, start, start + quote.length);
  assert.ok(anchor);
  return anchor;
}

test("captures literal source, bounded context and version without a historical location", () => {
  const source = `${"x".repeat(80)}**原文** [link](https://example.invalid)${"y".repeat(80)}`;
  const quote = "**原文** [link](https://example.invalid)";
  assert.deepEqual(anchorFor(source, quote), { version: 1, quote, before: "x".repeat(64), after: "y".repeat(64) });
});

test("finds the current range after properties prepend outside captured context", () => {
  const quote = "Source statement 中文.";
  const anchor = anchorFor(`Introduction.\n\n${quote}\n\nClosing.`, quote);
  const current = `---\nstatus: reviewed\n---\nIntroduction.\n\n${quote}\n\nClosing.`;
  assert.deepEqual(resolveSourceAnchor(current, anchor), { kind: "exact", from: { line: 5, ch: 0 }, to: { line: 5, ch: quote.length } });
});

test("context can uniquely disambiguate repeated raw quotes", () => {
  const source = "Left unique.\n\nRepeat quote.\n\nRight unique.";
  const anchor = anchorFor(source, "Repeat quote.");
  const current = `Other left.\n\nRepeat quote.\n\nOther right.\n\n${source}`;
  assert.deepEqual(resolveSourceAnchor(current, anchor), { kind: "exact", from: { line: 8, ch: 0 }, to: { line: 8, ch: 13 } });
});

test("duplicated quote and context are ambiguous; historical fields are rejected", () => {
  const source = "Before\n\nTarget quote\n\nAfter";
  const anchor = anchorFor(source, "Target quote");
  assert.deepEqual(resolveSourceAnchor(`${source}\n\n${source}`, anchor), { kind: "ambiguous" });
  assert.deepEqual(resolveSourceAnchor(source, { ...anchor, line: 2 }), { kind: "invalid" });
});

test("removing the context-bound original never redirects to the remaining copied quote", () => {
  const original = "Distinct A before.\nSame quote.\nDistinct A after.";
  const copy = "Distinct B before.\nSame quote.\nDistinct B after.";
  const anchor = anchorFor(`${original}\n\n${copy}`, "Same quote.");
  const changed = `${original.replace('Same quote.', 'Edited original.')}\n\n${copy}`;
  assert.deepEqual(resolveSourceAnchor(changed, anchor), { kind: "missing" });
});

test("empty context proves the original source boundary rather than acting as a wildcard", () => {
  const anchor = anchorFor("Whole quote.", "Whole quote.");
  assert.deepEqual(resolveSourceAnchor("Prefix\nWhole quote.", anchor), { kind: "missing" });
  assert.deepEqual(resolveSourceAnchor("Whole quote.\nSuffix", anchor), { kind: "missing" });
});

test("repeated quotes without a unique context remain ambiguous", () => {
  const anchor = { version: 1, quote: "same", before: "old-before", after: "old-after" };
  assert.deepEqual(resolveSourceAnchor("same changed same", anchor), { kind: "ambiguous" });
  assert.deepEqual(resolveSourceAnchor("same same", { ...anchor, before: "", after: "" }), { kind: "ambiguous" });
});

test("missing and edited quotes fall back without fuzzy or presentation matching", () => {
  const anchor = anchorFor("**Exact** 中文 quote.", "**Exact** 中文 quote.");
  for (const current of ["Exact 中文 quote.", "**exact** 中文 quote.", "**Exact** 中文  quote.", "", "Another source."]) {
    assert.deepEqual(resolveSourceAnchor(current, anchor), { kind: "missing" });
  }
});

test("normalization is literal for Unicode and Markdown/code punctuation", () => {
  const raw = "`a|b` <span>x</span> [a](b) e\u0301";
  const anchor = anchorFor(raw, raw);
  assert.equal(resolveSourceAnchor(raw, anchor).kind, "exact");
  assert.deepEqual(resolveSourceAnchor(raw.normalize("NFC"), anchor), { kind: "missing" });
});

test("Editor ranges count UTF-16 columns and CRLF/bare-CR/LF lines", () => {
  const source = "Header\r\n😀前缀 Target\r\n尾句\rFinal\nEnd";
  const anchor = anchorFor(source, "Target\r\n尾句\rFinal");
  assert.deepEqual(resolveSourceAnchor(source, anchor), { kind: "exact", from: { line: 1, ch: 5 }, to: { line: 3, ch: 5 } });
});

test("quote line-ending changes are missing rather than guessed", () => {
  const source = "One\r\nTwo";
  const anchor = anchorFor(source, source);
  assert.deepEqual(resolveSourceAnchor("One\nTwo", anchor), { kind: "missing" });
});

test("overlapping quote occurrences count as ambiguity", () => {
  assert.deepEqual(resolveSourceAnchor("aaaa", { version: 1, quote: "aaa", before: "", after: "" }), { kind: "ambiguous" });
});

test("capture rejects invalid offsets, whitespace, bounds and split raw boundaries", () => {
  for (const [source, start, end] of [
    ["abc", -1, 1], ["abc", 0, 4], ["abc", 2, 1], ["abc", 1, 1], ["abc", 0.5, 2],
    ["abc", Number.NaN, 2], ["abc", 0, Number.POSITIVE_INFINITY], ["  \n", 0, 3],
    ["😀x", 1, 3], ["x😀", 0, 2], ["a\r\nb", 0, 2], ["a\r\nb", 2, 4],
    ["x".repeat(4097), 0, 4097], ["x".repeat(4_000_001), 0, 1],
  ] as const) assert.equal(captureSourceAnchor(source, start, end), null);
});

test("runtime invalid anchors and source sizes fail closed", () => {
  const valid = { version: 1, quote: "quote", before: "", after: "" };
  for (const anchor of [null, undefined, 1, "quote", [], {}, { ...valid, version: 2 }, { ...valid, quote: " " },
    { ...valid, quote: "x".repeat(4097) }, { ...valid, before: "x".repeat(65) }, { ...valid, after: null },
    { ...valid, surprise: true }, Object.create(valid), { ...valid, quote: "\ud800" }, { ...valid, before: "\udc00" }]) {
    assert.deepEqual(resolveSourceAnchor("quote", anchor), { kind: "invalid" });
  }
  assert.deepEqual(resolveSourceAnchor("x".repeat(4_000_001), valid), { kind: "invalid" });
});

test("data descriptor validation does not invoke getters or proxy property reads", () => {
  let reads = 0;
  const getter = { version: 1, get quote() { reads++; throw new Error("must not run"); }, before: "", after: "" };
  assert.deepEqual(resolveSourceAnchor("quote", getter), { kind: "invalid" });
  assert.equal(reads, 0);
  const proxy = new Proxy({ version: 1, quote: "quote", before: "", after: "" }, { get() { reads++; throw new Error("must not read"); } });
  assert.equal(resolveSourceAnchor("quote", proxy).kind, "exact");
  assert.equal(reads, 0);
  assert.deepEqual(resolveSourceAnchor("quote", new Proxy({}, { ownKeys() { throw new Error("bad proxy"); } })), { kind: "invalid" });
});

test("context capture does not create malformed surrogate fragments", () => {
  const source = `😀${"a".repeat(63)}target${"b".repeat(63)}😀`;
  const anchor = anchorFor(source, "target");
  assert.equal(anchor.before, "a".repeat(63));
  assert.equal(anchor.after, "b".repeat(63));
  assert.equal(resolveSourceAnchor(source, anchor).kind, "exact");
});

test("many repetitions are conservatively bounded without storing occurrence arrays", () => {
  const source = "x".repeat(120_000);
  assert.deepEqual(resolveSourceAnchor(source, { version: 1, quote: "x", before: "", after: "" }), { kind: "ambiguous" });
});

test("bounded anchor collections validate every member without silently picking a representative", () => {
  const first = { version: 1, quote: 'First.', before: '', after: '' };
  const second = { ...first, quote: 'Second.' };
  assert.deepEqual(readSourceAnchors([first, second, first]), [first, second]);
  for (const invalid of [[], [first, { ...second, version: 2 }], new Array(2), Array(17).fill(first)]) {
    assert.equal(readSourceAnchors(invalid), null);
    assert.deepEqual(sourceAnchorsForHit({ source_anchor: first, source_anchors: invalid }), []);
  }
  let reads = 0; const collection = [first];
  Object.defineProperty(collection, '0', { get() { reads++; return first; } });
  assert.equal(readSourceAnchors(collection), null); assert.equal(reads, 0);
  assert.deepEqual(sourceAnchorsForHit({ source_anchor: first }), [first]);
});

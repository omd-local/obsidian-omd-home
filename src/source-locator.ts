/** Raw-source anchors must be captured before evidence is formatted or truncated. */
export interface SourceAnchor {
  version: 1;
  quote: string;
  before: string;
  after: string;
}

export interface SourcePosition {
  line: number;
  ch: number;
}

/** An explicit collection never silently degrades to an arbitrary first quote. */
export function readSourceAnchors(value: unknown): SourceAnchor[] | null {
  try {
    if (!Array.isArray(value)) return null;
    const length = Object.getOwnPropertyDescriptor(value, "length")?.value as unknown;
    if (typeof length !== "number" || length < 1 || length > 16) return null;
    const anchors: SourceAnchor[] = [];
    for (let index = 0; index < length; index++) {
      const field = Object.getOwnPropertyDescriptor(value, String(index));
      const anchor = field && "value" in field ? readSourceAnchor(field.value) : null;
      if (!anchor) return null;
      if (!anchors.some((item) => item.quote === anchor.quote && item.before === anchor.before && item.after === anchor.after)) anchors.push(anchor);
    }
    return anchors;
  } catch {
    return null;
  }
}

export function sourceAnchorsForHit(hit: { source_anchor?: unknown; source_anchors?: unknown }): SourceAnchor[] {
  if (Object.hasOwn(hit, "source_anchors")) return readSourceAnchors(hit.source_anchors) ?? [];
  const anchor = readSourceAnchor(hit.source_anchor);
  return anchor ? [anchor] : [];
}

export type SourceLocation =
  | { kind: "exact"; from: SourcePosition; to: SourcePosition }
  | { kind: "missing" | "ambiguous" | "invalid" };

const MAX_SOURCE_LENGTH = 4_000_000;
const MAX_QUOTE_LENGTH = 4_096;
const CONTEXT_LENGTH = 64;
const MALFORMED_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/;

/** Offsets and returned Editor columns are UTF-16, with an exclusive end. */
export function captureSourceAnchor(markdown: string, start: number, end: number): SourceAnchor | null {
  if (!validSource(markdown)
    || !Number.isInteger(start) || !Number.isInteger(end)
    || start < 0 || end > markdown.length || start >= end
    || end - start > MAX_QUOTE_LENGTH
    || !isBoundary(markdown, start) || !isBoundary(markdown, end)) return null;
  const quote = markdown.slice(start, end);
  if (!quote.trim()) return null;
  let beforeStart = Math.max(0, start - CONTEXT_LENGTH);
  let afterEnd = Math.min(markdown.length, end + CONTEXT_LENGTH);
  if (!isBoundary(markdown, beforeStart)) beforeStart++;
  if (!isBoundary(markdown, afterEnd)) afterEnd--;
  return {
    version: 1,
    quote,
    before: markdown.slice(beforeStart, start),
    after: markdown.slice(end, afterEnd),
  };
}

/** Resolve literal current text only; stale positions never select a fallback range. */
export function resolveSourceAnchor(markdown: string, value: unknown): SourceLocation {
  if (!validSource(markdown)) return { kind: "invalid" };
  const anchor = readSourceAnchor(value);
  if (!anchor) return { kind: "invalid" };
  let occurrences = 0;
  let contextMatches = 0;
  let contextOffset = -1;
  let searchFrom = 0;
  while (searchFrom <= markdown.length - anchor.quote.length) {
    const start = markdown.indexOf(anchor.quote, searchFrom);
    if (start < 0) break;
    searchFrom = start + 1;
    const end = start + anchor.quote.length;
    if (!isBoundary(markdown, start) || !isBoundary(markdown, end)) continue;
    occurrences++;
    if (start >= anchor.before.length
      && (anchor.before.length > 0 || start === 0)
      && (anchor.after.length > 0 || end === markdown.length)
      && markdown.slice(start - anchor.before.length, start) === anchor.before
      && markdown.slice(end, end + anchor.after.length) === anchor.after) {
      contextMatches++;
      contextOffset = start;
    }
    if (contextMatches > 1) return { kind: "ambiguous" };
  }
  if (!occurrences) return { kind: "missing" };
  // Even one current quote may be a different copy after the original changed.
  // Its captured context (including empty source boundaries) must still prove it.
  if (contextMatches !== 1) return { kind: occurrences > 1 ? "ambiguous" : "missing" };
  const start = contextOffset;
  return {
    kind: "exact",
    from: editorPosition(markdown, start),
    to: editorPosition(markdown, start + anchor.quote.length),
  };
}

function validSource(value: string): boolean {
  return typeof value === "string" && value.length <= MAX_SOURCE_LENGTH && !MALFORMED_SURROGATE.test(value);
}

function isBoundary(text: string, offset: number): boolean {
  if (offset === 0 || offset === text.length) return true;
  const previous = text.charCodeAt(offset - 1);
  const next = text.charCodeAt(offset);
  return !(previous >= 0xD800 && previous <= 0xDBFF && next >= 0xDC00 && next <= 0xDFFF)
    && !(previous === 13 && next === 10);
}

export function readSourceAnchor(value: unknown): SourceAnchor | null {
  if (typeof value !== "object" || value === null) return null;
  try {
    const keys = Reflect.ownKeys(value);
    if (keys.length !== 4 || !["version", "quote", "before", "after"].every((key) => keys.includes(key))) return null;
    const fields = Object.getOwnPropertyDescriptors(value);
    if (!["version", "quote", "before", "after"].every((key) => "value" in fields[key])) return null;
    const version: unknown = fields.version.value;
    const quote: unknown = fields.quote.value;
    const before: unknown = fields.before.value;
    const after: unknown = fields.after.value;
    if (version !== 1 || typeof quote !== "string" || typeof before !== "string" || typeof after !== "string"
      || !quote.trim() || quote.length > MAX_QUOTE_LENGTH || before.length > CONTEXT_LENGTH || after.length > CONTEXT_LENGTH
      || MALFORMED_SURROGATE.test(quote) || MALFORMED_SURROGATE.test(before) || MALFORMED_SURROGATE.test(after)) return null;
    return { version, quote, before, after };
  } catch {
    return null;
  }
}

function editorPosition(text: string, offset: number): SourcePosition {
  let line = 0;
  let lineStart = 0;
  for (let index = 0; index < offset; index++) {
    const code = text.charCodeAt(index);
    if (code !== 10 && code !== 13) continue;
    if (code === 13 && text.charCodeAt(index + 1) === 10) index++;
    line++;
    lineStart = index + 1;
  }
  return { line, ch: offset - lineStart };
}

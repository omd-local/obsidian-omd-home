import assert from "node:assert/strict";
import test from "node:test";
import { renderCapturedSourceTimes } from "../src/captured-time-display.ts";

class Text {
  readonly nodeType = 3;
  parentElement: Element | null = null;
  textContent: string;
  constructor(text: string) { this.textContent = text; }
}

/** Small DOM fixture: it models nodes and replacement, without the renderer's decisions. */
class Element {
  readonly nodeType = 1;
  readonly ownerDocument = document;
  readonly tagName: string;
  parentElement: Element | null = null;
  childNodes: (Element | Text)[] = [];
  attributes: Record<string, string> = {};
  dateTime = "";
  title = "";
  constructor(tag: string) { this.tagName = tag.toUpperCase(); }
  get children(): Element[] { return this.childNodes.filter((node): node is Element => node instanceof Element); }
  get textContent(): string { return this.childNodes.map((node) => node.textContent).join(""); }
  set textContent(value: string) { this.childNodes = []; this.append(value); }
  get previousSibling(): Element | Text | null {
    const siblings = this.parentElement?.childNodes ?? [];
    return siblings[siblings.indexOf(this) - 1] ?? null;
  }
  append(...nodes: (Element | string)[]): this {
    for (const node of nodes) {
      const child = typeof node === "string" ? new Text(node) : node;
      child.parentElement = this;
      this.childNodes.push(child);
    }
    return this;
  }
  createEl(tag: string): Element {
    const child = new Element(tag);
    this.append(child);
    return child;
  }
  matches(selector: string): boolean { return selector.split(",").some((tag) => tag.trim().toUpperCase() === this.tagName); }
  closest(selector: string): Element | null { return this.matches(selector) ? this : this.parentElement?.closest(selector) ?? null; }
  querySelectorAll(selector: string): Element[] {
    return this.children.flatMap((child) => [...(child.matches(selector) ? [child] : []), ...child.querySelectorAll(selector)]);
  }
  getAttribute(name: string): string | null { return this.attributes[name] ?? null; }
  replaceWith(element: Element): void {
    const parent = this.parentElement;
    if (!parent) return;
    const oldParent = element.parentElement;
    if (oldParent) oldParent.childNodes.splice(oldParent.childNodes.indexOf(element), 1);
    parent.childNodes.splice(parent.childNodes.indexOf(this), 1, element);
    element.parentElement = parent;
    this.parentElement = null;
  }
}
const document = { createElement: (tag: string) => new Element(tag) };
const ISO = "2026-12-06T03:24:49.201593Z";
const URL = "https://example.com/article";
const options = { locale: "zh-CN", timeZone: "Pacific/Auckland", now: Date.parse(ISO) + 1_000 };

function fixture(input: { iso?: string; url?: string; path?: string; tag?: string } = {}) {
  const root = new Element("div");
  const quote = new Element(input.tag ?? "blockquote");
  const paragraph = new Element("p");
  const metadata: Record<string, unknown> = { captured_at: input.iso ?? ISO };
  if (!input.path || input.url) {
    const link = new Element("a").append("Source");
    metadata.source_url = input.url ?? URL;
    link.attributes.href = String(metadata.source_url);
    paragraph.append(link, " · ");
  }
  if (input.path) {
    metadata.local_source_path = input.path;
    paragraph.append("Source: ", new Element("code").append(input.path), " · ");
  }
  const code = new Element("code").append(String(metadata.captured_at));
  paragraph.append("Captured: ", code);
  quote.append(paragraph);
  root.append(quote);
  return { root, quote, paragraph, code, metadata };
}

function render(root: Element, metadata: unknown): void {
  renderCapturedSourceTimes(root as unknown as HTMLElement, { frontmatter: metadata }, options);
}

test("the generated web Source callout has a readable local time and retains the exact original instant", () => {
  const f = fixture();
  const original = JSON.stringify(f.metadata);
  render(f.root, f.metadata);
  const times = f.root.querySelectorAll("time");
  assert.equal(times.length, 1);
  assert.equal(times[0]!.textContent, "今天 · 16:24");
  assert.equal(times[0]!.dateTime, ISO);
  assert.ok(times[0]!.title.includes(ISO));
  assert.equal(JSON.stringify(f.metadata), original);
  assert.equal(f.code.textContent, ISO, "The detached source code node and Markdown data are not rewritten");
});

test("local-file and combined source callouts match their actual metadata", () => {
  for (const input of [{ path: "/tmp/My capture.pdf" }, { path: "/tmp/file.pdf", url: URL }]) {
    const f = fixture(input);
    render(f.root, f.metadata);
    assert.equal(f.root.querySelectorAll("time").length, 1);
    assert.equal(f.root.querySelectorAll("code")[0]!.textContent, input.path);
  }
});

test("ordinary code and matching-looking paragraphs are not formatted", () => {
  const f = fixture({ tag: "div" });
  render(f.root, f.metadata);
  assert.equal(f.root.querySelectorAll("time").length, 0);
  assert.equal(f.code.textContent, ISO);
});

test("nested quotes and fenced-code surfaces are not formatted", () => {
  for (const tag of ["blockquote", "pre"]) {
    const f = fixture();
    const outer = new Element(tag).append(f.quote);
    f.root.childNodes = [];
    f.root.append(outer);
    render(f.root, f.metadata);
    assert.equal(f.root.querySelectorAll("time").length, 0);
  }
});

test("missing metadata, mismatched source, different capture instant and extra prose are untouched", () => {
  for (const metadata of [null, {}, { captured_at: ISO }, { captured_at: ISO, source_url: "https://elsewhere.test" }, { captured_at: "2026-12-06T03:24:50Z", source_url: URL }]) {
    const f = fixture();
    render(f.root, metadata);
    assert.equal(f.root.querySelectorAll("time").length, 0);
  }
  const f = fixture();
  f.paragraph.append(" This is user-authored content.");
  render(f.root, f.metadata);
  assert.equal(f.root.querySelectorAll("time").length, 0);
});

test("invalid ISO values and calendar rollovers stay unchanged", () => {
  for (const iso of ["invalid", "2026-02-30T03:24:49Z", "2026-13-06T03:24:49Z", "2026-12-06T30:24:49Z"]) {
    const f = fixture({ iso });
    render(f.root, f.metadata);
    assert.equal(f.root.querySelectorAll("time").length, 0);
  }
});

test("repeated processing is idempotent", () => {
  const f = fixture();
  render(f.root, f.metadata);
  const before = f.root.textContent;
  render(f.root, f.metadata);
  assert.equal(f.root.textContent, before);
  assert.equal(f.root.querySelectorAll("time").length, 1);
});

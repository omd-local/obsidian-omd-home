import { formatDisplayTime, formatDisplayTimeDetails, isoDisplayTime, type DisplayTimeOptions } from "./display-time.ts";

/** Only the generated Source callout is changed; Markdown and frontmatter stay intact. */
export function renderCapturedSourceTimes(
  element: HTMLElement,
  context: { frontmatter?: unknown },
  options: DisplayTimeOptions = {},
): void {
  const metadata = context.frontmatter;
  if (!metadata || typeof metadata !== "object") return;
  const { captured_at: original, source_url: url, local_source_path: path } = metadata as Record<string, unknown>;
  if (typeof original !== "string") return;
  const date = /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/u.exec(original);
  if (!date) return;
  const month = Number(date[2]);
  const day = Number(date[3]);
  if (month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(Number(date[1]), month, 0)).getUTCDate()) return;
  const timestamp = Date.parse(original);
  if (!isoDisplayTime(timestamp)) return;
  const sourceUrl = typeof url === "string" && url ? url : null;
  const sourcePath = typeof path === "string" && path ? path : null;
  if (!sourceUrl && !sourcePath) return;
  const expected = [
    ...(sourceUrl ? ["Source"] : []),
    ...(sourcePath ? [`Source: ${sourcePath}`] : []),
    `Captured: ${original}`,
  ].join(" · ");
  const quotes = [
    ...(element.matches("blockquote") ? [element] : []),
    ...Array.from(element.querySelectorAll<HTMLElement>("blockquote")),
  ];
  for (const quote of quotes) {
    // Exclude nested quotes, fenced code and callouts with user-authored content.
    if (quote.parentElement?.closest("blockquote, pre") || quote.children.length !== 1) continue;
    const paragraph = quote.children[0];
    if (!paragraph || paragraph.tagName !== "P" || paragraph.textContent?.trim() !== expected) continue;
    if (Array.from(paragraph.children).some((child) => child.tagName !== "A" && child.tagName !== "CODE")) continue;
    const links = Array.from(paragraph.querySelectorAll("a"));
    if (sourceUrl && (links.length !== 1 || links[0]?.textContent !== "Source" || links[0].getAttribute("href") !== sourceUrl)) continue;
    if (!sourceUrl && links.length) continue;
    const codes = Array.from(paragraph.querySelectorAll("code"));
    if (codes.length !== (sourcePath ? 2 : 1)) continue;
    if (sourcePath && codes[0]?.textContent !== sourcePath) continue;
    const code = codes.at(-1);
    if (!code || code.parentElement !== paragraph || code.textContent !== original
      || code.previousSibling?.nodeType !== 3 || !/Captured:\s*$/u.test(code.previousSibling.textContent ?? "")) continue;
    const time = element.ownerDocument.createElement("time");
    time.dateTime = original;
    time.title = `${formatDisplayTimeDetails(timestamp, options)}\nOriginal capture time: ${original}`;
    time.textContent = formatDisplayTime(timestamp, options);
    code.replaceWith(time);
  }
}

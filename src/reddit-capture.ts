const REDDIT_HOSTS = new Set(["reddit.com", "www.reddit.com", "old.reddit.com", "new.reddit.com", "m.reddit.com", "redd.it"]);
export const MAX_REDDIT_PAGE_TEXT_CHARS = 200_000;

export function redditCaptureUrl(source: string): string | null {
  try {
    const url = new URL(source);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.port || !REDDIT_HOSTS.has(url.hostname)) return null;
    const pathname = url.pathname.replace(/\/?\.json\/?$/u, "/");
    const postPath = /^(?:\/(?:r|user|u)\/[^/]+)?\/comments\/[a-z0-9]+(?:\/[^/]*)*\/?$/iu;
    const sharePath = /^\/r\/[a-z0-9_]+\/s\/[a-z0-9]+\/?$/iu;
    if (url.hostname === "redd.it" ? !/^\/[a-z0-9]+\/?$/iu.test(pathname) : !postPath.test(pathname) && !sharePath.test(pathname)) return null;
    return `https://${url.hostname === "redd.it" ? "redd.it" : "www.reddit.com"}${pathname}`;
  } catch {
    return null;
  }
}

export function redditCaptureFailureMessage(kind: string | undefined, detail: string, source: string): string | null {
  if (!redditCaptureUrl(source) || typeof detail !== "string") return null;
  if (kind !== undefined && !["fetch_failed", "parse_failed"].includes(kind)) return null;
  const recovery = "Choose Open Reddit to check the post, then Paste page text to save the text you can read.";
  const status = [...detail.matchAll(/\b(?:HTTP(?:\s*Error)?\s*:?\s*|returned error\s+)(401|403|404|410|429|5\d\d)\b/giu)].at(-1)?.[1];
  if (!["fetch_failed", "parse_failed"].includes(kind ?? "") && !(kind === undefined && status)) return null;
  if (status === "429") return `Reddit is rate-limiting capture (HTTP 429). Try again later. ${recovery}`;
  if (status === "404" || status === "410") return `Reddit did not return this post (HTTP ${status}). Check that it is still available. ${recovery}`;
  if (status === "401" || status === "403") return `Reddit denied automatic access (HTTP ${status}). The post may require sign-in or this network may be blocked. ${recovery}`;
  if (status) return `Reddit is temporarily unavailable (HTTP ${status}). Try again later. ${recovery}`;
  if (/timed?\s*out|timeout|connection|name resolution|urlopen error|ssl|certificate/iu.test(detail)) {
    return `OMD could not connect to Reddit. Check your connection and try again. ${recovery}`;
  }
  return `Reddit did not return readable post content. The page may require sign-in or be unavailable. ${recovery}`;
}

export function redditPageTextInputError(title: string, text: string): string | null {
  if (!title.trim()) return "Enter a title for the saved note.";
  if (title.trim().length > 160 || Array.from(title).some((character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)) {
    return "Use a title of up to 160 characters on one line.";
  }
  if (!text.trim()) return "Paste the post text you can read in your browser.";
  if (text.length > MAX_REDDIT_PAGE_TEXT_CHARS) return "Paste up to 200,000 characters at a time.";
  if (text.includes("\0")) return "The pasted text contains an unsupported null character.";
  return null;
}

export function prepareRedditTextCapture(source: string, title: string, text: string, tags: readonly string[], now = new Date()): { path: string; markdown: string } {
  const url = redditCaptureUrl(source);
  if (!url) throw new Error("The saved capture is not a supported Reddit post URL.");
  const inputError = redditPageTextInputError(title, text);
  if (inputError) throw new Error(inputError);
  const cleanTitle = title.trim();
  const stem = cleanTitle.replaceAll(/[\\/:*?"<>|]/gu, "-").replace(/^\.+/u, "").trim().slice(0, 100) || "Reddit post";
  const fields = {
    title: cleanTitle,
    source_url: url,
    source_type: "reddit",
    capture_method: "pasted_text",
    captured_at: now.toISOString(),
    network_fetch: false,
    omd_home_status: "inbox",
    tags: [...tags],
  };
  const frontmatter = Object.entries(fields).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join("\n");
  return {
    path: `Sources/Reddit/${stem}.md`,
    markdown: `---\n${frontmatter}\n---\n\n# ${cleanTitle}\n\n[Source](<${url}>)\n\n> Saved from pasted page text. Only the pasted content is included.\n\n${text.replace(/\r\n?/gu, "\n").trim()}\n`,
  };
}

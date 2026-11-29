import assert from "node:assert/strict";
import test from "node:test";
import { captureErrorMessage } from "../src/omd-bridge.ts";
import { prepareRedditTextCapture, redditCaptureUrl, redditPageTextInputError } from "../src/reddit-capture.ts";

const source = "https://www.reddit.com/r/LocalLLM/comments/1y7ycyj/what_can_i_run_on_a_gtx_1660_super_6gb_vram_and/";
const event = (kind: string, message: string, name = "error") => JSON.stringify({ v: 1, ts: 1, event: name, kind, message });

test("Reddit capture explains blocked access without exposing backend credentials", () => {
  const message = captureErrorMessage(event("fetch_failed", "Reddit JSON endpoint error: HTTP Error 403: Forbidden; https://user:SECRET@reddit.com/private?token=SECRET /Users/private/cookies.txt"), source);
  assert.match(message, /Reddit.+HTTP 403/u);
  assert.match(message, /Open Reddit.+Paste page text/u);
  assert.doesNotMatch(message, /SECRET|\/Users|cookies\.txt|https:/u);
});

test("Reddit login and empty post responses explain the missing content", () => {
  assert.match(captureErrorMessage(event("parse_failed", "old.reddit HTML contained no post data."), source), /Reddit.+readable post.+sign.in/u);
});

test("Reddit rate limiting and missing posts have different recovery guidance", () => {
  assert.match(captureErrorMessage(event("fetch_failed", "HTTP Error 429: Too Many Requests"), source), /Reddit.+HTTP 429.+later/u);
  assert.match(captureErrorMessage(event("fetch_failed", "HTTP Error 404: Not Found"), source), /Reddit.+HTTP 404.+available/u);
});

test("late progress cannot hide the terminal Reddit error or its preceding HTTP diagnostic", () => {
  const stderr = [event("", "Reddit JSON fetch failed (HTTP Error 403: Forbidden); trying old.reddit HTML fallback", "info"), event("parse_failed", "old.reddit HTML contained no post data."), event("", "Cleaning up", "stage")].join("\n");
  assert.match(captureErrorMessage(stderr, source), /Reddit.+HTTP 403/u);
});

test("a non-Reddit source cannot be mislabeled by backend text alone", () => {
  assert.doesNotMatch(captureErrorMessage(event("fetch_failed", "Reddit HTTP Error 403"), "https://example.com/"), /Open Reddit|Paste page text/u);
});

test("Reddit recovery only opens known post hosts without credentials or tracking parameters", () => {
  assert.equal(redditCaptureUrl("https://old.reddit.com/r/test/comments/abc/post/.json?token=private#context"), "https://www.reddit.com/r/test/comments/abc/post/");
  assert.equal(redditCaptureUrl("https://redd.it/abc?share=private"), "https://redd.it/abc");
  assert.equal(redditCaptureUrl("https://www.reddit.com/r/test/s/aBc123?share=private"), "https://www.reddit.com/r/test/s/aBc123");
  for (const url of ["https://reddit.com.evil.example/comments/abc", "https://evil.reddit.com/comments/abc", "https://name:secret@reddit.com/comments/abc/", "https://reddit.com:444/comments/abc/", "file:///comments/abc/", "https://reddit.com/login/", "https://reddit.com/"]) assert.equal(redditCaptureUrl(url), null, url);
});

test("pasted capture preserves source, content, tags and truthful provenance in Inbox", () => {
  const body = "# Post body\r\n\r\nGTX 1660 SUPER: 6 GB; [link](https://example.com/).";
  const result = prepareRedditTextCapture(source+"?token=private", "../../My: post", body, ["research", "quote: \"tag\""], new Date("2026-11-29T10:00:00Z"));
  assert.ok(result.markdown.includes(`source_url: "${source}"\n`));
  assert.match(result.markdown, /^omd_home_status: "inbox"$/mu);
  assert.match(result.markdown, /^capture_method: "pasted_text"$/mu);
  assert.match(result.markdown, /^network_fetch: false$/mu);
  assert.ok(result.markdown.includes('tags: ["research","quote: \\"tag\\""]'));
  assert.ok(result.markdown.endsWith(body.replaceAll("\r\n", "\n")+"\n"));
  assert.equal(result.path.split("/").length, 3);
  assert.ok(result.path.startsWith("Sources/Reddit/"));
  assert.doesNotMatch(result.markdown, /token=private|omd_version|llm_used/u);
});

test("invalid pasted input never creates a capture note", () => {
  assert.match(redditPageTextInputError("Post", " ")!, /Paste/u);
  assert.match(redditPageTextInputError("Post", "x".repeat(200_001))!, /200,000/u);
  assert.match(redditPageTextInputError("Post\nInjected", "body")!, /one line/u);
  assert.match(redditPageTextInputError("Post", "body\0")!, /null character/u);
  assert.throws(() => prepareRedditTextCapture("https://example.com/", "Post", "body", []), /not a supported Reddit/u);
});

test("plain HTTP failures from older Reddit converters retain a concrete reason", () => {
  assert.match(captureErrorMessage("HTTP Error 403: Forbidden", source), /Reddit.+HTTP 403/u);
});

test("the latest Reddit fallback HTTP status takes precedence over an earlier denied request", () => {
  const stderr = [event("", "JSON HTTP Error 403: Forbidden", "info"), event("fetch_failed", "old.reddit HTTP Error 429: Too Many Requests")].join("\n");
  assert.match(captureErrorMessage(stderr, source), /HTTP 429.+later/u);
  assert.doesNotThrow(() => captureErrorMessage(JSON.stringify({ v: 1, ts: 1, event: "error", kind: "unsupported_extension", message: { private: "invalid field" } }), source));
});

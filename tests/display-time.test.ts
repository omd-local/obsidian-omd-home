import assert from "node:assert/strict";
import test from "node:test";
import { formatDisplayTime, formatDisplayTimeDetails, isoDisplayTime } from "../src/display-time.ts";

const timestamp = Date.parse("2026-12-06T03:24:49.201593Z");

test("same-day times follow the selected locale and timezone", () => {
  assert.equal(formatDisplayTime(timestamp, {
    locale: "en-NZ", timeZone: "Pacific/Auckland", now: timestamp + 60_000,
  }), "today · 4:24 pm");
  assert.equal(formatDisplayTime(timestamp, {
    locale: "zh-CN", timeZone: "Pacific/Auckland", now: timestamp + 60_000,
  }), "今天 · 16:24");
});

test("crossing local midnight shows a date even when less than an hour has elapsed", () => {
  const value = Date.parse("2026-12-06T10:45:00Z"); // 23:45 in Auckland.
  const now = Date.parse("2026-12-06T11:15:00Z"); // 00:15 the next day.
  const options = { locale: "en-NZ", timeZone: "Pacific/Auckland", now };
  assert.equal(formatDisplayTime(value, options), new Intl.DateTimeFormat("en-NZ", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Pacific/Auckland",
  }).format(new Date(value)));
  assert.doesNotMatch(formatDisplayTime(value, options), /today/u);
  assert.match(formatDisplayTime(value, { ...options, timeZone: "UTC" }), /^today/u);
});

test("future days show their own date rather than claiming they happened now", () => {
  const future = timestamp + 86_400_000;
  const value = formatDisplayTime(future, { locale: "en-NZ", timeZone: "UTC", now: timestamp });
  assert.match(value, /7 Dec 2026/u);
  assert.doesNotMatch(value, /today|ago|now/u);
});

test("details preserve a local timezone and the UTC instant without altering the value", () => {
  const value = formatDisplayTimeDetails(timestamp, { locale: "en-NZ", timeZone: "Pacific/Auckland" });
  assert.match(value, /NZDT|GMT\+13/u);
  assert.match(value, /2026-12-06T03:24:49\.201Z/u);
  assert.equal(isoDisplayTime(timestamp), "2026-12-06T03:24:49.201Z");
  assert.equal(timestamp, Date.parse("2026-12-06T03:24:49.201593Z"));
});

test("invalid, missing and out-of-range timestamps have a bounded fallback", () => {
  for (const value of [0, -1, NaN, Infinity, 9e15]) {
    assert.equal(formatDisplayTime(value), "Time unavailable");
    assert.equal(formatDisplayTimeDetails(value), "Time unavailable");
    assert.equal(isoDisplayTime(value), null);
  }
});

import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_LAYOUT, migrateLegacyLayout, normalizeLayout, overlaps } from "../src/layout.ts";
import type { WidgetPlacement } from "../src/model.ts";

const attentionFirst: WidgetPlacement[] = [
  { id: "attention", x: 0, y: 0, w: 12, h: 4 },
  { id: "omnibox", x: 0, y: 4, w: 12, h: 2 },
  { id: "today", x: 0, y: 6, w: 6, h: 8 },
  { id: "inbox", x: 6, y: 6, w: 6, h: 8 },
  { id: "processing", x: 0, y: 14, w: 12, h: 4 },
  { id: "recent", x: 0, y: 18, w: 6, h: 5 },
  { id: "tags", x: 6, y: 18, w: 3, h: 5 },
  { id: "status", x: 9, y: 18, w: 3, h: 5 },
];

function assertPrimaryOrder(layout: WidgetPlacement[]): void {
  const omnibox = layout.find((item) => item.id === "omnibox")!;
  const attention = layout.find((item) => item.id === "attention")!;
  const inbox = layout.find((item) => item.id === "inbox")!;
  assert.equal(layout[0]?.id, "omnibox", "narrow layouts keep search and Capture first");
  assert.ok(attention.y >= omnibox.y + omnibox.h);
  assert.equal(attention.y, inbox.y, "attention and Inbox start on the same desktop row");
  assert.ok(attention.x + attention.w <= inbox.x, "attention stays to the left of Inbox");
  assert.ok(layout.findIndex((item) => item.id === "attention") < layout.findIndex((item) => item.id === "inbox"));
}

test("Home puts search and Capture first with Needs attention on the left of Inbox", () => {
  assertPrimaryOrder(DEFAULT_LAYOUT);
  for (const item of DEFAULT_LAYOUT) for (const other of DEFAULT_LAYOUT) {
    if (item.id < other.id) assert.equal(overlaps(item, other), false);
  }
});

test("upgrading the attention-first candidate moves the default while preserving hidden widgets", () => {
  const previous = attentionFirst.map((item) => ({ ...item, hidden: item.id === "attention" || item.id === "status" }));
  const migrated = migrateLegacyLayout(previous);
  assertPrimaryOrder(migrated);
  assert.deepEqual(migrated, DEFAULT_LAYOUT.map((item) => ({ ...item, hidden: item.id === "attention" || item.id === "status" })));
});

test("attention-first custom geometry is preserved instead of being replaced with the new default", () => {
  const customized = attentionFirst.map((item) => ({ ...item }));
  customized.find((item) => item.id === "attention")!.h = 5;
  assert.deepEqual(migrateLegacyLayout(customized), normalizeLayout(customized));
});

test("the new Home default is stable across repeated settings loads", () => {
  const once = migrateLegacyLayout(DEFAULT_LAYOUT);
  assertPrimaryOrder(once);
  assert.deepEqual(migrateLegacyLayout(once), once);
});

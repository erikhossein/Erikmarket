import test from "node:test";
import assert from "node:assert/strict";
import { filterAdminNotifications } from "../src/lib/admin-notification-filter.mjs";

const items = [
  { id: "n1", readAt: null },
  { id: "n2", readAt: "2026-12-01T10:00:00.000Z" },
  { id: "n3", readAt: null },
];

test("all filter preserves every notification", () => {
  assert.deepEqual(filterAdminNotifications(items, "all"), items);
});

test("unread filter excludes notifications with read timestamps", () => {
  assert.deepEqual(filterAdminNotifications(items, "unread"), [items[0], items[2]]);
});

test("unknown filters safely fall back to all notifications", () => {
  assert.deepEqual(filterAdminNotifications(items, "unexpected"), items);
});

test("malformed collection input returns an empty list", () => {
  assert.deepEqual(filterAdminNotifications(null, "unread"), []);
});

test("unread filter ignores malformed entries", () => {
  assert.deepEqual(filterAdminNotifications([null, "bad", { id: "n4", readAt: null }], "unread"), [{ id: "n4", readAt: null }]);
});

import test from "node:test";
import assert from "node:assert/strict";
import { getInternalNotificationHref } from "../src/lib/notification-href.mjs";

test("accepts safe site-relative paths", () => {
  assert.equal(getInternalNotificationHref("/admin/orders"), "/admin/orders");
  assert.equal(getInternalNotificationHref("/admin/orders?id=12"), "/admin/orders?id=12");
});

test("rejects external, protocol-relative and malformed destinations", () => {
  for (const value of ["https://evil.example", "//evil.example", "javascript:alert(1)", "", null, 12, "/\\\\evil.example", "/admin\\n/orders"]) {
    assert.equal(getInternalNotificationHref(value), null);
  }
});

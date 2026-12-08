import test from "node:test";
import assert from "node:assert/strict";
import { normalizeCheckoutToken } from "../src/lib/checkout-idempotency.mjs";

test("accepts and normalizes UUID checkout tokens", () => {
  assert.equal(
    normalizeCheckoutToken("  550E8400-E29B-41D4-A716-446655440000  "),
    "550e8400-e29b-41d4-a716-446655440000"
  );
});

test("rejects malformed or non-string checkout tokens", () => {
  for (const value of [undefined, null, 123, {}, "", "not-a-token", "550e8400-e29b-41d4-a716"]) {
    assert.equal(normalizeCheckoutToken(value), null);
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { isAllowedPayoutTransition } from "../src/lib/payout-transition.mjs";

test("allows only the intended payout lifecycle transitions", () => {
  assert.equal(isAllowedPayoutTransition("PENDING", "APPROVED"), true);
  assert.equal(isAllowedPayoutTransition("PENDING", "REJECTED"), true);
  assert.equal(isAllowedPayoutTransition("APPROVED", "PAID"), true);
  assert.equal(isAllowedPayoutTransition("APPROVED", "REJECTED"), true);
});

test("rejects duplicate, backward, and skipped payout transitions", () => {
  for (const [current, next] of [
    ["PENDING", "PENDING"],
    ["PENDING", "PAID"],
    ["APPROVED", "APPROVED"],
    ["PAID", "APPROVED"],
    ["PAID", "PENDING"],
    ["REJECTED", "APPROVED"],
    ["REJECTED", "PAID"],
  ]) {
    assert.equal(isAllowedPayoutTransition(current, next), false, `${current}->${next}`);
  }
});

test("rejects missing and non-string statuses", () => {
  assert.equal(isAllowedPayoutTransition(null, "PAID"), false);
  assert.equal(isAllowedPayoutTransition("APPROVED", undefined), false);
  assert.equal(isAllowedPayoutTransition({}, "PAID"), false);
});

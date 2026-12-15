import test from "node:test";
import assert from "node:assert/strict";
import {
  isPayoutAmountWithinAvailable,
  normalizePayoutAmount,
  normalizeTransferReference,
} from "../src/lib/payout-validation.mjs";

test("trims and accepts a valid bank transfer reference", () => {
  assert.equal(normalizeTransferReference("  TRX-2026-001  "), "TRX-2026-001");
});

test("rejects missing, non-string, too short, and too long references", () => {
  assert.equal(normalizeTransferReference(undefined), null);
  assert.equal(normalizeTransferReference(12345), null);
  assert.equal(normalizeTransferReference("  "), null);
  assert.equal(normalizeTransferReference("ab"), null);
  assert.equal(normalizeTransferReference("x".repeat(121)), null);
});

test("normalizes valid payout amounts without floating point arithmetic", () => {
  assert.equal(normalizePayoutAmount("1250"), "1250.00");
  assert.equal(normalizePayoutAmount("00125.5"), "00125.50");
  assert.equal(normalizePayoutAmount(12.34), "12.34");
  assert.equal(normalizePayoutAmount("9999999999.99"), "9999999999.99");
});

test("rejects invalid and out-of-range payout amounts", () => {
  for (const value of [
    undefined,
    null,
    {},
    NaN,
    Infinity,
    0,
    -1,
    "0",
    "-1.00",
    "1.234",
    "10000000000",
    "9999999999.999",
    "1e6",
    "1,000",
    "",
  ]) {
    assert.equal(normalizePayoutAmount(value), null, String(value));
  }
});

test("payout request cannot exceed the available balance", () => {
  assert.equal(isPayoutAmountWithinAvailable("100.00", "100.00"), true);
  assert.equal(isPayoutAmountWithinAvailable("99.99", "100.00"), true);
  assert.equal(isPayoutAmountWithinAvailable("100.01", "100.00"), false);
  assert.equal(isPayoutAmountWithinAvailable("0.01", "0.00"), false);
  assert.equal(isPayoutAmountWithinAvailable("1.00", "-1.00"), false);
});

test("payout balance comparison uses exact decimal cents", () => {
  assert.equal(isPayoutAmountWithinAvailable("0.10", "0.10"), true);
  assert.equal(isPayoutAmountWithinAvailable("0.11", "0.10"), false);
  assert.equal(isPayoutAmountWithinAvailable("9999999999.99", "9999999999.99"), true);
  assert.equal(isPayoutAmountWithinAvailable("1.001", "2.00"), false);
  assert.equal(isPayoutAmountWithinAvailable("1.00", "not-a-balance"), false);
});

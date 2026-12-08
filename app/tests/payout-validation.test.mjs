import test from "node:test";
import assert from "node:assert/strict";
import { normalizeTransferReference } from "../src/lib/payout-validation.mjs";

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

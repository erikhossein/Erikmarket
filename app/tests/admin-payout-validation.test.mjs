import test from "node:test";
import assert from "node:assert/strict";
import { validateAdminPayoutUpdate } from "../src/lib/admin-payout-validation.mjs";

test("accepts approval without rejection reason or transfer reference", () => {
  assert.deepEqual(validateAdminPayoutUpdate({ payoutId: "p-1", status: "APPROVED" }), {
    ok: true, payoutId: "p-1", status: "APPROVED", reason: "", transferReference: null
  });
});

test("requires a non-empty reason when rejecting a payout", () => {
  assert.equal(validateAdminPayoutUpdate({ payoutId: "p-1", status: "REJECTED" }).code, "REASON_REQUIRED");
  assert.equal(validateAdminPayoutUpdate({ payoutId: "p-1", status: "REJECTED", reason: "  " }).code, "REASON_REQUIRED");
  assert.deepEqual(validateAdminPayoutUpdate({ payoutId: "p-1", status: "REJECTED", reason: "اطلاعات بانکی ناقص است" }), {
    ok: true, payoutId: "p-1", status: "REJECTED", reason: "اطلاعات بانکی ناقص است", transferReference: null
  });
});

test("requires a normalized bank transfer reference when marking paid", () => {
  assert.equal(validateAdminPayoutUpdate({ payoutId: "p-1", status: "PAID" }).code, "TRANSFER_REFERENCE_REQUIRED");
  assert.deepEqual(validateAdminPayoutUpdate({ payoutId: "p-1", status: "PAID", transferReference: "  TRX-123  " }), {
    ok: true, payoutId: "p-1", status: "PAID", reason: "", transferReference: "TRX-123"
  });
});

test("rejects malformed identifiers, unsupported statuses and non-object input", () => {
  for (const input of [null, [], {}, { payoutId: " ", status: "APPROVED" }, { payoutId: "p-1", status: "PENDING" }]) {
    assert.equal(validateAdminPayoutUpdate(input).code, "INVALID_INPUT");
  }
});

test("bounds the audit rejection reason", () => {
  const result = validateAdminPayoutUpdate({ payoutId: "p-1", status: "REJECTED", reason: "x".repeat(1200) });
  assert.equal(result.ok, true);
  assert.equal(result.reason.length, 1000);
});

import test from "node:test";
import assert from "node:assert/strict";
import { getPaymentRetryState } from "../src/lib/payment-retry.mjs";

const failed = { status: "FAILED", createdAt: "2026-01-02T00:00:00.000Z" };

test("allows retry only for a pending unpaid order whose attempts all failed", () => {
  assert.deepEqual(getPaymentRetryState("PENDING", [failed]), {
    eligible: true,
    reason: "RETRY_ALLOWED",
  });
});

test("does not allow retry for a paid or cancelled order", () => {
  assert.equal(getPaymentRetryState("PENDING", [{ status: "SUCCESS", createdAt: "2026-01-02T00:00:00.000Z" }]).reason, "ALREADY_PAID");
  assert.equal(getPaymentRetryState("CANCELLED", [failed]).reason, "ORDER_NOT_PAYABLE");
});

test("prevents duplicate attempts while a payment is pending", () => {
  assert.equal(
    getPaymentRetryState("PENDING", [failed, { status: "PENDING", createdAt: "2026-01-03T00:00:00.000Z" }]).reason,
    "ATTEMPT_PENDING"
  );
});

test("allows a new retry after the latest attempt failed", () => {
  const olderFailed = { status: "FAILED", createdAt: "2026-01-01T00:00:00.000Z" };
  const newerFailed = { status: "FAILED", createdAt: "2026-01-02T00:00:00.000Z" };
  assert.equal(getPaymentRetryState("PENDING", [olderFailed, newerFailed]).eligible, true);
});

test("rejects orders without attempts or with a non-failed latest attempt", () => {
  assert.equal(getPaymentRetryState("PENDING", []).reason, "NO_PAYMENT_ATTEMPT");
  assert.equal(
    getPaymentRetryState("PENDING", [{ status: "REFUNDED", createdAt: "2026-01-02" }]).reason,
    "LATEST_ATTEMPT_NOT_FAILED"
  );
});

test("orders attempts by creation time instead of trusting input order", () => {
  const olderFailed = { status: "FAILED", createdAt: "2026-01-01T00:00:00.000Z" };
  const newerPending = { status: "PENDING", createdAt: "2026-01-02T00:00:00.000Z" };
  assert.equal(getPaymentRetryState("PENDING", [olderFailed, newerPending]).reason, "ATTEMPT_PENDING");
});

test("fails closed for malformed payment records", () => {
  assert.equal(getPaymentRetryState("PENDING", [null]).reason, "INVALID_PAYMENT_DATA");
  assert.equal(getPaymentRetryState("PENDING", [{}]).reason, "INVALID_PAYMENT_DATA");
  assert.equal(getPaymentRetryState("PENDING", "FAILED").reason, "NO_PAYMENT_ATTEMPT");
});

test("fails closed when any payment attempt has a missing or invalid timestamp", () => {
  assert.equal(
    getPaymentRetryState("PENDING", [{ status: "FAILED", createdAt: "not-a-date" }]).reason,
    "INVALID_PAYMENT_DATA"
  );
  assert.equal(
    getPaymentRetryState("PENDING", [{ status: "FAILED" }]).reason,
    "INVALID_PAYMENT_DATA"
  );
  assert.equal(
    getPaymentRetryState("PENDING", [failed, { status: "FAILED", createdAt: "invalid" }]).reason,
    "INVALID_PAYMENT_DATA"
  );
});

import test from "node:test";
import assert from "node:assert/strict";
import { canRequestReturn, validateReturnRequestInput } from "../src/lib/return-request.mjs";

const deliveredPaidOrder = { status: "DELIVERED", payments: [{ status: "SUCCESS" }], items: [{ id: "line-a", quantity: 1 }] };

test("accepts supported return reasons and trims description", () => {
  assert.deepEqual(validateReturnRequestInput({ reason: "DAMAGED", description: "  بسته آسیب‌دیده  " }), {
    reason: "DAMAGED", description: "بسته آسیب‌دیده",
  });
});

test("rejects invalid reasons, malformed input, and oversized descriptions", () => {
  assert.equal(validateReturnRequestInput(null), null);
  assert.equal(validateReturnRequestInput({ reason: "UNKNOWN" }), null);
  assert.equal(validateReturnRequestInput({ reason: "OTHER", description: "x".repeat(1001) }), null);
});

test("only permits return requests for delivered and successfully paid orders", () => {
  assert.equal(canRequestReturn(deliveredPaidOrder), true);
  assert.equal(canRequestReturn({ ...deliveredPaidOrder, status: "SHIPPED" }), false);
  assert.equal(canRequestReturn({ status: "DELIVERED", payments: [{ status: "PENDING" }] }), false);
});

test("prevents duplicate active return requests", () => {
  assert.equal(canRequestReturn(deliveredPaidOrder, [{ status: "PENDING" }]), false);
  assert.equal(canRequestReturn(deliveredPaidOrder, [{ status: "APPROVED" }]), false);
  assert.equal(canRequestReturn(deliveredPaidOrder, [{ status: "REJECTED" }]), true);
  const orderWithLines = { ...deliveredPaidOrder, items: [{ id: "line-a", quantity: 2 }] };
  assert.equal(canRequestReturn(orderWithLines, [{ status: "REFUNDED", items: [{ orderItemId: "line-a", quantity: 2 }] }]), false);
  assert.equal(canRequestReturn(orderWithLines, [{ status: "REFUNDED", items: [{ orderItemId: "line-a", quantity: 1 }] }]), true);
  assert.equal(canRequestReturn(orderWithLines, [{ status: "REFUNDED", items: [] }]), false);
});

test("fails closed for malformed payment and return history records", () => {
  assert.equal(canRequestReturn({ status: "DELIVERED", payments: [null], items: [] }), false);
  assert.equal(canRequestReturn({ status: "DELIVERED", payments: [{ status: "SUCCESS" }] }), false);
  assert.equal(canRequestReturn(deliveredPaidOrder, null), false);
  assert.equal(canRequestReturn(deliveredPaidOrder, [null]), false);
  assert.equal(canRequestReturn(deliveredPaidOrder, [{ status: "UNKNOWN" }]), false);
  assert.equal(canRequestReturn(deliveredPaidOrder, [{ status: "REJECTED" }]), true);
  assert.equal(canRequestReturn(deliveredPaidOrder, [
    { status: "REJECTED" },
    { status: "PENDING" },
  ]), false);
});

import test from "node:test";
import assert from "node:assert/strict";
import { isReturnRefundProcessable } from "../src/lib/return-refund-policy.mjs";
import { validateReturnItemSelection } from "../src/lib/return-item-selection.mjs";

test("allows a received return with a positive unpaid refund draft", () => {
  assert.equal(isReturnRefundProcessable({
    status: "RECEIVED", refundPaidAt: null, refundDraftAmount: "125.50"
  }), true);
});

test("rejects repeated processing after payment is recorded", () => {
  assert.equal(isReturnRefundProcessable({
    status: "REFUNDED", refundPaidAt: "2026-12-16T00:00:00.000Z", refundDraftAmount: "125.50"
  }), false);
  assert.equal(isReturnRefundProcessable({
    status: "RECEIVED", refundPaidAt: new Date(), refundDraftAmount: "125.50"
  }), false);
});

test("rejects returns that are not received or lack a positive draft", () => {
  for (const input of [
    { status: "APPROVED", refundPaidAt: null, refundDraftAmount: "10" },
    { status: "RECEIVED", refundPaidAt: null, refundDraftAmount: "0" },
    { status: "RECEIVED", refundPaidAt: null, refundDraftAmount: "-1" },
    { status: "RECEIVED", refundPaidAt: null, refundDraftAmount: "1.001" },
    { status: "RECEIVED", refundPaidAt: null, refundDraftAmount: null },
  ]) assert.equal(isReturnRefundProcessable(input), false);
});

test("previously refunded quantities cannot be requested again", () => {
  const orderItems = [{ id: "line-a", quantity: 3 }];
  const refunded = [{
    status: "REFUNDED",
    items: [{ orderItemId: "line-a", quantity: 2 }],
  }];
  assert.equal(validateReturnItemSelection(
    [{ orderItemId: "line-a", quantity: 2 }], orderItems, refunded
  ), null);
  assert.deepEqual(validateReturnItemSelection(
    [{ orderItemId: "line-a", quantity: 1 }], orderItems, refunded
  ), [{ orderItemId: "line-a", quantity: 1 }]);
});

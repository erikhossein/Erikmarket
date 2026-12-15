import test from "node:test";
import assert from "node:assert/strict";
import { calculateRemainingRefundBudget } from "../src/lib/refund-budget.mjs";

test("subtracts prior item and shipping refunds from their separate ceilings", () => {
  assert.deepEqual(calculateRemainingRefundBudget({
    paidCeiling: "110.00",
    alreadyRefunded: "45.50",
    orderShipping: "10.00",
    shippingAlreadyRefunded: "4.00",
  }), { remainingRefundable: "64.50", remainingShipping: "6.00" });
});

test("rejects prior refunds that exceed the paid or shipping ceiling", () => {
  assert.equal(calculateRemainingRefundBudget({
    paidCeiling: "100.00", alreadyRefunded: "100.01",
    orderShipping: "10.00", shippingAlreadyRefunded: "0",
  }), null);
  assert.equal(calculateRemainingRefundBudget({
    paidCeiling: "100.00", alreadyRefunded: "0",
    orderShipping: "10.00", shippingAlreadyRefunded: "10.01",
  }), null);
});

test("rejects malformed or negative budget amounts", () => {
  assert.equal(calculateRemainingRefundBudget({
    paidCeiling: "100.00", alreadyRefunded: "-1",
    orderShipping: "10.00", shippingAlreadyRefunded: "0",
  }), null);
  assert.equal(calculateRemainingRefundBudget({
    paidCeiling: "not-money", alreadyRefunded: "0",
    orderShipping: "10.00", shippingAlreadyRefunded: "0",
  }), null);
});

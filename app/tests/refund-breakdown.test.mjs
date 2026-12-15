import test from "node:test";
import assert from "node:assert/strict";
import { calculateRefundBreakdown } from "../src/lib/refund-breakdown.mjs";

test("excludes refunded shipping from seller refund liability", () => {
  assert.deepEqual(calculateRefundBreakdown({
    totalRefund: "50.00", shippingRefund: "5.00", orderSubtotal: "100.00", orderShipping: "10.00", totalSellerShare: "80.00",
  }), { itemRefund: "45.00", shippingRefund: "5.00", sellerRefund: "36.00" });
});

test("supports a full item refund without shipping refund", () => {
  assert.deepEqual(calculateRefundBreakdown({
    totalRefund: "100.00", shippingRefund: "0", orderSubtotal: "100.00", orderShipping: "10.00", totalSellerShare: "80.00",
  }), { itemRefund: "100.00", shippingRefund: "0.00", sellerRefund: "80.00" });
});

test("rejects shipping refund greater than total refund or shipping not grounded by order", () => {
  assert.equal(calculateRefundBreakdown({
    totalRefund: "10.00", shippingRefund: "11.00", orderSubtotal: "100.00", orderShipping: "10.00", totalSellerShare: "80.00",
  }), null);
  assert.equal(calculateRefundBreakdown({
    totalRefund: "111.00", shippingRefund: "10.00", orderSubtotal: "100.00", orderShipping: "10.00", totalSellerShare: "80.00",
  }), null);
  assert.equal(calculateRefundBreakdown({
    totalRefund: "50.00", shippingRefund: "11.00", orderSubtotal: "100.00", orderShipping: "10.00", totalSellerShare: "80.00",
  }), null);
});

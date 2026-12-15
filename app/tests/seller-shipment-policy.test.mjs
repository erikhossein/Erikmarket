import test from "node:test";
import assert from "node:assert/strict";
import {
  isAllowedSellerShipmentTransition,
  validateSellerShipmentInput,
} from "../src/lib/seller-shipment-policy.mjs";

test("accepts starting shipment preparation for a valid order", () => {
  assert.deepEqual(validateSellerShipmentInput({ orderId: "order-1", status: "PROCESSING" }), { ok: true });
});

test("accepts shipping only when carrier and tracking code are present", () => {
  assert.deepEqual(validateSellerShipmentInput({
    orderId: "order-1", status: "SHIPPED", shippingProvider: "پست", trackingCode: "TRK-123"
  }), { ok: true });
});

test("rejects missing order, unsupported status and oversized shipping fields", () => {
  assert.equal(validateSellerShipmentInput({ status: "PROCESSING" }).ok, false);
  assert.equal(validateSellerShipmentInput({ orderId: "order-1", status: "DELIVERED" }).ok, false);
  assert.equal(validateSellerShipmentInput({
    orderId: "order-1", status: "SHIPPED", shippingProvider: "x".repeat(101), trackingCode: "TRK-1"
  }).ok, false);
});

test("rejects shipped status without carrier or tracking code", () => {
  assert.equal(validateSellerShipmentInput({ orderId: "order-1", status: "SHIPPED", shippingProvider: "پست" }).ok, false);
  assert.equal(validateSellerShipmentInput({ orderId: "order-1", status: "SHIPPED", trackingCode: "TRK-1" }).ok, false);
});

test("allows only preparation start/retry and processing-to-shipped transitions", () => {
  assert.equal(isAllowedSellerShipmentTransition(null, "PROCESSING"), true);
  assert.equal(isAllowedSellerShipmentTransition("PROCESSING", "PROCESSING"), true);
  assert.equal(isAllowedSellerShipmentTransition("PROCESSING", "SHIPPED"), true);
});

test("rejects skipped, backward, duplicate shipped and unknown transitions", () => {
  for (const [current, next] of [
    [null, "SHIPPED"],
    ["SHIPPED", "PROCESSING"],
    ["SHIPPED", "SHIPPED"],
    ["PENDING", "SHIPPED"],
    ["PROCESSING", "DELIVERED"],
    ["CANCELLED", "PROCESSING"],
  ]) {
    assert.equal(isAllowedSellerShipmentTransition(current, next), false, String(current) + "->" + next);
  }
});

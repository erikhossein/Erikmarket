import test from "node:test";
import assert from "node:assert/strict";
import { blocksOrderCancellation, blocksOrderConfirmation } from "../src/lib/order-payment-guards.mjs";

test("allows cancellation when the only pending payment has no provider request", () => {
  assert.equal(blocksOrderCancellation([{ status: "PENDING", gateway: null }]), false);
});

test("blocks cancellation after a successful payment", () => {
  assert.equal(blocksOrderCancellation([{ status: "SUCCESS", gateway: "ZIBAL" }]), true);
});

test("blocks cancellation while a provider-backed payment is pending", () => {
  assert.equal(blocksOrderCancellation([{ status: "PENDING", gateway: "ZIBAL_REQUESTING" }]), true);
  assert.equal(blocksOrderCancellation([{ status: "PENDING", gateway: "ZIBAL" }]), true);
});

test("allows cancellation when all attempts are definitively failed", () => {
  assert.equal(blocksOrderCancellation([
    { status: "FAILED", gateway: "ZIBAL" },
    { status: "FAILED", gateway: null },
  ]), false);
});

test("blocks cancellation for malformed payment collections", () => {
  assert.equal(blocksOrderCancellation(null), true);
  assert.equal(blocksOrderCancellation({ status: "PENDING" }), true);
});


test("blocks order confirmation while a Zibal request is unresolved", () => {
  assert.equal(blocksOrderConfirmation([{ status: "PENDING", gateway: "ZIBAL_REQUESTING" }]), true);
  assert.equal(blocksOrderConfirmation([{ status: "PENDING", gateway: "ZIBAL" }]), true);
});

test("allows order confirmation for successful payments or non-provider payment flows", () => {
  assert.equal(blocksOrderConfirmation([{ status: "SUCCESS", gateway: "ZIBAL" }]), false);
  assert.equal(blocksOrderConfirmation([{ status: "PENDING", gateway: null }]), false);
  assert.equal(blocksOrderConfirmation([]), false);
});

test("blocks confirmation when a successful payment coexists with another unresolved provider attempt", () => {
  assert.equal(blocksOrderConfirmation([
    { status: "SUCCESS", gateway: "ZIBAL" },
    { status: "PENDING", gateway: "TOROBPAY" },
  ]), true);
});

test("blocks order confirmation when payment data is malformed", () => {
  assert.equal(blocksOrderConfirmation(null), true);
});

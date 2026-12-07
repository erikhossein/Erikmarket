import test from "node:test";
import assert from "node:assert/strict";
import { blocksOrderCancellation } from "../src/lib/order-payment-guards.mjs";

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

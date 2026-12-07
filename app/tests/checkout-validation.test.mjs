import test from "node:test";
import assert from "node:assert/strict";
import { isValidCheckoutCart } from "../src/lib/checkout-validation.mjs";

test("accepts a valid cart with one product", () => {
  assert.equal(isValidCheckoutCart([{ id: "product-1", quantity: 1 }]), true);
});

test("accepts the maximum allowed quantity", () => {
  assert.equal(isValidCheckoutCart([{ id: "product-1", quantity: 99 }]), true);
});

test("rejects empty or non-array carts", () => {
  assert.equal(isValidCheckoutCart([]), false);
  assert.equal(isValidCheckoutCart(null), false);
  assert.equal(isValidCheckoutCart({ id: "product-1", quantity: 1 }), false);
});

test("rejects missing, blank, or non-string product IDs", () => {
  assert.equal(isValidCheckoutCart([{ quantity: 1 }]), false);
  assert.equal(isValidCheckoutCart([{ id: "  ", quantity: 1 }]), false);
  assert.equal(isValidCheckoutCart([{ id: 12, quantity: 1 }]), false);
});

test("rejects invalid quantities", () => {
  for (const quantity of [0, -1, 1.5, 100, Number.MAX_SAFE_INTEGER + 1, "2", null]) {
    assert.equal(isValidCheckoutCart([{ id: "product-1", quantity }]), false);
  }
});

test("rejects malformed entries inside a cart", () => {
  assert.equal(isValidCheckoutCart([null]), false);
  assert.equal(isValidCheckoutCart(["product-1"]), false);
  assert.equal(isValidCheckoutCart([{ id: "product-1", quantity: 1 }, {}]), false);
});

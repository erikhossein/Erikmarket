import test from "node:test";
import assert from "node:assert/strict";
import { isValidCheckoutCart, parseCheckoutItems } from "../src/lib/checkout-validation.mjs";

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

test("normalizes product IDs and combines duplicate product quantities", () => {
  const quantities = parseCheckoutItems([
    { productId: " product-1 ", quantity: 2 },
    { productId: "product-1", quantity: 3 },
    { productId: "product-2", quantity: 1 },
  ]);

  assert.deepEqual([...quantities.entries()], [
    ["product-1", 5],
    ["product-2", 1],
  ]);
});

test("rejects duplicate product quantities above the per-product limit", () => {
  assert.equal(
    parseCheckoutItems([
      { productId: "product-1", quantity: 60 },
      { productId: "product-1", quantity: 40 },
    ]),
    null
  );
});

test("rejects malformed server checkout items", () => {
  for (const items of [
    null,
    [],
    [null],
    [[]],
    [{ productId: " ", quantity: 1 }],
    [{ productId: "product-1", quantity: 0 }],
    [{ productId: "product-1", quantity: 1.5 }],
    [{ productId: "product-1", quantity: 100 }],
    [{ productId: "product-1", quantity: "2" }],
  ]) {
    assert.equal(parseCheckoutItems(items), null);
  }
});

test("rejects carts with more than 100 entries", () => {
  const oversizedCart = Array.from({ length: 101 }, (_, index) => ({
    id: `product-${index}`,
    quantity: 1,
  }));
  assert.equal(isValidCheckoutCart(oversizedCart), false);
  assert.equal(
    parseCheckoutItems(oversizedCart.map(({ id, quantity }) => ({ productId: id, quantity }))),
    null
  );
});

test("rejects excessively long product identifiers", () => {
  assert.equal(isValidCheckoutCart([{ id: "x".repeat(129), quantity: 1 }]), false);
  assert.equal(parseCheckoutItems([{ productId: "x".repeat(129), quantity: 1 }]), null);
});

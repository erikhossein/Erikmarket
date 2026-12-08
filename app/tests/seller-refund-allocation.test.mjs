import test from "node:test";
import assert from "node:assert/strict";
import { allocateSellerRefund } from "../src/lib/seller-refund-allocation.mjs";

test("allocates a refund proportionally in exact cents", () => {
  assert.deepEqual(
    allocateSellerRefund("10.00", [
      { sellerId: "seller-b", amount: "30.00" },
      { sellerId: "seller-a", amount: "70.00" },
    ]),
    [
      { sellerId: "seller-a", amount: "7.00" },
      { sellerId: "seller-b", amount: "3.00" },
    ]
  );
});

test("caps seller deductions at their earned share", () => {
  assert.deepEqual(
    allocateSellerRefund("150.00", [{ sellerId: "seller-a", amount: "100.00" }]),
    [{ sellerId: "seller-a", amount: "100.00" }]
  );
});

test("distributes rounding remainder without losing cents", () => {
  assert.deepEqual(
    allocateSellerRefund("1.00", [
      { sellerId: "a", amount: "1.00" },
      { sellerId: "b", amount: "1.00" },
      { sellerId: "c", amount: "1.00" },
    ]),
    [
      { sellerId: "a", amount: "0.33" },
      { sellerId: "b", amount: "0.33" },
      { sellerId: "c", amount: "0.34" },
    ]
  );
});

test("ignores zero-value sellers and returns empty for zero seller earnings", () => {
  assert.deepEqual(
    allocateSellerRefund("5.00", [
      { sellerId: "zero", amount: "0.00" },
      { sellerId: "paid", amount: "2.00" },
    ]),
    [{ sellerId: "paid", amount: "2.00" }]
  );
  assert.deepEqual(
    allocateSellerRefund("5.00", [{ sellerId: "zero", amount: "0.00" }]),
    []
  );
});

test("rejects malformed or negative amounts", () => {
  assert.equal(allocateSellerRefund("-1.00", [{ sellerId: "a", amount: "2.00" }]), null);
  assert.equal(allocateSellerRefund("1.00", [{ sellerId: "", amount: "2.00" }]), null);
  assert.equal(allocateSellerRefund("1.00", [{ sellerId: "a", amount: "1.001" }]), null);
});

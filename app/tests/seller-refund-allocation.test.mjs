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
      { sellerId: "a", amount: "0.34" },
      { sellerId: "b", amount: "0.33" },
      { sellerId: "c", amount: "0.33" },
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


test("aggregates multiple order lines for the same seller", () => {
  assert.deepEqual(
    allocateSellerRefund("5.00", [
      { sellerId: "seller-a", amount: "2.00" },
      { sellerId: "seller-a", amount: "3.00" },
      { sellerId: "seller-b", amount: "5.00" },
    ]),
    [
      { sellerId: "seller-a", amount: "2.50" },
      { sellerId: "seller-b", amount: "2.50" },
    ]
  );
});

test("never allocates more than an individual seller earned share", () => {
  assert.deepEqual(
    allocateSellerRefund("0.01", [
      { sellerId: "a-large", amount: "100.00" },
      { sellerId: "z-small", amount: "0.01" },
    ]),
    [{ sellerId: "a-large", amount: "0.01" }]
  );
});

test("returns no seller ledger entries when the proportional seller share rounds to zero", () => {
  assert.deepEqual(allocateSellerRefund("0.00", [{ sellerId: "seller-a", amount: "10.00" }]), []);
});

test("rejects malformed or negative amounts", () => {
  assert.equal(allocateSellerRefund("-1.00", [{ sellerId: "a", amount: "2.00" }]), null);
  assert.equal(allocateSellerRefund("1.00", [{ sellerId: "", amount: "2.00" }]), null);
  assert.equal(allocateSellerRefund("1.00", [{ sellerId: "a", amount: "1.001" }]), null);
});

import { calculateIncrementalSellerShare } from "../src/lib/seller-refund-allocation.mjs";

test("allocates seller cents cumulatively across separate partial quantity refunds", () => {
  const first = calculateIncrementalSellerShare({
    sellerAmount: "0.01", purchasedQuantity: 2, previouslyRefundedQuantity: 0, currentQuantity: 1,
  });
  const second = calculateIncrementalSellerShare({
    sellerAmount: "0.01", purchasedQuantity: 2, previouslyRefundedQuantity: 1, currentQuantity: 1,
  });
  assert.equal(first, "0.01");
  assert.equal(second, "0.00");
  assert.equal(Number(first) + Number(second), 0.01);
});

test("cumulative seller share never exceeds the full earned line share", () => {
  for (const sellerAmount of ["0.01", "0.02", "1.01", "99.99"]) {
    for (let quantity = 1; quantity <= 9; quantity += 1) {
      let refunded = 0;
      let total = 0;
      for (let index = 0; index < quantity; index += 1) {
        const amount = calculateIncrementalSellerShare({
          sellerAmount, purchasedQuantity: quantity, previouslyRefundedQuantity: refunded, currentQuantity: 1,
        });
        assert.notEqual(amount, null);
        total += Math.round(Number(amount) * 100);
        refunded += 1;
      }
      assert.equal(total, Math.round(Number(sellerAmount) * 100));
    }
  }
});

test("rejects cumulative quantities beyond purchased quantity", () => {
  assert.equal(calculateIncrementalSellerShare({
    sellerAmount: "5.00", purchasedQuantity: 2, previouslyRefundedQuantity: 2, currentQuantity: 1,
  }), null);
});

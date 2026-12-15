import test from "node:test";
import assert from "node:assert/strict";
import {
  buildSellerOrderOwnershipWhere,
  buildSellerReturnOwnershipWhere,
} from "../src/lib/seller-ownership-scope.mjs";

test("seller order lists are always constrained to items owned by the authenticated seller", () => {
  assert.deepEqual(buildSellerOrderOwnershipWhere("seller-A"), {
    items: { some: { sellerId: "seller-A" } },
  });
});

test("seller order detail mutations combine order id with seller ownership", () => {
  assert.deepEqual(buildSellerOrderOwnershipWhere("seller-A", "order-1"), {
    id: "order-1",
    items: { some: { sellerId: "seller-A" } },
  });
});

test("seller return lists are always constrained through owned order items", () => {
  assert.deepEqual(buildSellerReturnOwnershipWhere("seller-A"), {
    items: { some: { orderItem: { sellerId: "seller-A" } } },
  });
});

test("seller return updates combine request id, allowed statuses and seller ownership", () => {
  assert.deepEqual(buildSellerReturnOwnershipWhere("seller-A", "return-1", ["PENDING", "APPROVED"]), {
    id: "return-1",
    status: { in: ["PENDING", "APPROVED"] },
    items: { some: { orderItem: { sellerId: "seller-A" } } },
  });
});

test("ownership query builders reject missing or unverified seller identifiers", () => {
  assert.throws(() => buildSellerOrderOwnershipWhere(""), /verified seller id/);
  assert.throws(() => buildSellerReturnOwnershipWhere(null), /verified seller id/);
});

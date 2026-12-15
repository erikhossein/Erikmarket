import test from "node:test";
import assert from "node:assert/strict";
import { projectSellerDirectoryRecord } from "../src/lib/seller-directory-view.mjs";

test("seller directory projection excludes bank and payout-sensitive fields", () => {
  const result = projectSellerDirectoryRecord({
    id: "seller-1", storeName: "Store", status: "APPROVED",
    bankAccountHolder: "Private Name", bankName: "Private Bank",
    shebaNumber: "IR000000000000000000000000",
    user: { id: "user-1", name: "Seller", email: "seller@example.test", passwordHash: "secret" },
    payouts: [{ amount: "1000" }],
    _count: { products: 2, orderItems: 3, payouts: 1 },
  });
  assert.equal(result.bankAccountHolder, undefined);
  assert.equal(result.bankName, undefined);
  assert.equal(result.shebaNumber, undefined);
  assert.equal(result.payouts, undefined);
  assert.equal(result.user.passwordHash, undefined);
  assert.deepEqual(result._count, { products: 2, orderItems: 3, payouts: 1 });
});

test("seller directory projection returns only explicitly allowed properties", () => {
  const result = projectSellerDirectoryRecord({ id: "s", commissionRate: "5", unknownPrivate: "x" });
  assert.deepEqual(result, { id: "s", commissionRate: "5" });
  assert.equal(projectSellerDirectoryRecord(null), null);
});

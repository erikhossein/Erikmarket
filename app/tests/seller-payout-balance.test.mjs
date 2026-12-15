import test from "node:test";
import assert from "node:assert/strict";
import { calculateSellerPayoutBalance } from "../src/lib/seller-payout-balance.mjs";

test("subtracts refunds, pending, approved and paid payouts exactly", () => {
  assert.deepEqual(calculateSellerPayoutBalance({
    earnedGross: "1000.00", refunds: "100.25",
    pending: "50.10", approved: "75.15", paid: "200.00",
  }), {
    earned: "899.75", pending: "50.10", approved: "75.15",
    paid: "200.00", reserved: "125.25", available: "574.50",
  });
});

test("pending and approved payouts reserve funds while rejected payouts are excluded by callers", () => {
  const balance = calculateSellerPayoutBalance({
    earnedGross: "500", refunds: "0", pending: "100",
    approved: "50", paid: "25",
  });
  assert.equal(balance.reserved, "150.00");
  assert.equal(balance.available, "325.00");
});

test("preserves negative balances instead of masking over-refunds", () => {
  const balance = calculateSellerPayoutBalance({
    earnedGross: "20", refunds: "25", pending: "0",
    approved: "0", paid: "0",
  });
  assert.equal(balance.earned, "-5.00");
  assert.equal(balance.available, "-5.00");
});

test("does not use floating point arithmetic for minor currency units", () => {
  const balance = calculateSellerPayoutBalance({
    earnedGross: "0.30", refunds: "0.10", pending: "0.10",
    approved: "0.05", paid: "0.05",
  });
  assert.equal(balance.earned, "0.20");
  assert.equal(balance.available, "0.00");
});

test("rejects malformed or negative ledger inputs", () => {
  for (const input of [
    { earnedGross: "1.001", refunds: "0", pending: "0", approved: "0", paid: "0" },
    { earnedGross: "1", refunds: "-1", pending: "0", approved: "0", paid: "0" },
    { earnedGross: "NaN", refunds: "0", pending: "0", approved: "0", paid: "0" },
  ]) assert.equal(calculateSellerPayoutBalance(input), null);
});

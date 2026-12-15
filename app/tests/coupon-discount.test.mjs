import test from "node:test";
import assert from "node:assert/strict";
import { calculateCouponDiscountCents, isCouponAvailable, normalizeCouponCode } from "../src/lib/coupon-discount.mjs";

test("normalizes coupon codes and treats blank input as no coupon", () => {
  assert.equal(normalizeCouponCode("  spring_25 "), "SPRING_25");
  assert.equal(normalizeCouponCode(""), null);
  assert.equal(normalizeCouponCode(undefined), null);
});

test("rejects malformed coupon codes", () => {
  for (const value of ["ab", "bad code", "A".repeat(41), 123, {}, null]) {
    assert.equal(normalizeCouponCode(value), null);
  }
});

test("calculates percentage discounts with exact minor-unit half-up rounding", () => {
  assert.equal(calculateCouponDiscountCents({
    subtotalCents: "1001", type: "PERCENTAGE", valueCents: "1250",
  }), "125");
  assert.equal(calculateCouponDiscountCents({
    subtotalCents: "5", type: "PERCENTAGE", valueCents: "1000",
  }), "1");
});

test("caps fixed discounts at the order subtotal", () => {
  assert.equal(calculateCouponDiscountCents({
    subtotalCents: "5000", type: "FIXED", valueCents: "2500",
  }), "2500");
  assert.equal(calculateCouponDiscountCents({
    subtotalCents: "5000", type: "FIXED", valueCents: "9000",
  }), "5000");
});

test("rejects invalid discount types, rates, and money inputs", () => {
  assert.equal(calculateCouponDiscountCents({ subtotalCents: "100", type: "PERCENTAGE", valueCents: "10001" }), null);
  assert.equal(calculateCouponDiscountCents({ subtotalCents: "100", type: "UNKNOWN", valueCents: "10" }), null);
  assert.equal(calculateCouponDiscountCents({ subtotalCents: "0", type: "FIXED", valueCents: "10" }), null);
  assert.equal(calculateCouponDiscountCents({ subtotalCents: "-1", type: "FIXED", valueCents: "10" }), null);
  assert.equal(calculateCouponDiscountCents({ subtotalCents: "1.5", type: "FIXED", valueCents: "10" }), null);
});

test("checks coupon activation dates and usage limits", () => {
  const now = new Date("2026-12-16T12:00:00.000Z");
  const base = {
    isActive: true,
    usedCount: 2,
    usageLimit: 3,
    startsAt: new Date("2026-12-01T00:00:00.000Z"),
    expiresAt: new Date("2026-12-31T23:59:59.000Z"),
  };
  assert.equal(isCouponAvailable(base, now), true);
  assert.equal(isCouponAvailable({ ...base, isActive: false }, now), false);
  assert.equal(isCouponAvailable({ ...base, startsAt: new Date("2026-12-17T00:00:00.000Z") }, now), false);
  assert.equal(isCouponAvailable({ ...base, expiresAt: new Date("2026-12-15T23:59:59.000Z") }, now), false);
  assert.equal(isCouponAvailable({ ...base, usedCount: 3 }, now), false);
  assert.equal(isCouponAvailable({ ...base, usageLimit: null, usedCount: 100 }, now), true);
  assert.equal(isCouponAvailable({ ...base, usedCount: -1 }, now), false);
});

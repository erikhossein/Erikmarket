function toCents(value) {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const text = String(value).trim();
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  return BigInt(whole) * 100n + BigInt((fraction + "00").slice(0, 2));
}

function fromCents(value) {
  return `${value / 100n}.${String(value % 100n).padStart(2, "0")}`;
}

export function allocateSellerRefund(refundAmount, sellerAmounts) {
  const refundCents = toCents(refundAmount);
  if (refundCents === null || refundCents < 0n || !Array.isArray(sellerAmounts)) return null;
  if (refundCents === 0n) return [];

  // Aggregate multiple order lines belonging to the same seller before allocation.
  const totals = new Map();
  for (const item of sellerAmounts) {
    if (!item || typeof item.sellerId !== "string" || !item.sellerId.trim()) return null;
    const cents = toCents(item.amount);
    if (cents === null) return null;
    if (cents > 0n) totals.set(item.sellerId, (totals.get(item.sellerId) ?? 0n) + cents);
  }

  const normalized = Array.from(totals, ([sellerId, cents]) => ({ sellerId, cents }))
    .sort((a, b) => a.sellerId.localeCompare(b.sellerId));
  const totalSellerCents = normalized.reduce((sum, item) => sum + item.cents, 0n);
  if (totalSellerCents === 0n) return [];

  const targetCents = refundCents < totalSellerCents ? refundCents : totalSellerCents;
  let allocated = 0n;
  const shares = normalized.map((item) => {
    const numerator = targetCents * item.cents;
    const base = numerator / totalSellerCents;
    allocated += base;
    return {
      sellerId: item.sellerId,
      cents: base,
      remainder: numerator % totalSellerCents,
      cap: item.cents,
    };
  });

  // Largest-remainder rounding preserves the exact total without assigning
  // more than a seller's earned share.
  let remainderCents = targetCents - allocated;
  const ranked = [...shares].sort((a, b) =>
    a.remainder === b.remainder
      ? a.sellerId.localeCompare(b.sellerId)
      : a.remainder > b.remainder ? -1 : 1
  );
  for (const share of ranked) {
    if (remainderCents === 0n) break;
    if (share.cents < share.cap) {
      share.cents += 1n;
      remainderCents -= 1n;
    }
  }
  if (remainderCents !== 0n) return null;

  return shares
    .filter((item) => item.cents > 0n)
    .map((item) => ({ sellerId: item.sellerId, amount: fromCents(item.cents) }));
}

export function calculateIncrementalSellerShare({ sellerAmount, purchasedQuantity, previouslyRefundedQuantity, currentQuantity }) {
  const cents = toCents(sellerAmount);
  if (cents === null || !Number.isSafeInteger(purchasedQuantity) || purchasedQuantity < 1 ||
      !Number.isSafeInteger(previouslyRefundedQuantity) || previouslyRefundedQuantity < 0 ||
      !Number.isSafeInteger(currentQuantity) || currentQuantity < 1 ||
      previouslyRefundedQuantity + currentQuantity > purchasedQuantity) return null;
  const roundRatio = (quantity) => (cents * BigInt(quantity) * 2n + BigInt(purchasedQuantity)) /
    (2n * BigInt(purchasedQuantity));
  const before = roundRatio(previouslyRefundedQuantity);
  const after = roundRatio(previouslyRefundedQuantity + currentQuantity);
  return fromCents(after - before);
}

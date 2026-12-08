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
  if (refundCents === null || refundCents <= 0n || !Array.isArray(sellerAmounts)) return null;

  const normalized = [];
  for (const item of sellerAmounts) {
    if (!item || typeof item.sellerId !== "string" || !item.sellerId.trim()) return null;
    const cents = toCents(item.amount);
    if (cents === null) return null;
    if (cents > 0n) normalized.push({ sellerId: item.sellerId, cents });
  }
  normalized.sort((a, b) => a.sellerId.localeCompare(b.sellerId));
  const totalSellerCents = normalized.reduce((sum, item) => sum + item.cents, 0n);
  if (totalSellerCents === 0n) return [];

  const targetCents = refundCents < totalSellerCents ? refundCents : totalSellerCents;
  let allocated = 0n;
  return normalized.map((item, index) => {
    const cents = index === normalized.length - 1
      ? targetCents - allocated
      : targetCents * item.cents / totalSellerCents;
    allocated += cents;
    return { sellerId: item.sellerId, amount: fromCents(cents) };
  }).filter((item) => item.amount !== "0.00");
}

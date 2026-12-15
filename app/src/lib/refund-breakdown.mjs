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

export function calculateRefundBreakdown({ totalRefund, shippingRefund, orderSubtotal, orderShipping, totalSellerShare }) {
  const total = toCents(totalRefund);
  const shipping = toCents(shippingRefund);
  const subtotal = toCents(orderSubtotal);
  const shippingCeiling = toCents(orderShipping);
  const sellerShare = toCents(totalSellerShare);
  if ([total, shipping, subtotal, shippingCeiling, sellerShare].some((value) => value === null)) return null;
  if (total < 0n || shipping < 0n || shipping > total || subtotal <= 0n || shippingCeiling < 0n || total > subtotal + shippingCeiling || shipping > shippingCeiling || sellerShare < 0n) return null;
  const itemRefund = total - shipping;
  if (itemRefund > subtotal) return null;
  if (sellerShare > subtotal) return null;
  // Round the proportional seller liability to the nearest minor currency unit.
  const numerator = itemRefund * sellerShare;
  const sellerRefund = (numerator + subtotal / 2n) / subtotal;
  return {
    itemRefund: fromCents(itemRefund),
    shippingRefund: fromCents(shipping),
    sellerRefund: fromCents(sellerRefund > sellerShare ? sellerShare : sellerRefund),
  };
}

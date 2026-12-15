function toCents(value) {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const text = String(value).trim();
  if (!/^\\d{1,10}(?:\\.\\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  return BigInt(whole) * 100n + BigInt((fraction + "00").slice(0, 2));
}
function fromCents(value) {
  return `${value / 100n}.${String(value % 100n).padStart(2, "0")}`;
}
export function calculateRemainingRefundBudget({ paidCeiling, alreadyRefunded, orderShipping, shippingAlreadyRefunded }) {
  const values = [paidCeiling, alreadyRefunded, orderShipping, shippingAlreadyRefunded].map(toCents);
  if (values.some((value) => value === null)) return null;
  const [paid, refunded, shipping, shippingRefunded] = values;
  if (refunded < 0n || shippingRefunded < 0n || paid < 0n || shipping < 0n ||
      refunded > paid || shippingRefunded > shipping) return null;
  return {
    remainingRefundable: fromCents(paid - refunded),
    remainingShipping: fromCents(shipping - shippingRefunded),
  };
}

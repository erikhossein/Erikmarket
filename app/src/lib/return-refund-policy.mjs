export function isReturnRefundProcessable({ status, refundPaidAt, refundDraftAmount }) {
  if (status !== "RECEIVED" || refundPaidAt != null) return false;
  if (typeof refundDraftAmount !== "string" && typeof refundDraftAmount !== "number") return false;
  const raw = String(refundDraftAmount).trim();
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(raw)) return false;
  const [whole, fraction = ""] = raw.split(".");
  const cents = BigInt(whole) * 100n + BigInt((fraction + "00").slice(0, 2));
  return cents > 0n;
}

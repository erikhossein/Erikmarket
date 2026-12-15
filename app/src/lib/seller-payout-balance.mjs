function toCents(value) {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const raw = String(value).trim();
  if (!/^-?\d{1,12}(?:\.\d{1,2})?$/.test(raw)) return null;
  const negative = raw.startsWith("-");
  const unsigned = negative ? raw.slice(1) : raw;
  const [whole, fraction = ""] = unsigned.split(".");
  const cents = BigInt(whole) * 100n + BigInt((fraction + "00").slice(0, 2));
  return negative ? -cents : cents;
}

function fromCents(value) {
  const sign = value < 0n ? "-" : "";
  const absolute = value < 0n ? -value : value;
  return sign + absolute / 100n + "." + String(absolute % 100n).padStart(2, "0");
}

/**
 * Shared seller ledger calculation. Pending and approved payouts reserve funds;
 * paid payouts are deducted permanently; rejected payouts must not be supplied.
 */
export function calculateSellerPayoutBalance({
  earnedGross,
  refunds,
  pending,
  approved,
  paid,
}) {
  const values = [earnedGross, refunds, pending, approved, paid].map(toCents);
  if (values.some((value) => value === null || value < 0n)) return null;

  const [gross, refunded, pendingCents, approvedCents, paidCents] = values;
  const earned = gross - refunded;
  const reserved = pendingCents + approvedCents;
  const available = earned - reserved - paidCents;

  return {
    earned: fromCents(earned),
    pending: fromCents(pendingCents),
    approved: fromCents(approvedCents),
    paid: fromCents(paidCents),
    reserved: fromCents(reserved),
    available: fromCents(available),
  };
}

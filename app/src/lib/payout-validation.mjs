export function normalizeTransferReference(value) {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  if (normalized.length < 3 || normalized.length > 120) return null;
  return normalized;
}

export function normalizePayoutAmount(value) {
  if (typeof value !== "string" && typeof value !== "number") return null;
  if (typeof value === "number" && !Number.isFinite(value)) return null;

  const raw = String(value).trim();
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(raw)) return null;

  const [whole, fraction = ""] = raw.split(".");
  const cents = BigInt(whole) * 100n + BigInt((fraction + "00").slice(0, 2));
  if (cents <= 0n || cents > 999999999999n) return null;

  return `${whole}.${(fraction + "00").slice(0, 2)}`;
}

export function isPayoutAmountWithinAvailable(amount, available) {
  const toCents = (value) => {
    if (typeof value !== "string" && typeof value !== "number") return null;
    const raw = String(value).trim();
    if (!/^-?\\d{1,16}(?:\\.\\d{1,2})?$/.test(raw)) return null;
    const negative = raw.startsWith("-");
    const unsigned = negative ? raw.slice(1) : raw;
    const [whole, fraction = ""] = unsigned.split(".");
    const cents = BigInt(whole) * 100n + BigInt((fraction + "00").slice(0, 2));
    return negative ? -cents : cents;
  };
  const requestedCents = toCents(amount);
  const availableCents = toCents(available);
  return requestedCents !== null && availableCents !== null &&
    requestedCents > 0n && requestedCents <= availableCents;
}

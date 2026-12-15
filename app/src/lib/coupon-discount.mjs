const COUPON_CODE_PATTERN = /^[A-Z0-9_-]{3,40}$/;

export function normalizeCouponCode(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  if (!code) return null;
  return COUPON_CODE_PATTERN.test(code) ? code : null;
}

function parseCents(value) {
  const text = typeof value === "string" ? value : String(value);
  if (!/^\\d+$/.test(text)) return null;
  try {
    return BigInt(text);
  } catch {
    return null;
  }
}

export function calculateCouponDiscountCents({ subtotalCents, type, valueCents }) {
  const subtotal = parseCents(subtotalCents);
  const value = parseCents(valueCents);
  if (subtotal === null || value === null || subtotal <= 0n || value <= 0n) return null;

  if (type === "FIXED") {
    return (value > subtotal ? subtotal : value).toString();
  }
  if (type !== "PERCENTAGE" || value > 10_000n) return null;

  // valueCents represents percentage points in hundredths (e.g. 12.50% = 1250).
  // Round half up to the nearest minor currency unit without floating point.
  const rounded = (subtotal * value + 5_000n) / 10_000n;
  return (rounded > subtotal ? subtotal : rounded).toString();
}

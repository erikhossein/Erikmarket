export function normalizeCheckoutToken(value) {
  if (typeof value !== "string") return null;
  const token = value.trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)
    ? token.toLowerCase()
    : null;
}

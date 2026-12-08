export function normalizeTransferReference(value) {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  if (normalized.length < 3 || normalized.length > 120) return null;
  return normalized;
}

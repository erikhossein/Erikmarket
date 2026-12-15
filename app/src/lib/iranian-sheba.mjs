export function normalizeIranianSheba(value) {
  if (typeof value !== "string") return null;
  const sheba = value.replace(/[\s-]/g, "").toUpperCase();
  if (!/^IR\d{24}$/.test(sheba)) return null;

  const rearranged = sheba.slice(4) + "1827" + sheba.slice(2, 4);
  let remainder = 0;
  for (const digit of rearranged) {
    remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder === 1 ? sheba : null;
}

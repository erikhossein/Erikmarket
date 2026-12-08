export function isValidCheckoutCart(cart) {
  return (
    Array.isArray(cart) &&
    cart.length > 0 &&
    cart.length <= 100 &&
    cart.every(
      (item) =>
        item !== null &&
        typeof item === "object" &&
        typeof item.id === "string" &&
        item.id.trim().length > 0 &&
        item.id.length <= 128 &&
        Number.isSafeInteger(item.quantity) &&
        item.quantity >= 1 &&
        item.quantity <= 99
    )
  );
}

export function parseCheckoutItems(items) {
  if (!Array.isArray(items) || items.length === 0 || items.length > 100) return null;

  const quantities = new Map();
  for (const item of items) {
    if (
      item === null ||
      typeof item !== "object" ||
      Array.isArray(item) ||
      typeof item.productId !== "string" ||
      item.productId.trim().length === 0 ||
      item.productId.length > 128 ||
      !Number.isSafeInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 99
    ) {
      return null;
    }

    const productId = item.productId.trim();
    const total = (quantities.get(productId) ?? 0) + item.quantity;
    if (!Number.isSafeInteger(total) || total > 99) return null;
    quantities.set(productId, total);
  }

  return quantities;
}

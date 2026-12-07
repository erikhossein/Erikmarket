export function isValidCheckoutCart(cart) {
  return (
    Array.isArray(cart) &&
    cart.length > 0 &&
    cart.every(
      (item) =>
        item !== null &&
        typeof item === "object" &&
        typeof item.id === "string" &&
        item.id.trim().length > 0 &&
        Number.isSafeInteger(item.quantity) &&
        item.quantity >= 1 &&
        item.quantity <= 99
    )
  );
}

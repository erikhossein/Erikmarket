const allowedReasons = new Set(["DAMAGED", "WRONG_ITEM", "NOT_AS_DESCRIBED", "OTHER"]);

export function validateReturnRequestInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  const description = typeof input.description === "string" ? input.description.trim() : "";
  if (!allowedReasons.has(reason) || description.length > 1000) return null;
  return { reason, description: description || null };
}

export function canRequestReturn(order, existingRequests = []) {
  if (!order || order.status !== "DELIVERED") return false;
  if (!Array.isArray(order.payments) ||
      !order.payments.some((payment) => payment && payment.status === "SUCCESS")) return false;
  if (!Array.isArray(existingRequests)) return false;

  // Active requests block another submission. Rejected/refunded requests allow
  // a new request only for quantities that have not already been refunded.
  if (!existingRequests.every((request) => request && ["REJECTED", "REFUNDED"].includes(request.status))) return false;
  if (!Array.isArray(order.items)) return false;
  const refunded = new Map();
  for (const request of existingRequests) {
    if (request.status !== "REFUNDED") continue;
    if (!Array.isArray(request.items) || request.items.length === 0) return false;
    for (const item of request.items) {
      if (!item || typeof item.orderItemId !== "string" || !Number.isSafeInteger(item.quantity) || item.quantity < 1) return false;
      refunded.set(item.orderItemId, (refunded.get(item.orderItemId) ?? 0) + item.quantity);
    }
  }
  return order.items.some((item) => item && typeof item.id === "string" &&
    Number.isSafeInteger(item.quantity) && item.quantity > (refunded.get(item.id) ?? 0));
}

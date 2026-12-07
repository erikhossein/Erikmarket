const allowedReasons = new Set(["DAMAGED", "WRONG_ITEM", "NOT_AS_DESCRIBED", "OTHER"]);

export function validateReturnRequestInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  const description = typeof input.description === "string" ? input.description.trim() : "";
  if (!allowedReasons.has(reason)) return null;
  if (description.length > 1000) return null;
  return { reason, description: description || null };
}

export function canRequestReturn(order, existingRequests = []) {
  if (!order || order.status !== "DELIVERED") return false;
  if (!Array.isArray(order.payments) || !order.payments.some((p) => p.status === "SUCCESS")) return false;
  return !existingRequests.some((request) => ["PENDING", "APPROVED", "RECEIVED"].includes(request.status));
}

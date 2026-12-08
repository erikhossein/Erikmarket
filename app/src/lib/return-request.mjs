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

  // A rejected request may be resubmitted. Any other or unknown state fails closed.
  return existingRequests.every((request) => request && request.status === "REJECTED");
}

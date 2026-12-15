export function getTorobPayVerificationDecision(verified, expectedAmountRial, expectedOrderId) {
  if (!verified || typeof verified !== "object" || verified.successful !== true ||
      !Number.isSafeInteger(expectedAmountRial) || expectedAmountRial <= 0 ||
      typeof expectedOrderId !== "string" || !expectedOrderId) return "REVIEW";
  const response = verified.response && typeof verified.response === "object" ? verified.response : {};
  // Never settle based on a provider success flag alone: both identifiers must match.
  if (response.transactionId === undefined || String(response.transactionId) !== expectedOrderId) return "REVIEW";
  if (response.amount === undefined) return "REVIEW";
  const amount = Number(response.amount);
  if (!Number.isSafeInteger(amount) || amount !== expectedAmountRial) return "REVIEW";
  return "SETTLE";
}

export function getTorobPaySettlementDecision(settled, expectedTransactionId) {
  if (!settled || typeof settled !== "object" || settled.successful !== true) return "REVIEW";
  const transactionId = settled.response?.transactionId;
  if ((typeof transactionId !== "string" && typeof transactionId !== "number") ||
      !String(transactionId).trim() || String(transactionId).trim().length > 128 ||
      typeof expectedTransactionId !== "string" || !expectedTransactionId ||
      String(transactionId) !== expectedTransactionId) return "REVIEW";
  return "SETTLE";
}

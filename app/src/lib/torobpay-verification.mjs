export function getTorobPayVerificationDecision(verified, expectedAmountRial, expectedOrderId) {
  if (!verified || typeof verified !== "object" || verified.successful !== true ||
      !Number.isSafeInteger(expectedAmountRial) || expectedAmountRial <= 0 ||
      typeof expectedOrderId !== "string" || !expectedOrderId) return "REVIEW";
  const response = verified.response && typeof verified.response === "object" ? verified.response : {};
  if (response.transactionId !== undefined && String(response.transactionId) !== expectedOrderId) return "REVIEW";
  if (response.amount !== undefined) {
    const amount = Number(response.amount);
    if (!Number.isSafeInteger(amount) || amount !== expectedAmountRial) return "REVIEW";
  }
  return "SETTLE";
}

export function getTorobPaySettlementDecision(settled) {
  if (!settled || typeof settled !== "object" || settled.successful !== true) return "REVIEW";
  const transactionId = settled.response?.transactionId;
  if (transactionId !== undefined && String(transactionId).trim().length > 128) return "REVIEW";
  return "SETTLE";
}

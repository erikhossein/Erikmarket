/**
 * Classifies Zibal verification responses without trusting callback query parameters.
 * Unknown/ambiguous results must be reviewed, never treated as a failed payment.
 */
export function getZibalVerificationDecision(verified, expectedAmountRial, expectedOrderId) {
  if (verified?.result === 202) return "FAILED";
  if (verified?.result === 100) {
    const amountsAreValid =
      Number.isSafeInteger(expectedAmountRial) &&
      expectedAmountRial > 0 &&
      Number.isSafeInteger(verified.amount) &&
      verified.amount > 0;
    const orderIdentityMatches =
      typeof expectedOrderId === "string" &&
      expectedOrderId.length > 0 &&
      typeof verified.orderId === "string" &&
      verified.orderId === expectedOrderId;
    return amountsAreValid && verified.amount === expectedAmountRial && orderIdentityMatches
      ? "SETTLE"
      : "REVIEW";
  }
  // 201 means already verified; its verify response does not reliably include amount details.
  return "REVIEW";
}

/**
 * Resolves result 201 using the separate inquiry endpoint.
 * Only a verified payment with the exact order identity and rial amount can settle.
 */
export function getZibalInquiryDecision(inquiry, expectedAmountRial, expectedOrderId) {
  if (inquiry?.result !== 100) return "REVIEW";

  if ([3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].includes(inquiry.status)) {
    return "FAILED";
  }

  const amountsAreValid =
    Number.isSafeInteger(expectedAmountRial) &&
    expectedAmountRial > 0 &&
    Number.isSafeInteger(inquiry.amount) &&
    inquiry.amount > 0;
  const orderIdentityMatches =
    typeof expectedOrderId === "string" &&
    expectedOrderId.length > 0 &&
    typeof inquiry.orderId === "string" &&
    inquiry.orderId === expectedOrderId;

  return inquiry.status === 1 &&
    amountsAreValid &&
    inquiry.amount === expectedAmountRial &&
    orderIdentityMatches
    ? "SETTLE"
    : "REVIEW";
}

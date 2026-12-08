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
  // 201 means already verified and does not reliably include amount details.
  // Other provider errors are also ambiguous from the shop's perspective.
  return "REVIEW";
}

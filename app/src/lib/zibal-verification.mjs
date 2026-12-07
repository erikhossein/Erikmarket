/**
 * Classifies Zibal verification responses without trusting callback query parameters.
 * Unknown/ambiguous results must be reviewed, never treated as a failed payment.
 */
export function getZibalVerificationDecision(verified, expectedAmountRial) {
  if (verified?.result === 202) return "FAILED";
  if (verified?.result === 100) {
    const amountsAreValid =
      Number.isSafeInteger(expectedAmountRial) &&
      expectedAmountRial > 0 &&
      Number.isSafeInteger(verified.amount) &&
      verified.amount > 0;
    return amountsAreValid && verified.amount === expectedAmountRial ? "SETTLE" : "REVIEW";
  }
  // 201 means already verified and does not reliably include amount details.
  // Other provider errors are also ambiguous from the shop's perspective.
  return "REVIEW";
}

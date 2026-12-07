export type ZibalVerificationDecision = "SETTLE" | "FAILED" | "REVIEW";

export function getZibalVerificationDecision(
  verified: { result?: number; amount?: number } | null | undefined,
  expectedAmountRial: number
): ZibalVerificationDecision;

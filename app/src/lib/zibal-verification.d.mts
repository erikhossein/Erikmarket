export type ZibalVerificationDecision = "SETTLE" | "FAILED" | "REVIEW";

export function getZibalVerificationDecision(
  verified: { result?: number; amount?: number; orderId?: string } | null | undefined,
  expectedAmountRial: number,
  expectedOrderId: string
): ZibalVerificationDecision;

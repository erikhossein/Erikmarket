export type TorobPayDecision = "SETTLE" | "REVIEW";

export function getTorobPayVerificationDecision(
  verified: { successful?: boolean; response?: { transactionId?: string | number; amount?: string | number } } | null | undefined,
  expectedAmountRial: number,
  expectedOrderId: string
): TorobPayDecision;

export function getTorobPaySettlementDecision(
  settled: { successful?: boolean; response?: { transactionId?: string | number } } | null | undefined
): TorobPayDecision;

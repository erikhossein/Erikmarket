export type PaymentRetryReason =
  | "ORDER_NOT_PAYABLE"
  | "NO_PAYMENT_ATTEMPT"
  | "ALREADY_PAID"
  | "ATTEMPT_PENDING"
  | "LATEST_ATTEMPT_NOT_FAILED"
  | "RETRY_ALLOWED";

export function getPaymentRetryState(
  orderStatus: string,
  payments: Array<{ status: string; createdAt?: string | Date | number }>
): { eligible: boolean; reason: PaymentRetryReason };

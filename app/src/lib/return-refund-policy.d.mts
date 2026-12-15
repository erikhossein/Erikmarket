export interface ReturnRefundProcessabilityInput {
  status: string;
  refundPaidAt: Date | string | null;
  refundDraftAmount: string | number | null;
}

export function isReturnRefundProcessable(input: ReturnRefundProcessabilityInput): boolean;

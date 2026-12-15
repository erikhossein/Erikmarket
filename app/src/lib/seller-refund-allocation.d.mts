export function allocateSellerRefund(
  refundAmount: string | number,
  sellerAmounts: Array<{ sellerId: string; amount: string | number }>
): Array<{ sellerId: string; amount: string }> | null;

export function calculateIncrementalSellerShare(input: {
  sellerAmount: string | number;
  purchasedQuantity: number;
  previouslyRefundedQuantity: number;
  currentQuantity: number;
}): string | null;

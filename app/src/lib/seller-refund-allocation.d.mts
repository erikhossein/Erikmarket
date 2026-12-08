export function allocateSellerRefund(
  refundAmount: string | number,
  sellerAmounts: Array<{ sellerId: string; amount: string | number }>
): Array<{ sellerId: string; amount: string }> | null;

export function blocksOrderCancellation(
  payments: Array<{ status: string; gateway?: string | null }>
): boolean;
export function blocksOrderConfirmation(
  payments: Array<{ status: string; gateway?: string | null }>
): boolean;

export function buildSellerOrderOwnershipWhere(sellerId: string, orderId?: string): {
  id?: string;
  items: { some: { sellerId: string } };
};

export function buildSellerReturnOwnershipWhere(
  sellerId: string,
  returnRequestId?: string,
  statuses?: string[],
): {
  id?: string;
  status?: { in: string[] };
  items: { some: { orderItem: { sellerId: string } } };
};

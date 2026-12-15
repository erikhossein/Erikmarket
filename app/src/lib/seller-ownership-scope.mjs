export function buildSellerOrderOwnershipWhere(sellerId, orderId) {
  if (typeof sellerId !== "string" || !sellerId.trim()) {
    throw new TypeError("A verified seller id is required");
  }
  return {
    ...(typeof orderId === "string" && orderId ? { id: orderId } : {}),
    items: { some: { sellerId } },
  };
}

export function buildSellerReturnOwnershipWhere(sellerId, returnRequestId, statuses) {
  if (typeof sellerId !== "string" || !sellerId.trim()) {
    throw new TypeError("A verified seller id is required");
  }
  return {
    ...(typeof returnRequestId === "string" && returnRequestId ? { id: returnRequestId } : {}),
    ...(Array.isArray(statuses) && statuses.length ? { status: { in: statuses } } : {}),
    items: { some: { orderItem: { sellerId } } },
  };
}

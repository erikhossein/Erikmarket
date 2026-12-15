export function validateReturnItemSelection(input, orderItems, existingRequests = []) {
  if (!Array.isArray(input) || input.length < 1 || input.length > 100 || !Array.isArray(orderItems) || !Array.isArray(existingRequests)) return null;
  const available = new Map();
  for (const item of orderItems) {
    if (!item || typeof item.id !== "string" || !Number.isSafeInteger(item.quantity) || item.quantity < 1) return null;
    available.set(item.id, item.quantity);
  }
  const alreadyRequested = new Map();
  for (const request of existingRequests) {
    if (!request) return null;
    if (request.status === "REJECTED") continue;
    if (!Array.isArray(request.items)) return null;
    for (const item of request.items) {
      if (!item || typeof item.orderItemId !== "string" || !Number.isSafeInteger(item.quantity) || item.quantity < 1) return null;
      const cumulative = (alreadyRequested.get(item.orderItemId) ?? 0) + item.quantity;
      if (!Number.isSafeInteger(cumulative)) return null;
      alreadyRequested.set(item.orderItemId, cumulative);
    }
  }
  const selected = new Map();
  for (const entry of input) {
    if (!entry || typeof entry.orderItemId !== "string" || !Number.isSafeInteger(entry.quantity) || entry.quantity < 1) return null;
    if (selected.has(entry.orderItemId) || !available.has(entry.orderItemId)) return null;
    const remaining = available.get(entry.orderItemId) - (alreadyRequested.get(entry.orderItemId) ?? 0);
    if (entry.quantity > remaining) return null;
    selected.set(entry.orderItemId, entry.quantity);
  }
  return Array.from(selected, ([orderItemId, quantity]) => ({ orderItemId, quantity }));
}

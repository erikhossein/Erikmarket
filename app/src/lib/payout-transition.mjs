const ALLOWED_PAYOUT_TRANSITIONS = new Set([
  "PENDING->APPROVED",
  "PENDING->REJECTED",
  "APPROVED->PAID",
]);

export function isAllowedPayoutTransition(currentStatus, nextStatus) {
  if (typeof currentStatus !== "string" || typeof nextStatus !== "string") return false;
  return ALLOWED_PAYOUT_TRANSITIONS.has(`${currentStatus}->${nextStatus}`);
}

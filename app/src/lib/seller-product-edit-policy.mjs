export function sellerProductEditMode(status) {
  if (status === "APPROVED") return "REVISION";
  if (status === "PENDING_REVIEW" || status === "ARCHIVED") return "LOCKED";
  return "RESUBMIT";
}

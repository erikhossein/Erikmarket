import { normalizeTransferReference } from "./payout-validation.mjs";

const PAYOUT_ACTION_STATUSES = new Set(["APPROVED", "PAID", "REJECTED"]);

export function validateAdminPayoutUpdate(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, code: "INVALID_INPUT" };
  }

  const payoutId = typeof input.payoutId === "string" ? input.payoutId.trim() : "";
  const status = typeof input.status === "string" ? input.status : "";
  const reason = typeof input.reason === "string" ? input.reason.trim().slice(0, 1000) : "";
  const transferReference = normalizeTransferReference(input.transferReference);

  if (!payoutId || !PAYOUT_ACTION_STATUSES.has(status)) {
    return { ok: false, code: "INVALID_INPUT" };
  }
  if (status === "REJECTED" && !reason) {
    return { ok: false, code: "REASON_REQUIRED" };
  }
  if (status === "PAID" && !transferReference) {
    return { ok: false, code: "TRANSFER_REFERENCE_REQUIRED" };
  }

  return { ok: true, payoutId, status, reason, transferReference };
}

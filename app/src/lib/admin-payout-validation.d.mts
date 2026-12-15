export type AdminPayoutUpdate =
  | { ok: true; payoutId: string; status: "APPROVED" | "PAID" | "REJECTED"; reason: string; transferReference: string | null }
  | { ok: false; code: "INVALID_INPUT" | "REASON_REQUIRED" | "TRANSFER_REFERENCE_REQUIRED" };

export function validateAdminPayoutUpdate(input: unknown): AdminPayoutUpdate;

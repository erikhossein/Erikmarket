export type ReturnReason = "DAMAGED" | "WRONG_ITEM" | "NOT_AS_DESCRIBED" | "OTHER";
export function validateReturnRequestInput(input: unknown): { reason: ReturnReason; description: string | null } | null;
export function canRequestReturn(order: { status: string; payments: Array<{ status: string }> } | null, existingRequests?: Array<{ status: string }>): boolean;

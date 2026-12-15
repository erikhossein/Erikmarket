export function getAdminApiErrorStatus(error: unknown, fallbackStatus = 500): number {
  const message = error instanceof Error ? error.message : "";
  if (message === "UNAUTHORIZED") return 401;
  if (message === "FORBIDDEN") return 403;
  if (["COUPON_NOT_FOUND", "GATEWAY_NOT_FOUND", "PRODUCT_NOT_FOUND", "ORDER_NOT_FOUND", "SELLER_NOT_FOUND", "PAYOUT_NOT_FOUND", "RETURN_REQUEST_NOT_FOUND"].includes(message)) return 404;
  if (message === "COUPON_ALREADY_USED") return 409;
  if (message === "INVALID_COUPON") return 400;

  if (error !== null && typeof error === "object" && "code" in error) {
    const code = (error as { code?: unknown }).code;
    if (code === "P2025") return 404;
    if (code === "P2002" || code === "P2003" || code === "P2034") return 409;
  }

  return fallbackStatus;
}

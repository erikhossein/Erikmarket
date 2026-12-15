export function getAdminApiErrorStatus(error, fallbackStatus = 500) {
  const message = error instanceof Error ? error.message : "";
  if (message === "UNAUTHORIZED") return 401;
  if (message === "FORBIDDEN") return 403;
  if (["COUPON_NOT_FOUND", "GATEWAY_NOT_FOUND", "PRODUCT_NOT_FOUND", "ORDER_NOT_FOUND", "SELLER_NOT_FOUND", "PAYOUT_NOT_FOUND", "RETURN_REQUEST_NOT_FOUND"].includes(message)) return 404;
  if (["COUPON_ALREADY_USED", "SELLER_STATUS_CONFLICT", "STOCK_UPDATE_CONFLICT"].includes(message)) return 409;
  if (["INVALID_COUPON", "INVALID_REFUND_BREAKDOWN"].includes(message)) return 400;

  if (error !== null && typeof error === "object" && "code" in error) {
    const code = error.code;
    if (code === "P2025") return 404;
    if (code === "P2002" || code === "P2003" || code === "P2034") return 409;
  }

  return fallbackStatus;
}

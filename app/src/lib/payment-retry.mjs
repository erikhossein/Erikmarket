export function getPaymentRetryState(orderStatus, payments) {
  if (orderStatus !== "PENDING") {
    return { eligible: false, reason: "ORDER_NOT_PAYABLE" };
  }

  if (!Array.isArray(payments) || payments.length === 0) {
    return { eligible: false, reason: "NO_PAYMENT_ATTEMPT" };
  }

  if (payments.some((payment) => !payment || typeof payment !== "object" ||
      typeof payment.status !== "string")) {
    return { eligible: false, reason: "INVALID_PAYMENT_DATA" };
  }

  if (payments.some((payment) => payment.status === "SUCCESS")) {
    return { eligible: false, reason: "ALREADY_PAID" };
  }

  if (payments.some((payment) => payment.status === "PENDING")) {
    return { eligible: false, reason: "ATTEMPT_PENDING" };
  }

  const latestPayment = [...payments].sort((a, b) => {
    const aTime = new Date(a.createdAt ?? 0).getTime();
    const bTime = new Date(b.createdAt ?? 0).getTime();
    const safeATime = Number.isFinite(aTime) ? aTime : 0;
    const safeBTime = Number.isFinite(bTime) ? bTime : 0;
    return safeBTime - safeATime;
  })[0];

  if (latestPayment?.status !== "FAILED") {
    return { eligible: false, reason: "LATEST_ATTEMPT_NOT_FAILED" };
  }

  return { eligible: true, reason: "RETRY_ALLOWED" };
}

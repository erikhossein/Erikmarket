export function getPaymentRetryState(orderStatus, payments) {
  if (orderStatus !== "PENDING") {
    return { eligible: false, reason: "ORDER_NOT_PAYABLE" };
  }

  if (!Array.isArray(payments) || payments.length === 0) {
    return { eligible: false, reason: "NO_PAYMENT_ATTEMPT" };
  }

  if (payments.some((payment) => !payment || typeof payment !== "object" ||
      typeof payment.status !== "string" ||
      payment.createdAt == null ||
      !Number.isFinite(new Date(payment.createdAt).getTime()))) {
    return { eligible: false, reason: "INVALID_PAYMENT_DATA" };
  }

  if (payments.some((payment) => payment.status === "SUCCESS")) {
    return { eligible: false, reason: "ALREADY_PAID" };
  }

  if (payments.some((payment) => payment.status === "PENDING")) {
    return { eligible: false, reason: "ATTEMPT_PENDING" };
  }

  const latestPayment = [...payments].sort((a, b) =>
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  )[0];

  if (latestPayment?.status !== "FAILED") {
    return { eligible: false, reason: "LATEST_ATTEMPT_NOT_FAILED" };
  }

  return { eligible: true, reason: "RETRY_ALLOWED" };
}

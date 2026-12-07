export function blocksOrderCancellation(payments) {
  if (!Array.isArray(payments)) return true;

  return payments.some((payment) =>
    payment &&
    (payment.status === "SUCCESS" ||
      (payment.status === "PENDING" && payment.gateway !== null && payment.gateway !== undefined))
  );
}

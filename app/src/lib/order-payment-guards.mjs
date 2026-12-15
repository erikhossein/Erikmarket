export function blocksOrderCancellation(payments) {
  if (!Array.isArray(payments)) return true;

  return payments.some((payment) =>
    payment &&
    (payment.status === "SUCCESS" ||
      (payment.status === "PENDING" && payment.gateway !== null && payment.gateway !== undefined))
  );
}


export function blocksOrderConfirmation(payments) {
  if (!Array.isArray(payments)) return true;

  const hasUnresolvedProviderPayment = payments.some((payment) =>
    payment &&
    payment.status === "PENDING" &&
    payment.gateway !== null &&
    payment.gateway !== undefined
  );
  if (hasUnresolvedProviderPayment) return true;

  return !payments.some((payment) => payment?.status === "SUCCESS");
}

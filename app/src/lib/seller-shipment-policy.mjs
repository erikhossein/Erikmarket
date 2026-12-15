export function validateSellerShipmentInput({ orderId, status, shippingProvider = "", trackingCode = "" } = {}) {
  if (typeof orderId !== "string" || !orderId || !["PROCESSING", "SHIPPED"].includes(status)) {
    return { ok: false, message: "شناسه یا وضعیت مرسوله معتبر نیست." };
  }
  if (shippingProvider.length > 100 || trackingCode.length > 100) {
    return { ok: false, message: "اطلاعات ارسال بیش از حد طولانی است." };
  }
  if (status === "SHIPPED" && (!shippingProvider || !trackingCode)) {
    return { ok: false, message: "ثبت شرکت حمل و کد رهگیری برای ارسال الزامی است." };
  }
  return { ok: true };
}

export function isAllowedSellerShipmentTransition(currentStatus, nextStatus) {
  if (nextStatus === "PROCESSING") return currentStatus === null || currentStatus === "PROCESSING";
  if (nextStatus === "SHIPPED") return currentStatus === "PROCESSING";
  return false;
}

const ZIBAL_BASE_URL = "https://gateway.zibal.ir";

export class ZibalRequestRejectedError extends Error {
  constructor(message = "درخواست پرداخت توسط زیبال پذیرفته نشد.") {
    super(message);
    this.name = "ZibalRequestRejectedError";
  }
}

export type ZibalApiResponse = {
  result?: number;
  message?: string;
  trackId?: number;
  refNumber?: string | number;
  amount?: number;
  orderId?: string;
  status?: number;
  paidAt?: string;
};

function getMerchant() {
  const merchant = process.env.ZIBAL_MERCHANT?.trim();
  if (!merchant) throw new Error("درگاه زیبال هنوز پیکربندی نشده است.");
  return merchant;
}

async function postZibal(path: string, payload: Record<string, string | number>) {
  const response = await fetch(`${ZIBAL_BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });

  const data: unknown = await response.json().catch(() => null);
  if (!response.ok || !data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("ارتباط با درگاه زیبال ناموفق بود.");
  }

  return data as ZibalApiResponse;
}

export function tomanToRial(amount: number) {
  const rial = amount * 10;
  if (!Number.isSafeInteger(rial) || rial <= 0) {
    throw new Error("مبلغ سفارش برای پرداخت معتبر نیست.");
  }
  return rial;
}

export async function requestZibalPayment(input: {
  amountRial: number;
  callbackUrl: string;
  description: string;
  orderId: string;
}) {
  const data = await postZibal("/v1/request", {
    merchant: getMerchant(),
    amount: input.amountRial,
    callbackUrl: input.callbackUrl,
    description: input.description.slice(0, 200),
    orderId: input.orderId,
  });

  if (typeof data.result === "number" && data.result !== 100) {
    // A structured provider rejection is definitive: no payment session was created.
    throw new ZibalRequestRejectedError(data.message || undefined);
  }
  if (data.result !== 100 || !Number.isSafeInteger(data.trackId) || !data.trackId || data.trackId <= 0) {
    // Malformed or incomplete responses are ambiguous; the caller must not retry blindly.
    throw new Error("پاسخ زیبال برای درخواست پرداخت کامل نبود.");
  }

  return {
    trackId: data.trackId,
    paymentUrl: `${ZIBAL_BASE_URL}/start/${data.trackId}`,
  };
}

export async function verifyZibalPayment(trackId: number) {
  return postZibal("/v1/verify", {
    merchant: getMerchant(),
    trackId,
  });
}

export async function inquireZibalPayment(trackId: number) {
  return postZibal("/v1/inquiry", {
    merchant: getMerchant(),
    trackId,
  });
}

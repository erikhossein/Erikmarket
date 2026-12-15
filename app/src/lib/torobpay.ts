const TOROBPAY_BASE_URL = (process.env.TOROBPAY_BASE_URL?.trim() || "https://cpg.torobpay.com").replace(/\/$/, "");

type TorobPayEnvelope = {
  successful?: boolean;
  response?: {
    paymentPageUrl?: string;
    paymentToken?: string;
    transactionId?: string | number;
    amount?: string | number;
    [key: string]: unknown;
  };
  error?: { user_message?: string; [key: string]: unknown };
  [key: string]: unknown;
};

function credentials() {
  const clientId = process.env.TOROBPAY_CLIENT_ID?.trim();
  const clientSecret = process.env.TOROBPAY_CLIENT_SECRET?.trim();
  const username = process.env.TOROBPAY_USERNAME?.trim();
  const password = process.env.TOROBPAY_PASSWORD?.trim();
  if (!clientId || !clientSecret || !username || !password) {
    throw new Error("اطلاعات اتصال امن ترب‌پی کامل تنظیم نشده است.");
  }
  return { clientId, clientSecret, username, password };
}

async function readJson(response: Response): Promise<TorobPayEnvelope> {
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok || !data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("پاسخ معتبر از سرویس ترب‌پی دریافت نشد.");
  }
  return data as TorobPayEnvelope;
}

async function getAccessToken() {
  const config = credentials();
  const response = await fetch(`${TOROBPAY_BASE_URL}/api/online/v1/oauth/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ username: config.username, password: config.password }),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  const data = await readJson(response);
  if (typeof data.access_token !== "string" || !data.access_token.trim()) {
    throw new Error("احراز هویت ترب‌پی ناموفق بود.");
  }
  return data.access_token;
}

async function torobPost(path: string, token: string, payload: Record<string, unknown>) {
  const response = await fetch(`${TOROBPAY_BASE_URL}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  return readJson(response);
}

export function tomanToTorobPayRial(amountToman: number) {
  const amount = amountToman * 10;
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error("مبلغ سفارش برای پرداخت ترب‌پی معتبر نیست.");
  }
  return amount;
}

export async function requestTorobPayPayment(input: {
  amountRial: number;
  orderNumber: string;
  transactionId: string;
  callbackUrl: string;
  mobile: string;
  fullName: string;
  province: string;
  city: string;
  address: string;
  postalCode: string;
  subtotalRial: number;
  shippingRial: number;
  items: Array<{ id: string; name: string; count: number; amountRial: number }>;
}) {
  const token = await getAccessToken();
  const paymentData = {
    amount: input.amountRial,
    paymentMethodTypeDto: "ONLINE_CREDIT",
    returnURL: input.callbackUrl,
    transactionId: input.transactionId,
    mobile: input.mobile,
    address: input.address,
    postalCode: input.postalCode,
    name_full_customer: input.fullName,
    city: input.city,
    province: input.province,
    number_phone_registration: input.mobile,
    cartList: [{
      cartId: input.orderNumber,
      totalAmount: input.subtotalRial,
      taxAmount: 0,
      shippingAmount: input.shippingRial,
      isTaxIncluded: false,
      isShipmentIncluded: false,
      cartItems: input.items.map((item) => ({
        id: item.id,
        name: item.name.slice(0, 200),
        count: item.count,
        amount: item.amountRial,
        category: "general",
        commissionType: "0",
      })),
    }],
  };
  const data = await torobPost("/api/online/payment/v1/token", token, paymentData);
  const paymentPageUrl = data.response?.paymentPageUrl;
  const paymentToken = data.response?.paymentToken;
  if (data.successful !== true || typeof paymentPageUrl !== "string" || typeof paymentToken !== "string" || !paymentToken.trim()) {
    throw new Error("ترب‌پی درخواست پرداخت را با پاسخ کامل تأیید نکرد.");
  }
  let destination: URL;
  try { destination = new URL(paymentPageUrl); } catch { throw new Error("نشانی پرداخت ترب‌پی معتبر نیست."); }
  if (destination.protocol !== "https:" || !["cpg.torobpay.com", "torobpay.com"].some((host) => destination.hostname === host || destination.hostname.endsWith(`.${host}`))) {
    throw new Error("مقصد پرداخت ترب‌پی معتبر نیست.");
  }
  return { paymentToken, paymentUrl: destination.toString() };
}

export async function verifyTorobPayPayment(paymentToken: string) {
  const token = await getAccessToken();
  return torobPost("/api/online/payment/v1/verify", token, { paymentToken });
}

export async function settleTorobPayPayment(paymentToken: string) {
  const token = await getAccessToken();
  return torobPost("/api/online/payment/v1/settle", token, { paymentToken });
}

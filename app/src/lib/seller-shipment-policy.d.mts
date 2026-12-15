export function validateSellerShipmentInput(input?: {
  orderId?: unknown;
  status?: unknown;
  shippingProvider?: string;
  trackingCode?: string;
}): { ok: true } | { ok: false; message: string };

export function isAllowedSellerShipmentTransition(
  currentStatus: string | null,
  nextStatus: string,
): boolean;

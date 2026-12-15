import { createHmac } from "node:crypto";

export function createAuthRateLimitKey(secret, scope, value) {
  if (typeof secret !== "string" || !secret) {
    throw new Error("AUTH_SECRET is required for authentication rate limiting");
  }
  if (typeof scope !== "string" || !scope || typeof value !== "string" || !value.trim()) {
    throw new Error("Invalid authentication rate limit bucket");
  }

  return createHmac("sha256", secret)
    .update(scope + "\0" + value.trim().toLowerCase())
    .digest("hex");
}

export function getAuthRateLimitWindow(now, windowMs) {
  if (
    !(now instanceof Date) ||
    !Number.isFinite(now.getTime()) ||
    !Number.isSafeInteger(windowMs) ||
    windowMs < 1000
  ) {
    throw new Error("Invalid authentication rate limit configuration");
  }

  const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs);
  const windowEnd = new Date(windowStart.getTime() + windowMs);

  return {
    windowStart,
    windowEnd,
    expiresAt: new Date(windowEnd.getTime() + windowMs),
  };
}

export function getRetryAfterSeconds(windowEnd, now) {
  if (
    !(windowEnd instanceof Date) ||
    !Number.isFinite(windowEnd.getTime()) ||
    !(now instanceof Date) ||
    !Number.isFinite(now.getTime())
  ) {
    throw new Error("Invalid authentication rate limit window");
  }

  return Math.ceil((windowEnd.getTime() - now.getTime()) / 1000);
}

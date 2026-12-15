export function createAuthRateLimitKey(secret: string, scope: string, value: string): string;

export function getAuthRateLimitWindow(
  now: Date,
  windowMs: number,
): { windowStart: Date; windowEnd: Date; expiresAt: Date };

export function getRetryAfterSeconds(windowEnd: Date, now: Date): number;

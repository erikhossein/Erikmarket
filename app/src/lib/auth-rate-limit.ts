import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getRateLimitClientIp } from "./auth-rate-limit-ip.mjs";
import {
  createAuthRateLimitKey,
  getAuthRateLimitWindow,
  getRetryAfterSeconds,
} from "./auth-rate-limit-core.mjs";

export { getRateLimitClientIp } from "./auth-rate-limit-ip.mjs";

type RateLimitBucket = {
  scope: string;
  value: string;
  limit: number;
};

export async function consumeAuthRateLimit(
  buckets: RateLimitBucket[],
  windowMs: number,
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  if (!Number.isSafeInteger(windowMs) || windowMs < 1000 || buckets.length === 0) {
    throw new Error("Invalid authentication rate limit configuration");
  }

  const now = new Date();
  const { windowStart, windowEnd, expiresAt } = getAuthRateLimitWindow(now, windowMs);
  let retryAfterSeconds = 0;
  let allowed = true;

  for (const bucket of buckets) {
    if (!bucket.scope || !bucket.value.trim() || !Number.isSafeInteger(bucket.limit) || bucket.limit < 1) {
      throw new Error("Invalid authentication rate limit bucket");
    }

    const key = createAuthRateLimitKey(process.env.AUTH_SECRET ?? "", bucket.scope, bucket.value);
    const rows = await prisma.$queryRaw<Array<{ count: number }>>(Prisma.sql`
      INSERT INTO "AuthRateLimit" ("key", "windowStart", "count", "expiresAt")
      VALUES (${key}, ${windowStart}, 1, ${expiresAt})
      ON CONFLICT ("key", "windowStart")
      DO UPDATE SET
        "count" = LEAST("AuthRateLimit"."count" + 1, ${bucket.limit + 1}),
        "expiresAt" = EXCLUDED."expiresAt"
      RETURNING "count"
    `);

    if (!rows[0] || rows[0].count > bucket.limit) {
      allowed = false;
      retryAfterSeconds = Math.max(
        retryAfterSeconds,
        getRetryAfterSeconds(windowEnd, now),
      );
    }

    // Sweep a small bounded batch periodically without retaining raw identifiers or IP addresses.
    if (Number.parseInt(key.slice(0, 2), 16) % 16 === 0) {
      await prisma.$executeRaw(Prisma.sql`
        DELETE FROM "AuthRateLimit"
        WHERE ctid IN (
          SELECT ctid FROM "AuthRateLimit"
          WHERE "expiresAt" < ${now}
          LIMIT 100
        )
      `);
    }
  }

  return { allowed, retryAfterSeconds };
}

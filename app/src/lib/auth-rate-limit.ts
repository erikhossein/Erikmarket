import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

type RateLimitBucket = {
  scope: string;
  value: string;
  limit: number;
};

export function getRateLimitClientIp(request: Request): string | null {
  const value = request.headers.get("x-real-ip")?.trim();
  return value && isIP(value) ? value : null;
}

function digestBucket(scope: string, value: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is required for authentication rate limiting");
  return createHmac("sha256", secret)
    .update(scope + "\0" + value.trim().toLowerCase())
    .digest("hex");
}

export async function consumeAuthRateLimit(
  request: Request,
  buckets: RateLimitBucket[],
  windowMs: number,
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  if (!Number.isSafeInteger(windowMs) || windowMs < 1000 || buckets.length === 0) {
    throw new Error("Invalid authentication rate limit configuration");
  }

  const now = new Date();
  const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs);
  const windowEnd = new Date(windowStart.getTime() + windowMs);
  let retryAfterSeconds = 1;

  for (const bucket of buckets) {
    if (!bucket.scope || !bucket.value.trim() || !Number.isSafeInteger(bucket.limit) || bucket.limit < 1) {
      throw new Error("Invalid authentication rate limit bucket");
    }

    const key = digestBucket(bucket.scope, bucket.value);
    const rows = await prisma.$queryRaw<Array<{ count: number }>>(Prisma.sql`
      INSERT INTO "AuthRateLimit" ("key", "windowStart", "count", "expiresAt")
      VALUES (${key}, ${windowStart}, 1, ${new Date(windowEnd.getTime() + windowMs)})
      ON CONFLICT ("key", "windowStart")
      DO UPDATE SET
        "count" = LEAST("AuthRateLimit"."count" + 1, ${bucket.limit + 1}),
        "expiresAt" = EXCLUDED."expiresAt"
      RETURNING "count"
    `);

    if (!rows[0] || rows[0].count > bucket.limit) {
      retryAfterSeconds = Math.max(
        retryAfterSeconds,
        Math.ceil((windowEnd.getTime() - now.getTime()) / 1000),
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

  const allowed = retryAfterSeconds === 1;
  return { allowed, retryAfterSeconds: allowed ? 0 : retryAfterSeconds };
}

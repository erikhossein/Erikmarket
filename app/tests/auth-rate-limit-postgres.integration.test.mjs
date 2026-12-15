import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { createAuthRateLimitKey } from "../src/lib/auth-rate-limit-core.mjs";

const enabled =
  process.env.AUTH_RATE_LIMIT_DB_INTEGRATION === "1" &&
  Boolean(process.env.DATABASE_URL);

test(
  "PostgreSQL atomically caps concurrent authentication rate-limit increments",
  { skip: !enabled },
  async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 12 });
    const key = createAuthRateLimitKey(
      process.env.AUTH_SECRET ?? "integration-test-secret",
      "integration-auth-rate-limit",
      randomUUID(),
    );
    const windowStart = new Date("2026-12-15T12:00:00.000Z");
    const expiresAt = new Date("2026-12-15T12:30:00.000Z");
    const limit = 5;

    try {
      const results = await Promise.all(
        Array.from({ length: 24 }, () =>
          pool.query(
            `
              INSERT INTO "AuthRateLimit" ("key", "windowStart", "count", "expiresAt")
              VALUES ($1, $2, 1, $3)
              ON CONFLICT ("key", "windowStart")
              DO UPDATE SET
                "count" = LEAST("AuthRateLimit"."count" + 1, $4),
                "expiresAt" = EXCLUDED."expiresAt"
              RETURNING "count"
            `,
            [key, windowStart, expiresAt, limit + 1],
          ),
        ),
      );

      assert.equal(results.length, 24);
      assert.ok(results.every((result) => result.rows[0].count <= limit + 1));

      const final = await pool.query(
        'SELECT "count" FROM "AuthRateLimit" WHERE "key" = $1 AND "windowStart" = $2',
        [key, windowStart],
      );
      assert.equal(final.rows[0]?.count, limit + 1);
    } finally {
      await pool
        .query('DELETE FROM "AuthRateLimit" WHERE "key" = $1', [key])
        .catch(() => {});
      await pool.end();
    }
  },
);

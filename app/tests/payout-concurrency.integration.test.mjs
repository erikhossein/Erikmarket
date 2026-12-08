import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";

const enabled = process.env.PAYOUT_DB_INTEGRATION === "1" && Boolean(process.env.DATABASE_URL);

test("PostgreSQL serializable isolation prevents concurrent over-reservation", { skip: !enabled }, async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
  const sellerId = `ci-payout-${randomUUID()}`;
  const earned = 100;
  const requested = 60;
  let arrivals = 0;
  let release;
  const bothRead = new Promise((resolve) => { release = resolve; });

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS eriksport_payout_concurrency_test (
        id text PRIMARY KEY,
        seller_id text NOT NULL,
        amount numeric(12, 2) NOT NULL,
        status text NOT NULL
      )
    `);

    const reserve = async (id) => {
      const client = await pool.connect();
      try {
        await client.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
        const result = await client.query(
          "SELECT COALESCE(SUM(amount), 0)::text AS reserved FROM eriksport_payout_concurrency_test WHERE seller_id = $1 AND status IN ('PENDING', 'APPROVED', 'PAID')",
          [sellerId],
        );
        const reserved = Number(result.rows[0].reserved);
        arrivals += 1;
        if (arrivals === 2) release();
        await bothRead;

        if (reserved + requested > earned) {
          throw new Error("INSUFFICIENT_AVAILABLE_BALANCE");
        }

        await client.query(
          "INSERT INTO eriksport_payout_concurrency_test (id, seller_id, amount, status) VALUES ($1, $2, $3, 'PENDING')",
          [id, sellerId, requested],
        );
        await client.query("COMMIT");
        return "reserved";
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    };

    const outcomes = await Promise.allSettled([reserve(randomUUID()), reserve(randomUUID())]);
    const successful = outcomes.filter((item) => item.status === "fulfilled");
    const failed = outcomes.filter((item) => item.status === "rejected");

    assert.equal(successful.length, 1, "only one concurrent reservation may commit");
    assert.equal(failed.length, 1, "the competing serializable transaction must abort");
    assert.equal(failed[0].reason?.code, "40001", "PostgreSQL must report a serialization failure");

    const total = await pool.query(
      "SELECT COALESCE(SUM(amount), 0)::text AS reserved FROM eriksport_payout_concurrency_test WHERE seller_id = $1",
      [sellerId],
    );
    assert.equal(Number(total.rows[0].reserved), requested);
  } finally {
    await pool.query("DELETE FROM eriksport_payout_concurrency_test WHERE seller_id = $1", [sellerId]).catch(() => {});
    await pool.end();
  }
});

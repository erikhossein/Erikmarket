import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";

const port = Number(process.env.CHECKOUT_HTTP_TEST_PORT ?? 4180);
const baseUrl = `http://127.0.0.1:${port}`;
let server;
let serverOutput = "";
let pool;

before(async () => {
  assert.ok(process.env.DATABASE_URL, "DATABASE_URL is required");
  pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
  server = spawn("npm", ["run", "start", "--", "--hostname", "127.0.0.1", "--port", String(port)], {
    env: { ...process.env, NODE_ENV: "production" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout.on("data", (chunk) => { serverOutput = (serverOutput + chunk.toString()).slice(-8000); });
  server.stderr.on("data", (chunk) => { serverOutput = (serverOutput + chunk.toString()).slice(-8000); });

  const deadline = Date.now() + 45_000;
  let lastError;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) {
      throw new Error(`Next.js server exited before becoming ready.\n${serverOutput}`);
    }
    try {
      const response = await fetch(`${baseUrl}/api/auth/me`);
      if (response.status === 401) return;
      lastError = new Error(`Unexpected readiness response: ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(`Next.js server did not become ready: ${lastError ?? "timeout"}\n${serverOutput}`);
});

after(async () => {
  if (server && server.exitCode === null) {
    server.kill("SIGTERM");
    await Promise.race([
      new Promise((resolve) => server.once("exit", resolve)),
      new Promise((resolve) => setTimeout(resolve, 5_000)),
    ]);
    if (server.exitCode === null) server.kill("SIGKILL");
  }
  await pool?.end();
});

test("checkout applies limited coupon once and releases its usage on unpaid cancellation", async () => {
  const suffix = randomUUID();
  const customerEmail = `checkout-http-${suffix}@example.test`;
  const sellerEmail = `checkout-seller-${suffix}@example.test`;
  const sellerUserId = randomUUID();
  const sellerId = randomUUID();
  const categoryId = randomUUID();
  const productId = randomUUID();
  const addressId = randomUUID();
  const shippingId = randomUUID();
  const couponId = randomUUID();
  const couponCode = `LIMIT-${suffix.slice(0, 8).toUpperCase()}`;
  const firstToken = randomUUID();
  const secondToken = randomUUID();
  let customerId;

  try {
    const registration = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Checkout Integration", email: customerEmail, password: "correct-horse-battery" }),
    });
    assert.equal(registration.status, 201, await registration.text());
    const cookie = (registration.headers.get("set-cookie") ?? "").split(";")[0];
    assert.match(cookie, /^erikmarket_session=/);
    const customer = await pool.query('SELECT "id" FROM "User" WHERE "email" = $1', [customerEmail]);
    customerId = customer.rows[0]?.id;
    assert.ok(customerId);

    await pool.query(
      'INSERT INTO "User" ("id", "name", "email", "passwordHash", "role", "status") VALUES ($1, $2, $3, $4, \'SELLER\', \'ACTIVE\')',
      [sellerUserId, "Checkout Seller", sellerEmail, "unused-test-hash"],
    );
    await pool.query(
      'INSERT INTO "SellerProfile" ("id", "userId", "storeName", "slug", "status", "commissionRate") VALUES ($1, $2, $3, $4, \'APPROVED\', 10.00)',
      [sellerId, sellerUserId, `Store ${suffix.slice(0, 8)}`, `store-${suffix}`],
    );
    await pool.query(
      'INSERT INTO "Category" ("id", "name", "slug", "isActive") VALUES ($1, $2, $3, TRUE)',
      [categoryId, "Integration Category", `category-${suffix}`],
    );
    await pool.query(
      'INSERT INTO "Product" ("id", "sellerId", "categoryId", "name", "slug", "price", "stock", "status") VALUES ($1, $2, $3, $4, $5, 1000.00, 10, \'APPROVED\')',
      [productId, sellerId, categoryId, "Integration Product", `product-${suffix}`],
    );
    await pool.query(
      'INSERT INTO "Address" ("id", "userId", "recipient", "phone", "province", "city", "addressLine") VALUES ($1, $2, $3, $4, $5, $6, $7)',
      [addressId, customerId, "Test Recipient", "09120000000", "تهران", "تهران", "Test Street"],
    );
    await pool.query(
      'INSERT INTO "ShippingMethod" ("id", "name", "code", "price", "estimatedDays", "isActive") VALUES ($1, $2, $3, 100.00, 2, TRUE)',
      [shippingId, "Test Shipping", `SHIP-${suffix}`],
    );
    await pool.query(
      'INSERT INTO "Coupon" ("id", "code", "type", "value", "usageLimit", "usedCount", "isActive") VALUES ($1, $2, \'PERCENTAGE\', 10.00, 1, 0, TRUE)',
      [couponId, couponCode],
    );

    const createOrder = (checkoutToken) => fetch(`${baseUrl}/api/checkout`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({
        addressId,
        shippingId,
        checkoutToken,
        couponCode,
        items: [{ productId, quantity: 2 }],
      }),
    });

    const firstResponse = await createOrder(firstToken);
    if (firstResponse.status !== 200) throw new Error(`Checkout failed: ${firstResponse.status} ${await firstResponse.text()}`);
    const firstBody = await firstResponse.json();
    assert.equal(firstBody.success, true);

    const orderResult = await pool.query(
      'SELECT "id", "subtotal"::text, "discountAmount"::text, "shippingAmount"::text, "totalAmount"::text, "couponId", "status" FROM "Order" WHERE "checkoutToken" = $1',
      [firstToken],
    );
    assert.equal(orderResult.rowCount, 1);
    const order = orderResult.rows[0];
    assert.equal(order.subtotal, "2000.00");
    assert.equal(order.discountAmount, "200.00");
    assert.equal(order.shippingAmount, "100.00");
    assert.equal(order.totalAmount, "1900.00");
    assert.equal(order.couponId, couponId);

    const payment = await pool.query(
      'SELECT "amount"::text FROM "Payment" WHERE "orderId" = $1 AND "status" = \'PENDING\'',
      [order.id],
    );
    assert.equal(payment.rows[0]?.amount, "1900.00");

    const sellerShare = await pool.query(
      'SELECT "sellerAmount"::text FROM "OrderItem" WHERE "orderId" = $1',
      [order.id],
    );
    assert.equal(sellerShare.rows[0]?.sellerAmount, "1800.00");

    const stockAfterFirst = await pool.query('SELECT "stock" FROM "Product" WHERE "id" = $1', [productId]);
    assert.equal(stockAfterFirst.rows[0].stock, 8);
    const usageAfterFirst = await pool.query('SELECT "usedCount" FROM "Coupon" WHERE "id" = $1', [couponId]);
    assert.equal(usageAfterFirst.rows[0].usedCount, 1);

    const secondResponse = await createOrder(secondToken);
    assert.equal(secondResponse.status, 400);
    const secondOrder = await pool.query('SELECT "id" FROM "Order" WHERE "checkoutToken" = $1', [secondToken]);
    assert.equal(secondOrder.rowCount, 0);
    const stockAfterRejected = await pool.query('SELECT "stock" FROM "Product" WHERE "id" = $1', [productId]);
    assert.equal(stockAfterRejected.rows[0].stock, 8);

    const cancelResponse = await fetch(`${baseUrl}/api/account/orders/${order.id}/cancel`, {
      method: "POST",
      headers: { cookie },
    });
    assert.equal(cancelResponse.status, 200, await cancelResponse.text());

    const finalState = await pool.query(
      'SELECT o."status", c."usedCount", p."stock" FROM "Order" o CROSS JOIN "Coupon" c CROSS JOIN "Product" p WHERE o."id" = $1 AND c."id" = $2 AND p."id" = $3',
      [order.id, couponId, productId],
    );
    assert.equal(finalState.rows[0].status, "CANCELLED");
    assert.equal(finalState.rows[0].usedCount, 0);
    assert.equal(finalState.rows[0].stock, 10);
  } finally {
    const orders = await pool.query(
      'SELECT "id" FROM "Order" WHERE "checkoutToken" = ANY($1::text[])',
      [[firstToken, secondToken]],
    ).catch(() => ({ rows: [] }));
    const orderIds = orders.rows.map((row) => row.id);
    if (orderIds.length) {
      await pool.query('DELETE FROM "OrderItem" WHERE "orderId" = ANY($1::text[])', [orderIds]).catch(() => {});
      await pool.query('DELETE FROM "Payment" WHERE "orderId" = ANY($1::text[])', [orderIds]).catch(() => {});
      await pool.query('DELETE FROM "Order" WHERE "id" = ANY($1::text[])', [orderIds]).catch(() => {});
    }
    await pool.query('DELETE FROM "StockMovement" WHERE "productId" = $1', [productId]).catch(() => {});
    await pool.query('DELETE FROM "Coupon" WHERE "id" = $1', [couponId]).catch(() => {});
    await pool.query('DELETE FROM "Product" WHERE "id" = $1', [productId]).catch(() => {});
    await pool.query('DELETE FROM "Category" WHERE "id" = $1', [categoryId]).catch(() => {});
    await pool.query('DELETE FROM "ShippingMethod" WHERE "id" = $1', [shippingId]).catch(() => {});
    await pool.query('DELETE FROM "Address" WHERE "id" = $1', [addressId]).catch(() => {});
    await pool.query('DELETE FROM "SellerProfile" WHERE "id" = $1', [sellerId]).catch(() => {});
    await pool.query('DELETE FROM "User" WHERE "email" = $1', [customerEmail]).catch(() => {});
    await pool.query('DELETE FROM "User" WHERE "id" = $1', [sellerUserId]).catch(() => {});
  }
});

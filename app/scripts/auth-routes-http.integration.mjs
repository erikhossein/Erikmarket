import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";

const port = Number(process.env.AUTH_HTTP_TEST_PORT ?? 4179);
const baseUrl = `http://127.0.0.1:${port}`;
let server;
let serverOutput = "";
let pool;

before(async () => {
  assert.ok(process.env.DATABASE_URL, "DATABASE_URL is required");
  pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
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
      const response = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{",
      });
      if (response.status === 400) return;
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

test("login and registration HTTP routes validate payloads and issue sessions correctly", async () => {
  const malformedLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{",
  });
  assert.equal(malformedLogin.status, 400);

  const oversizedLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ identifier: "a".repeat(17_000), password: "not-used" }),
  });
  assert.equal(oversizedLogin.status, 400);

  const malformedRegistration = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: " ", email: "not-an-email", password: "short" }),
  });
  assert.equal(malformedRegistration.status, 400);

  const email = `auth-http-${randomUUID()}@example.test`;
  const password = "correct-horse-battery";
  let userId;

  try {
    const registration = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "HTTP Integration User", email, password }),
    });
    assert.equal(registration.status, 201);
    const registrationBody = await registration.json();
    assert.equal(registrationBody.user.email, undefined);
    assert.equal(registrationBody.user.name, "HTTP Integration User");
    assert.equal(registrationBody.user.role, "CUSTOMER");

    const registrationCookie = registration.headers.get("set-cookie") ?? "";
    assert.match(registrationCookie, /erikmarket_session=/);
    assert.match(registrationCookie, /HttpOnly/i);
    assert.match(registrationCookie, /Secure/i);

    const login = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ identifier: email, password }),
    });
    assert.equal(login.status, 200);
    const loginBody = await login.json();
    assert.equal(loginBody.user.name, "HTTP Integration User");
    assert.equal(loginBody.user.role, "CUSTOMER");
    assert.match(login.headers.get("set-cookie") ?? "", /erikmarket_session=/);

    const rejectedLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ identifier: email, password: "incorrect-password" }),
    });
    assert.equal(rejectedLogin.status, 401);
    assert.equal(rejectedLogin.headers.get("set-cookie"), null);
  } finally {
    const created = await pool.query('SELECT "id" FROM "User" WHERE "email" = $1', [email]);
    userId = created.rows[0]?.id;
    if (userId) {
      await pool.query('DELETE FROM "User" WHERE "id" = $1', [userId]);
    }
  }
});

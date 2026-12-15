import test from "node:test";
import assert from "node:assert/strict";
import {
  createAuthRateLimitKey,
  getAuthRateLimitWindow,
  getRetryAfterSeconds,
} from "../src/lib/auth-rate-limit-core.mjs";

test("rate-limit keys are stable across identifier case and surrounding whitespace", () => {
  const first = createAuthRateLimitKey("test-secret", "login-identity", " User@Example.com ");
  const second = createAuthRateLimitKey("test-secret", "login-identity", "user@example.com");

  assert.equal(first, second);
  assert.match(first, /^[a-f0-9]{64}$/);
});

test("rate-limit keys do not expose raw identifiers", () => {
  const identifier = "private-user@example.com";
  const key = createAuthRateLimitKey("test-secret", "login-identity", identifier);

  assert.equal(key.includes(identifier), false);
  assert.equal(key.includes("private-user"), false);
});

test("rate-limit keys are isolated by secret and bucket scope", () => {
  const key = createAuthRateLimitKey("secret-a", "login-identity", "same-value");

  assert.notEqual(key, createAuthRateLimitKey("secret-b", "login-identity", "same-value"));
  assert.notEqual(key, createAuthRateLimitKey("secret-a", "register-email", "same-value"));
});

test("rate-limit key creation rejects missing secrets and invalid buckets", () => {
  assert.throws(() => createAuthRateLimitKey("", "login-ip", "203.0.113.8"));
  assert.throws(() => createAuthRateLimitKey("secret", "", "203.0.113.8"));
  assert.throws(() => createAuthRateLimitKey("secret", "login-ip", "   "));
});

test("rate-limit windows align to fixed boundaries and expire after the following window", () => {
  const now = new Date("2026-12-15T12:07:34.500Z");
  const window = getAuthRateLimitWindow(now, 15 * 60 * 1000);

  assert.equal(window.windowStart.toISOString(), "2026-12-15T12:00:00.000Z");
  assert.equal(window.windowEnd.toISOString(), "2026-12-15T12:15:00.000Z");
  assert.equal(window.expiresAt.toISOString(), "2026-12-15T12:30:00.000Z");
});

test("rate-limit windows handle exact boundaries without drifting", () => {
  const now = new Date("2026-12-15T12:15:00.000Z");
  const window = getAuthRateLimitWindow(now, 15 * 60 * 1000);

  assert.equal(window.windowStart.toISOString(), "2026-12-15T12:15:00.000Z");
  assert.equal(window.windowEnd.toISOString(), "2026-12-15T12:30:00.000Z");
});

test("rate-limit window rejects invalid durations and dates", () => {
  assert.throws(() => getAuthRateLimitWindow(new Date(), 999));
  assert.throws(() => getAuthRateLimitWindow(new Date(), 1000.5));
  assert.throws(() => getAuthRateLimitWindow(new Date(Number.NaN), 60_000));
});

test("retry-after rounds up to whole seconds", () => {
  const now = new Date("2026-12-15T12:14:59.100Z");
  const windowEnd = new Date("2026-12-15T12:15:00.000Z");

  assert.equal(getRetryAfterSeconds(windowEnd, now), 1);
  assert.equal(getRetryAfterSeconds(new Date(now.getTime() + 2500), now), 3);
});

test("retry-after rejects invalid dates", () => {
  assert.throws(() => getRetryAfterSeconds(new Date(Number.NaN), new Date()));
});

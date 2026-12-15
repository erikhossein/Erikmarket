import test from "node:test";
import assert from "node:assert/strict";
import { getRateLimitClientIp } from "../src/lib/auth-rate-limit-ip.mjs";

function requestWithHeaders(headers = {}) {
  return new Request("https://example.test", { headers });
}

test("accepts a valid IPv4 address from x-real-ip", () => {
  assert.equal(getRateLimitClientIp(requestWithHeaders({ "x-real-ip": "203.0.113.8" })), "203.0.113.8");
});

test("accepts a valid IPv6 address from x-real-ip", () => {
  assert.equal(getRateLimitClientIp(requestWithHeaders({ "x-real-ip": "2001:db8::8" })), "2001:db8::8");
});

test("trims surrounding whitespace", () => {
  assert.equal(getRateLimitClientIp(requestWithHeaders({ "x-real-ip": "  203.0.113.8  " })), "203.0.113.8");
});

test("rejects missing, malformed, and multi-value proxy headers", () => {
  assert.equal(getRateLimitClientIp(requestWithHeaders()), null);
  assert.equal(getRateLimitClientIp(requestWithHeaders({ "x-real-ip": "not-an-ip" })), null);
  assert.equal(getRateLimitClientIp(requestWithHeaders({ "x-real-ip": "203.0.113.8, 198.51.100.4" })), null);
});

test("does not substitute the client-supplied x-forwarded-for header", () => {
  assert.equal(getRateLimitClientIp(requestWithHeaders({ "x-forwarded-for": "203.0.113.8" })), null);
});

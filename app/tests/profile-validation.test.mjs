import test from "node:test";
import assert from "node:assert/strict";
import { validateProfileInput } from "../src/lib/profile-validation.mjs";

test("normalizes name, email and Iranian phone number", () => {
  assert.deepEqual(validateProfileInput({
    name: "  علی   رضایی  ", email: " TEST@EXAMPLE.COM ", phone: "09 123-456-789"
  }), { ok: true, data: { name: "علی رضایی", email: "test@example.com", phone: "09123456789" } });
});

test("rejects missing, short and excessively long names", () => {
  assert.equal(validateProfileInput({}).ok, false);
  assert.equal(validateProfileInput({ name: "A" }).ok, false);
  assert.equal(validateProfileInput({ name: "x".repeat(101) }).ok, false);
});

test("allows an empty email and phone", () => {
  assert.deepEqual(validateProfileInput({ name: "کاربر", email: "", phone: "" }), {
    ok: true, data: { name: "کاربر", email: "", phone: "" }
  });
});

test("rejects malformed email addresses", () => {
  assert.equal(validateProfileInput({ name: "کاربر", email: "invalid@" }).ok, false);
  assert.equal(validateProfileInput({ name: "کاربر", email: "a".repeat(245) + "@x.com" }).ok, false);
});

test("rejects non-Iranian or malformed mobile numbers", () => {
  assert.equal(validateProfileInput({ name: "کاربر", phone: "12345678901" }).ok, false);
  assert.equal(validateProfileInput({ name: "کاربر", phone: "0912345" }).ok, false);
});

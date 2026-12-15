import test from "node:test";
import assert from "node:assert/strict";
import {
  parseLoginInput,
  parseRegistrationInput,
} from "../src/lib/auth-input-validation.mjs";

test("login input normalizes identifier and preserves password", () => {
  assert.deepEqual(
    parseLoginInput({ identifier: " User@Example.com ", password: "pass" }),
    { identifier: "user@example.com", password: "pass" },
  );
});

test("login input rejects missing, oversized, and empty credentials", () => {
  assert.equal(parseLoginInput({ password: "pass" }), null);
  assert.equal(parseLoginInput({ identifier: " ", password: "pass" }), null);
  assert.equal(parseLoginInput({ identifier: "a".repeat(255), password: "pass" }), null);
  assert.equal(parseLoginInput({ identifier: "user@example.com", password: "" }), null);
});

test("login input enforces bcrypt's 72-byte password limit", () => {
  assert.notEqual(parseLoginInput({ identifier: "user", password: "é".repeat(36) }), null);
  assert.equal(parseLoginInput({ identifier: "user", password: "é".repeat(37) }), null);
});

test("registration accepts a valid email identity and normalizes it", () => {
  assert.deepEqual(
    parseRegistrationInput({
      name: "  Example User ",
      email: " USER@Example.com ",
      password: "long-password",
    }),
    { name: "Example User", email: "user@example.com", phone: null, password: "long-password" },
  );
});

test("registration accepts a phone-only identity", () => {
  assert.deepEqual(
    parseRegistrationInput({ name: "Example", phone: "+98 912 345 6789", password: "long-password" }),
    { name: "Example", email: null, phone: "+98 912 345 6789", password: "long-password" },
  );
});

test("registration rejects missing identities and malformed email or phone", () => {
  assert.equal(parseRegistrationInput({ name: "Example", password: "long-password" }), null);
  assert.equal(parseRegistrationInput({ name: "Example", email: "invalid", password: "long-password" }), null);
  assert.equal(parseRegistrationInput({ name: "Example", phone: "abc123456", password: "long-password" }), null);
});

test("registration enforces name, password length, and bcrypt byte limits", () => {
  assert.equal(parseRegistrationInput({ name: " ", email: "a@b.com", password: "long-password" }), null);
  assert.equal(parseRegistrationInput({ name: "n".repeat(101), email: "a@b.com", password: "long-password" }), null);
  assert.equal(parseRegistrationInput({ name: "Example", email: "a@b.com", password: "short" }), null);
  assert.equal(parseRegistrationInput({ name: "Example", email: "a@b.com", password: "é".repeat(37) }), null);
});


test("limited JSON reader accepts valid object payloads", async () => {
  const { readLimitedJsonObject } = await import("../src/lib/read-limited-json.mjs");
  const request = new Request("https://example.test/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ identifier: "user", password: "secret" }),
  });
  assert.deepEqual(
    await readLimitedJsonObject(request, 1024),
    { identifier: "user", password: "secret" },
  );
});

test("limited JSON reader rejects malformed JSON, null, arrays, and primitive values", async () => {
  const { readLimitedJsonObject } = await import("../src/lib/read-limited-json.mjs");
  for (const body of ["{", "null", "[]", '"text"', "42", "true"]) {
    const request = new Request("https://example.test/api/auth/login", { method: "POST", body });
    assert.equal(await readLimitedJsonObject(request, 1024), null, body);
  }
});

test("limited JSON reader rejects missing bodies and invalid byte limits", async () => {
  const { readLimitedJsonObject } = await import("../src/lib/read-limited-json.mjs");
  const request = new Request("https://example.test/api/auth/login", { method: "POST" });
  assert.equal(await readLimitedJsonObject(request, 1024), null);
  assert.equal(
    await readLimitedJsonObject(new Request("https://example.test", { method: "POST", body: "{}" }), 0),
    null,
  );
  assert.equal(
    await readLimitedJsonObject(new Request("https://example.test", { method: "POST", body: "{}" }), 1.5),
    null,
  );
});

test("limited JSON reader enforces UTF-8 byte limits for streamed request bodies", async () => {
  const { readLimitedJsonObject } = await import("../src/lib/read-limited-json.mjs");
  const payload = JSON.stringify({ name: "کالا" });
  const byteLength = Buffer.byteLength(payload, "utf8");
  const createRequest = () => new Request("https://example.test/api/auth/register", {
    method: "POST",
    body: new ReadableStream({
      start(controller) {
        const bytes = Buffer.from(payload);
        controller.enqueue(bytes.slice(0, 5));
        controller.enqueue(bytes.slice(5));
        controller.close();
      },
    }),
    duplex: "half",
  });

  assert.deepEqual(await readLimitedJsonObject(createRequest(), byteLength), { name: "کالا" });
  assert.equal(await readLimitedJsonObject(createRequest(), byteLength - 1), null);
});

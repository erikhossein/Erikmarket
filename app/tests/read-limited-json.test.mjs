import test from "node:test";
import assert from "node:assert/strict";
import { readLimitedJsonObject } from "../src/lib/read-limited-json.mjs";

test("parses a bounded JSON object", async () => {
  const request = new Request("https://example.test", {
    method: "POST",
    body: JSON.stringify({ action: "UPDATE", value: 1 }),
    headers: { "Content-Type": "application/json" },
  });
  assert.deepEqual(await readLimitedJsonObject(request, 1024), { action: "UPDATE", value: 1 });
});

test("rejects a request exceeding the byte limit", async () => {
  const request = new Request("https://example.test", {
    method: "POST",
    body: JSON.stringify({ value: "x".repeat(100) }),
  });
  assert.equal(await readLimitedJsonObject(request, 32), null);
});

test("rejects malformed JSON and non-object JSON", async () => {
  const malformed = new Request("https://example.test", { method: "POST", body: "{" });
  const array = new Request("https://example.test", { method: "POST", body: "[1,2]" });
  assert.equal(await readLimitedJsonObject(malformed, 32), null);
  assert.equal(await readLimitedJsonObject(array, 32), null);
});

test("rejects invalid limits and missing bodies", async () => {
  const request = new Request("https://example.test", { method: "POST" });
  assert.equal(await readLimitedJsonObject(request, 0), null);
  assert.equal(await readLimitedJsonObject(request, -1), null);
});

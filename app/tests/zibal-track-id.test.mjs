import test from "node:test";
import assert from "node:assert/strict";
import { parseZibalTrackId } from "../src/lib/zibal-track-id.mjs";

test("accepts positive safe integer track IDs stored as decimal strings", () => {
  assert.equal(parseZibalTrackId("123456"), 123456);
  assert.equal(parseZibalTrackId("1"), 1);
});

test("rejects missing, malformed, unsafe, zero, and negative track IDs", () => {
  for (const value of [null, undefined, 123, "", " ", "0", "-1", "1.5", "1e3", "12abc", String(Number.MAX_SAFE_INTEGER + 1)]) {
    assert.equal(parseZibalTrackId(value), null);
  }
});

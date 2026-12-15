import test from "node:test";
import assert from "node:assert/strict";
import { getAdminApiErrorStatus } from "../src/lib/admin-api-errors.mjs";

test("maps missing sessions and denied permissions to distinct HTTP statuses", () => {
  assert.equal(getAdminApiErrorStatus(new Error("UNAUTHORIZED")), 401);
  assert.equal(getAdminApiErrorStatus(new Error("FORBIDDEN")), 403);
});

test("maps missing records and conflicting writes to client conflict statuses", () => {
  assert.equal(getAdminApiErrorStatus(new Error("COUPON_NOT_FOUND")), 404);
  assert.equal(getAdminApiErrorStatus(new Error("GATEWAY_NOT_FOUND")), 404);
  assert.equal(getAdminApiErrorStatus({ code: "P2025" }), 404);
  assert.equal(getAdminApiErrorStatus({ code: "P2002" }), 409);
  assert.equal(getAdminApiErrorStatus({ code: "P2003" }), 409);
  assert.equal(getAdminApiErrorStatus({ code: "P2034" }), 409);
});

test("keeps unexpected failures as server errors without exposing internal details", () => {
  assert.equal(getAdminApiErrorStatus(new Error("database password leaked")), 500);
  assert.equal(getAdminApiErrorStatus(null), 500);
  assert.equal(getAdminApiErrorStatus(new Error("unexpected"), 503), 503);
});

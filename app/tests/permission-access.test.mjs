import test from "node:test";
import assert from "node:assert/strict";
import { hasPermissionAccess } from "../src/lib/permission-access.mjs";

test("configured super admin has every permission", () => {
  assert.equal(hasPermissionAccess({ isSuperAdmin: true, permissions: [] }, "finance.manage"), true);
});

test("staff receives only explicitly assigned permissions", () => {
  const access = { isSuperAdmin: false, permissions: ["orders.view", "customers.view"] };
  assert.equal(hasPermissionAccess(access, "orders.view"), true);
  assert.equal(hasPermissionAccess(access, "finance.manage"), false);
});

test("wildcard stored on a staff role does not grant global access", () => {
  const access = { isSuperAdmin: false, permissions: ["*"] };
  assert.equal(hasPermissionAccess(access, "finance.manage"), false);
  assert.equal(hasPermissionAccess(access, "*"), false);
});

test("invalid permission keys and malformed assignments fail closed", () => {
  assert.equal(hasPermissionAccess({ isSuperAdmin: false, permissions: ["finance.view"] }, ""), false);
  assert.equal(hasPermissionAccess({ isSuperAdmin: false, permissions: null }, "finance.view"), false);
  assert.equal(hasPermissionAccess({ isSuperAdmin: false, permissions: [] }, "finance.view"), false);
});

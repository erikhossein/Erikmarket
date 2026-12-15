import test from "node:test";
import assert from "node:assert/strict";
import {
  canEditRolePermissions,
  canChangeStaffStatus,
  roleHasRestrictedPermissions,
} from "../src/lib/role-security.mjs";

test("non-superadmins cannot edit permissions on a role assigned to themselves", () => {
  assert.equal(canEditRolePermissions({ isSuperAdmin: false, isAssignedToActor: true }), false);
});

test("non-superadmins can edit roles they are not assigned to", () => {
  assert.equal(canEditRolePermissions({ isSuperAdmin: false, isAssignedToActor: false }), true);
});

test("superadmins can edit any role permissions", () => {
  assert.equal(canEditRolePermissions({ isSuperAdmin: true, isAssignedToActor: true }), true);
});

test("sensitive permissions are detected", () => {
  assert.equal(roleHasRestrictedPermissions(["orders.view", "staff.manage"]), true);
  assert.equal(roleHasRestrictedPermissions(["orders.view", "finance.view"]), false);
});

test("invalid permission collections are not treated as restricted", () => {
  assert.equal(roleHasRestrictedPermissions(null), false);
  assert.equal(roleHasRestrictedPermissions("staff.manage"), false);
});

test("staff cannot suspend their own account", () => {
  assert.equal(canChangeStaffStatus({ actorId: "user-1", targetId: "user-1", action: "SUSPEND" }), false);
});

test("staff can change another staff member status", () => {
  assert.equal(canChangeStaffStatus({ actorId: "user-1", targetId: "user-2", action: "SUSPEND" }), true);
  assert.equal(canChangeStaffStatus({ actorId: "user-1", targetId: "user-1", action: "ACTIVATE" }), true);
});

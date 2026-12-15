export const RESTRICTED_ROLE_PERMISSIONS = new Set(["staff.manage", "settings.manage"]);

export function canEditRolePermissions({ isSuperAdmin, isAssignedToActor }) {
  return isSuperAdmin === true || isAssignedToActor !== true;
}

export function roleHasRestrictedPermissions(permissionKeys) {
  return Array.isArray(permissionKeys) && permissionKeys.some(key =>
    RESTRICTED_ROLE_PERMISSIONS.has(key)
  );
}

export function canChangeStaffStatus({ actorId, targetId, action }) {
  return !(actorId === targetId && action === "SUSPEND");
}

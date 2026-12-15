export function hasPermissionAccess({ isSuperAdmin, permissions }, key) {
  if (typeof key !== "string" || !key.trim()) return false;
  if (isSuperAdmin === true) return true;
  if (!Array.isArray(permissions)) return false;
  // A wildcard stored in a staff role must never grant platform-wide access.
  return permissions.includes(key);
}

export interface PermissionAccess {
  isSuperAdmin: boolean;
  permissions: string[];
}

export function hasPermissionAccess(access: PermissionAccess, key: string): boolean;

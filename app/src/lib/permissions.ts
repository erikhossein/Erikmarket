import { getSession } from "@/lib/auth";
import { hasPermissionAccess } from "@/lib/permission-access.mjs";
import { prisma } from "@/lib/prisma";

export async function getUserPermissions() {
  const session = await getSession();

  if (!session?.userId) {
    return { user: null, permissions: [] as string[], isSuperAdmin: false };
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      status: true
    }
  });

  if (!user || user.status !== "ACTIVE") {
    return { user: null, permissions: [], isSuperAdmin: false };
  }

  const configuredEmail =
    process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();

  const isSuperAdmin =
    !!configuredEmail &&
    user.email?.toLowerCase() === configuredEmail;

  if (isSuperAdmin) {
    return { user, permissions: ["*"], isSuperAdmin: true };
  }

  if (user.role !== "STAFF") {
    return { user, permissions: [], isSuperAdmin: false };
  }

  const assignments = await prisma.userStaffRole.findMany({
    where: { userId: user.id },
    include: {
      role: {
        include: {
          permissions: {
            include: { permission: true }
          }
        }
      }
    }
  });

  const permissions = [
    ...new Set(
      assignments.flatMap(item =>
        item.role.permissions.map(
          entry => entry.permission.key
        )
      )
    )
  ];

  return { user, permissions, isSuperAdmin: false };
}

export async function hasPermission(key: string) {
  const access = await getUserPermissions();

  return hasPermissionAccess(access, key);
}

export async function requirePermission(key: string) {
  const access = await getUserPermissions();

  if (!access.user) {
    throw new Error("UNAUTHORIZED");
  }

  if (!hasPermissionAccess(access, key)) {
    throw new Error("FORBIDDEN");
  }

  return access.user;
}

import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getUserPermissions, requirePermission } from "@/lib/permissions";
import { getSession } from "@/lib/auth";
import { getAdminApiErrorStatus } from "@/lib/admin-api-errors.mjs";
import { canEditRolePermissions, roleHasRestrictedPermissions } from "@/lib/role-security.mjs";


async function readRequestBody(request: Request): Promise<any | null> {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 16 * 1024) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  try {
    const raw = Buffer.concat(chunks).toString("utf8");
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value as any : null;
  } catch { return null; }
}
const catalog = [
  ["dashboard.view", "مشاهده داشبورد"],
  ["products.view", "مشاهده محصولات"],
  ["products.manage", "مدیریت محصولات"],
  ["products.approve", "تأیید محصولات"],
  ["sellers.view", "مشاهده فروشندگان"],
  ["sellers.manage", "مدیریت فروشندگان"],
  ["customers.view", "مشاهده مشتریان"],
  ["customers.manage", "مدیریت مشتریان"],
  ["orders.view", "مشاهده سفارش‌ها"],
  ["orders.manage", "مدیریت سفارش‌ها"],
  ["finance.view", "مشاهده امور مالی"],
  ["finance.manage", "مدیریت امور مالی"],
  ["content.view", "مشاهده محتوا، بنرها و رسانه‌ها"],
  ["staff.view", "مشاهده کارکنان"],
  ["staff.manage", "مدیریت کارکنان و نقش‌ها"],
  ["content.manage", "مدیریت محتوا و سئو"],
  ["appearance.manage", "مدیریت ظاهر سایت"],
  ["settings.manage", "مدیریت تنظیمات سایت"]
];


export async function GET() {
  try {
    await requirePermission("staff.manage");

    await Promise.all(catalog.map(([key, description]) =>
      prisma.permission.upsert({
        where: { key },
        update: { description },
        create: { key, description }
      })
    ));

    const [roles, permissions, staff] = await Promise.all([
      prisma.staffRole.findMany({
        include: {
          permissions: { include: { permission: true } },
          users: {
            include: {
              user: {
                select: { id: true, name: true, email: true, status: true }
              }
            }
          }
        },
        orderBy: { name: "asc" }
      }),
      prisma.permission.findMany({ orderBy: { key: "asc" } }),
      prisma.user.findMany({
        where: { role: "STAFF" },
        select: { id: true, name: true, email: true, status: true },
        orderBy: { name: "asc" }
      })
    ]);

    return NextResponse.json({
      success: true, roles, permissions, staff
    });
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json(
      { success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : "دریافت نقش‌ها ناموفق بود" },
      { status }
    );
  }
}

export async function POST(request: Request) {
  try {
    await requirePermission("staff.manage");
    const access = await getUserPermissions();
    const session = await getSession();
    if (!session) throw new Error("UNAUTHORIZED");
    const body = await readRequestBody(request);
    if (!body) return NextResponse.json({ success: false, error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    const action = String(body.action || "");

    if (action === "CREATE_ROLE") {
      const name = String(body.name || "").trim();
      if (!name || name.length > 60) {
        return NextResponse.json({ success: false, message: "نام نقش نامعتبر است" }, { status: 400 });
      }

      const role = await prisma.$transaction(async tx => {
        const created = await tx.staffRole.create({
          data: {
            name,
            description: String(body.description || "").trim() || null
          }
        });
        await tx.adminLog.create({
          data: {
            actorId: session.userId,
            action: "ROLE_CREATED",
            targetType: "STAFF_ROLE",
            targetId: created.id,
            details: { name: created.name }
          }
        });
        return created;
      });
      return NextResponse.json({ success: true, role });
    }

    if (action === "UPDATE_ROLE") {
      const roleId = String(body.roleId || "");
      const name = String(body.name || "").trim();

      if (!roleId || !name || name.length > 60) {
        return NextResponse.json({ success: false, message: "اطلاعات نقش نامعتبر است" }, { status: 400 });
      }

      const role = await prisma.$transaction(async tx => {
        const updated = await tx.staffRole.update({
          where: { id: roleId },
          data: {
            name,
            description: String(body.description || "").trim() || null
          }
        });
        await tx.adminLog.create({
          data: {
            actorId: session.userId,
            action: "ROLE_UPDATED",
            targetType: "STAFF_ROLE",
            targetId: updated.id,
            details: { name: updated.name }
          }
        });
        return updated;
      });
      return NextResponse.json({ success: true, role });
    }

    if (action === "DELETE_ROLE") {
      const roleId = String(body.roleId || "");
      if (!roleId) {
        return NextResponse.json({ success: false, message: "شناسه نقش لازم است" }, { status: 400 });
      }

      await prisma.$transaction(async tx => {
        const role = await tx.staffRole.findUnique({
          where: { id: roleId },
          include: {
            permissions: { include: { permission: { select: { key: true } } } },
            users: { select: { userId: true } }
          }
        });
        if (!role) throw new Error("ROLE_NOT_FOUND");

        if (!access.isSuperAdmin) {
          if (role.users.some(item => item.userId === session.userId)) {
            throw new Error("SELF_ROLE_DELETE");
          }
          if (roleHasRestrictedPermissions(role.permissions.map(item => item.permission.key))) {
            throw new Error("RESTRICTED_ROLE_DELETE");
          }
        }

        await tx.userStaffRole.deleteMany({ where: { roleId } });
        await tx.staffRolePermission.deleteMany({ where: { roleId } });
        await tx.staffRole.delete({ where: { id: roleId } });
        await tx.adminLog.create({
          data: {
            actorId: session.userId,
            action: "ROLE_DELETED",
            targetType: "STAFF_ROLE",
            targetId: roleId,
            details: {}
          }
        });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return NextResponse.json({ success: true });
    }

    if (action === "SAVE_PERMISSIONS") {
      const roleId = String(body.roleId || "");
      const keys = Array.isArray(body.permissionKeys)
        ? body.permissionKeys.filter((key: unknown) =>
            typeof key === "string" &&
            catalog.some(item => item[0] === key) &&
            (access.isSuperAdmin || !roleHasRestrictedPermissions([key]))
          )
        : [];

      if (!access.isSuperAdmin && roleHasRestrictedPermissions(body.permissionKeys)) {
        return NextResponse.json({ success: false, message: "اعطای دسترسی‌های حساس فقط توسط سوپر ادمین مجاز است" }, { status: 403 });
      }

      if (!roleId) {
        return NextResponse.json({ success: false, message: "شناسه نقش لازم است" }, { status: 400 });
      }

      const permissions = await prisma.permission.findMany({
        where: { key: { in: keys } },
        select: { id: true }
      });

      await prisma.$transaction(async tx => {
        const role = await tx.staffRole.findUnique({ where: { id: roleId }, select: { id: true } });
        if (!role) throw new Error("ROLE_NOT_FOUND");
        if (!access.isSuperAdmin) {
          const selfAssignment = await tx.userStaffRole.findUnique({
            where: { userId_roleId: { userId: session.userId, roleId } },
            select: { userId: true }
          });
          if (!canEditRolePermissions({ isSuperAdmin: access.isSuperAdmin, isAssignedToActor: Boolean(selfAssignment) })) {
            throw new Error("SELF_ROLE_PERMISSION_UPDATE");
          }
        }
        await tx.staffRolePermission.deleteMany({ where: { roleId } });
        if (permissions.length) {
          await tx.staffRolePermission.createMany({
            data: permissions.map(permission => ({
              roleId,
              permissionId: permission.id
            }))
          });
        }
        await tx.adminLog.create({
          data: {
            actorId: session.userId,
            action: "ROLE_PERMISSIONS_UPDATED",
            targetType: "STAFF_ROLE",
            targetId: roleId,
            details: { permissionKeys: keys }
          }
        });
      });
      return NextResponse.json({ success: true });
    }

    if (action === "ASSIGN_ROLE" || action === "REMOVE_ROLE") {
      const userId = String(body.userId || "");
      const roleId = String(body.roleId || "");

      if (!access.isSuperAdmin && userId === session.userId) {
        return NextResponse.json({ success: false, message: "تغییر نقش حساب کاربری خودتان مجاز نیست" }, { status: 403 });
      }

      const staff = await prisma.user.findFirst({
        where: { id: userId, role: "STAFF" },
        select: { id: true }
      });

      if (!staff || !roleId) {
        return NextResponse.json({ success: false, message: "کارمند یا نقش معتبر نیست" }, { status: 404 });
      }

      await prisma.$transaction(async tx => {
        if (action === "ASSIGN_ROLE") {
          const role = await tx.staffRole.findUnique({
            where: { id: roleId },
            include: { permissions: { include: { permission: { select: { key: true } } } } }
          });
          if (!role) throw new Error("ROLE_NOT_FOUND");

          const hasRestrictedPermission = roleHasRestrictedPermissions(
            role.permissions.map(item => item.permission.key)
          );
          if (!access.isSuperAdmin && hasRestrictedPermission) {
            throw new Error("RESTRICTED_ROLE_ASSIGNMENT");
          }

          await tx.userStaffRole.upsert({
            where: { userId_roleId: { userId, roleId } },
            update: {},
            create: { userId, roleId }
          });
        } else {
          await tx.userStaffRole.deleteMany({ where: { userId, roleId } });
        }

        await tx.adminLog.create({
          data: {
            actorId: session.userId,
            action: action === "ASSIGN_ROLE" ? "ROLE_ASSIGNED" : "ROLE_REMOVED",
            targetType: "STAFF",
            targetId: userId,
            details: { roleId }
          }
        });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json(
      { success: false, message: "عملیات ناشناخته است" },
      { status: 400 }
    );
  } catch (error) {
    if (error instanceof Error && error.message === "SELF_ROLE_DELETE") {
      return NextResponse.json(
        { success: false, message: "حذف نقشی که خودتان عضو آن هستید مجاز نیست" },
        { status: 403 }
      );
    }
    if (error instanceof Error && error.message === "RESTRICTED_ROLE_DELETE") {
      return NextResponse.json(
        { success: false, message: "حذف نقش دارای دسترسی‌های حساس فقط توسط سوپر ادمین مجاز است" },
        { status: 403 }
      );
    }
    if (error instanceof Error && error.message === "RESTRICTED_ROLE_ASSIGNMENT") {
      return NextResponse.json(
        { success: false, message: "اختصاص نقشی با دسترسی‌های حساس فقط توسط سوپر ادمین مجاز است" },
        { status: 403 }
      );
    }
    if (error instanceof Error && error.message === "SELF_ROLE_PERMISSION_UPDATE") {
      return NextResponse.json(
        { success: false, message: "ویرایش دسترسی‌های نقشی که خودتان عضو آن هستید فقط توسط سوپر ادمین مجاز است" },
        { status: 403 }
      );
    }
    if (error instanceof Error && error.message === "ROLE_NOT_FOUND") {
      return NextResponse.json(
        { success: false, message: "نقش موردنظر پیدا نشد" },
        { status: 404 }
      );
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json(
        { success: false, message: "اطلاعات هم‌زمان تغییر کرده است؛ دوباره تلاش کنید" },
        { status: 409 }
      );
    }
    console.error("ROLE API ERROR:", error);
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json(
      {
        success: false,
        message: status === 401
          ? "ابتدا وارد حساب شوید"
          : status === 403
            ? "دسترسی غیرمجاز"
            : status === 404
              ? "منبع درخواستی پیدا نشد"
              : status === 409
                ? "اطلاعات هم‌زمان تغییر کرده است؛ دوباره تلاش کنید"
                : "عملیات نقش‌ها ناموفق بود",
      },
      { status }
    );
  }
}

import { NextResponse } from "next/server";
import { Prisma, StockMovementType } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getAdminApiErrorStatus } from "@/lib/admin-api-errors.mjs";
import { getSession } from "@/lib/auth";

async function readInventoryBody(request: Request): Promise<Record<string, unknown> | null> {
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > 16 * 1024) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === "object" && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

export async function GET() {
  try {
    await requirePermission("products.view");

    const [products, movements] = await Promise.all([
      prisma.product.findMany({
        select: {
          id: true,
          name: true,
          sku: true,
          stock: true,
          status: true,
          category: { select: { name: true } }
        },
        orderBy: { updatedAt: "desc" }
      }),
      prisma.stockMovement.findMany({
        take: 100,
        include: {
          product: { select: { name: true, sku: true } },
          actor: { select: { name: true, email: true } }
        },
        orderBy: { createdAt: "desc" }
      })
    ]);

    return NextResponse.json({
      success: true,
      products,
      movements,
      summary: {
        totalProducts: products.length,
        outOfStock: products.filter(p => p.stock <= 0).length,
        lowStock: products.filter(p => p.stock > 0 && p.stock <= 5).length,
        totalStock: products.reduce((sum, p) => sum + p.stock, 0)
      }
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : "دریافت اطلاعات انبار ناموفق بود" }, { status });
  }
}

export async function POST(request: Request) {
  try {
    await requirePermission("products.manage");
    const session = await getSession();
    if (!session) throw new Error("UNAUTHORIZED");

    const body = await readInventoryBody(request);
    if (!body) return NextResponse.json({ success: false, message: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    const productId = String(body.productId || "");
    const type = String(body.type || "");
    const quantity = Number(body.quantity);
    const reason = String(body.reason || "").trim();
    const note = String(body.note || "").trim();

    if (
      !productId ||
      !["IN", "OUT", "ADJUSTMENT"].includes(type) ||
      !Number.isSafeInteger(quantity) ||
      quantity < 0 ||
      !reason ||
      reason.length > 200 ||
      note.length > 1000
    ) {
      return NextResponse.json(
        { success: false, message: "اطلاعات عملیات انبار معتبر نیست" },
        { status: 400 }
      );
    }

    if (type !== "ADJUSTMENT" && quantity < 1) {
      return NextResponse.json(
        { success: false, message: "تعداد باید حداقل یک باشد" },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async tx => {
      const product = await tx.product.findUnique({
        where: { id: productId },
        select: { id: true, stock: true }
      });

      if (!product) throw new Error("PRODUCT_NOT_FOUND");

      const previousStock = product.stock;
      const newStock =
        type === "IN" ? previousStock + quantity :
        type === "OUT" ? previousStock - quantity :
        quantity;

      if (!Number.isSafeInteger(newStock) || newStock < 0) {
        throw new Error("INVALID_STOCK");
      }

      const stockUpdate = await tx.product.updateMany({
        where: { id: productId, stock: previousStock },
        data: { stock: newStock }
      });
      if (stockUpdate.count !== 1) throw new Error("STOCK_UPDATE_CONFLICT");

      const updated = await tx.product.findUniqueOrThrow({
        where: { id: productId }
      });

      const movement = await tx.stockMovement.create({
        data: {
          productId,
          actorId: session.userId,
          type: type as StockMovementType,
          quantity: type === "ADJUSTMENT"
            ? Math.abs(newStock - previousStock)
            : quantity,
          previousStock,
          newStock,
          reason,
          note: note || null
        }
      });

      await tx.adminLog.create({
        data: {
          actorId: session.userId,
          action: "INVENTORY_MOVEMENT",
          targetType: "PRODUCT",
          targetId: productId,
          details: `${type}: ${previousStock} -> ${newStock}; ${reason}`
        }
      });

      return { product: updated, movement };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const isConflict = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034";
    const status =
      message === "UNAUTHORIZED" ? 401 : message === "FORBIDDEN" ? 403 :
      message === "PRODUCT_NOT_FOUND" ? 404 :
      message === "INVALID_STOCK" ? 400 :
      message === "STOCK_UPDATE_CONFLICT" || isConflict ? 409 :
      500;

    return NextResponse.json({
      success: false,
      message: status === 404 ? "محصول پیدا نشد" :
        status === 400 ? "موجودی نمی‌تواند منفی باشد" :
        status === 409 ? "هم‌زمان موجودی تغییر کرده است؛ اطلاعات را تازه‌سازی و دوباره تلاش کنید" :
        "عملیات انبار ناموفق بود"
    }, { status });
  }
}

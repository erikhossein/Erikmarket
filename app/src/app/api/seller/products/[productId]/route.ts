import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readLimitedJsonObject } from "@/lib/read-limited-json.mjs";
import { sellerProductEditMode } from "@/lib/seller-product-edit-policy.mjs";

type Context = { params: Promise<{ productId: string }> };
const fail = (message: string, status = 400) => NextResponse.json({ success: false, message }, { status });

export async function PATCH(request: Request, context: Context) {
  try {
    const session = await getSession();
    if (!session?.userId) return fail("ابتدا وارد حساب کاربری شوید.", 401);
    const { productId } = await context.params;
    if (!productId || productId.length > 100) return fail("شناسه محصول معتبر نیست.");

    const seller = await prisma.sellerProfile.findFirst({
      where: { userId: session.userId, status: "APPROVED", user: { status: "ACTIVE" } },
      select: { id: true },
    });
    if (!seller) return fail("دسترسی فروشنده تأییدشده لازم است.", 403);

    const body = await readLimitedJsonObject(request, 64 * 1024);
    if (!body) return fail("اطلاعات ارسالی نامعتبر یا بیش از حد بزرگ است.");
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const categoryId = typeof body.categoryId === "string" ? body.categoryId : "";
    const price = Number(body.price);
    const compareAtPrice = body.compareAtPrice === "" || body.compareAtPrice == null ? null : Number(body.compareAtPrice);
    const stock = Number(body.stock);
    const attributes = Array.isArray(body.attributes) ? body.attributes : [];

    if (!name || name.length > 180 || description.length > 20000 || !categoryId ||
      !Number.isFinite(price) || price <= 0 ||
      (compareAtPrice !== null && (!Number.isFinite(compareAtPrice) || compareAtPrice < price)) ||
      !Number.isInteger(stock) || stock < 0 || stock > 1000000 || attributes.length > 100) {
      return fail("اطلاعات محصول معتبر نیست.");
    }

    const product = await prisma.product.findFirst({
      where: { id: productId, sellerId: seller.id },
      select: { id: true, status: true, stock: true },
    });
    if (!product) return fail("محصول پیدا نشد یا متعلق به فروشگاه شما نیست.", 404);
    const editMode = sellerProductEditMode(product.status);
    if (editMode === "LOCKED") return fail(product.status === "PENDING_REVIEW" ? "این محصول در انتظار بررسی مدیر است؛ پس از تعیین نتیجه می‌توانید دوباره ویرایش کنید." : "محصول بایگانی‌شده قابل ویرایش نیست.", 409);

    const category = await prisma.category.findFirst({ where: { id: categoryId, isActive: true }, select: { id: true } });
    if (!category) return fail("دسته‌بندی فعال پیدا نشد.");
    const categoryAttributes = await prisma.categoryAttribute.findMany({
      where: { categoryId, isActive: true },
      select: { id: true, name: true, isRequired: true, type: true, options: true },
    });
    const supplied = new Map<string, string>();
    for (const item of attributes) {
      if (!item || typeof item.attributeId !== "string" || typeof item.value !== "string") return fail("ویژگی محصول معتبر نیست.");
      supplied.set(item.attributeId, item.value.trim());
    }
    for (const attribute of categoryAttributes) {
      const value = supplied.get(attribute.id) || "";
      if (attribute.isRequired && !value) return fail(`ویژگی «${attribute.name}» الزامی است.`);
      if (value && attribute.type === "NUMBER" && !Number.isFinite(Number(value))) return fail(`مقدار «${attribute.name}» باید عددی باشد.`);
      if (value && attribute.type === "SELECT" && Array.isArray(attribute.options) && !attribute.options.some((option) => option === value)) return fail(`گزینه «${attribute.name}» معتبر نیست.`);
    }
    const allowed = new Set(categoryAttributes.map((item) => item.id));
    if ([...supplied.keys()].some((id) => !allowed.has(id))) return fail("یکی از ویژگی‌ها متعلق به دسته‌بندی انتخاب‌شده نیست.");
    const values = [...supplied.entries()].filter(([, value]) => value).map(([attributeId, value]) => ({ attributeId, value }));

    if (editMode === "REVISION") {
      const revision = await prisma.$transaction(async (tx) => {
        const pending = await tx.productRevision.findFirst({
          where: { productId, status: "PENDING" }, select: { id: true },
        });
        if (pending) return null;
        return tx.productRevision.create({
          data: {
            productId, submittedById: session.userId, categoryId, name,
            description: description || null, price: String(price),
            compareAtPrice: compareAtPrice === null ? null : String(compareAtPrice),
            stock, status: "PENDING", attributeValues: values,
          },
          select: { id: true, status: true, createdAt: true },
        });
      }, { isolationLevel: "Serializable" });
      if (!revision) return fail("برای این محصول یک درخواست ویرایش در انتظار بررسی وجود دارد.", 409);
      return NextResponse.json({ success: true, message: "درخواست ویرایش برای بررسی مدیر ارسال شد.", revision }, { status: 201 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.product.update({
        where: { id: productId },
        data: {
          categoryId, name, description: description || null, status: "PENDING_REVIEW",
          price: String(price), compareAtPrice: compareAtPrice === null ? null : String(compareAtPrice), stock,
          attributeValues: {
            deleteMany: {},
            create: values,
          },
        },
        select: { id: true, name: true, status: true, price: true, stock: true, updatedAt: true },
      });
      if (stock !== product.stock) {
        await tx.stockMovement.create({
          data: {
            productId, actorId: session.userId, type: "ADJUSTMENT",
            quantity: Math.abs(stock - product.stock), previousStock: product.stock,
            newStock: stock, reason: "SELLER_PRODUCT_EDIT", note: "اصلاح موجودی از پنل فروشنده",
          },
        });
      }
      return result;
    }, { isolationLevel: "Serializable" });
    return NextResponse.json({ success: true, message: "اطلاعات محصول به‌روزرسانی شد.", product: updated });
  } catch (error) {
    console.error("SELLER_PRODUCT_PATCH:", error);
    if (error && typeof error === "object" && "code" in error && (error.code === "P2034" || error.code === "P2002")) return fail("هم‌زمان با درخواست دیگری تغییراتی روی محصول ثبت شده است؛ دوباره تلاش کنید.", 409);
    return fail("ویرایش محصول ناموفق بود.", 500);
  }
}

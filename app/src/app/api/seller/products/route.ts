import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readLimitedJsonObject } from "@/lib/read-limited-json.mjs";

const jsonError = (message: string, status = 400) =>
  NextResponse.json({ success: false, message }, { status });

export async function GET() {
  try {
    const session = await getSession();
    if (!session?.userId) return jsonError("ابتدا وارد حساب کاربری شوید.", 401);

    const seller = await prisma.sellerProfile.findFirst({
      where: { userId: session.userId, status: "APPROVED", user: { status: "ACTIVE" } },
      select: { id: true },
    });
    if (!seller) return jsonError("دسترسی فروشنده تأییدشده لازم است.", 403);

    const [products, categories, brands] = await Promise.all([prisma.product.findMany({
      where: { sellerId: seller.id },
      select: {
        id: true, name: true, slug: true, sku: true, description: true, price: true,
        compareAtPrice: true, stock: true, status: true, createdAt: true, updatedAt: true,
        category: { select: { id: true, name: true } },
        attributeValues: { select: { attributeId: true, value: true } },
        brand: { select: { id: true, name: true } },
        images: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 5, select: { id: true, url: true, altText: true, isPrimary: true } },
        revisions: { where: { status: "PENDING" }, orderBy: { createdAt: "desc" }, take: 1, select: { id: true, createdAt: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 200,
    }), prisma.category.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, attributes: { where: { isActive: true }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true, type: true, isRequired: true, options: true } } },
    }), prisma.brand.findMany({
      where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true },
    })]);

    return NextResponse.json({ success: true, products, categories, brands }, {
      headers: { "Cache-Control": "private, no-store, max-age=0" },
    });
  } catch (error) {
    console.error("SELLER_PRODUCTS_GET:", error);
    return jsonError("دریافت محصولات فروشگاه ناموفق بود.", 500);
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session?.userId) return jsonError("ابتدا وارد حساب کاربری شوید.", 401);

    const seller = await prisma.sellerProfile.findFirst({
      where: { userId: session.userId, status: "APPROVED", user: { status: "ACTIVE" } },
      select: { id: true },
    });
    if (!seller) return jsonError("دسترسی فروشنده تأییدشده لازم است.", 403);

    const body = await readLimitedJsonObject(request, 64 * 1024);
    if (!body) return jsonError("اطلاعات ارسالی نامعتبر یا بیش از حد بزرگ است.");

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const slug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
    const categoryId = typeof body.categoryId === "string" ? body.categoryId : "";
    const brandId = typeof body.brandId === "string" && body.brandId ? body.brandId : null;
    const sku = typeof body.sku === "string" && body.sku.trim() ? body.sku.trim() : null;
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const price = Number(body.price);
    const compareAtPrice = body.compareAtPrice === "" || body.compareAtPrice == null ? null : Number(body.compareAtPrice);
    const stock = Number(body.stock ?? 0);
    const images = Array.isArray(body.images) ? body.images : [];
    const attributes = Array.isArray(body.attributes) ? body.attributes : [];

    if (!name || name.length > 180 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 180 ||
      !categoryId || !Number.isFinite(price) || price <= 0 ||
      (compareAtPrice !== null && (!Number.isFinite(compareAtPrice) || compareAtPrice < price)) ||
      !Number.isInteger(stock) || stock < 0 || stock > 1000000 ||
      description.length > 20000 || images.length > 10 || attributes.length > 100) {
      return jsonError("اطلاعات محصول معتبر نیست.");
    }

    const normalizedImages: Array<{ url: string; altText: string | null }> = [];
    for (const image of images) {
      if (!image || typeof image.url !== "string") return jsonError("تصویر محصول معتبر نیست.");
      let parsed: URL;
      try { parsed = new URL(image.url); } catch { return jsonError("نشانی تصویر معتبر نیست."); }
      if (!["https:", "http:"].includes(parsed.protocol) || image.url.length > 2048) return jsonError("نشانی تصویر معتبر نیست.");
      normalizedImages.push({ url: image.url, altText: typeof image.altText === "string" ? image.altText.slice(0, 250) : null });
    }

    const [category, brand, existingSlug, existingSku] = await Promise.all([
      prisma.category.findFirst({ where: { id: categoryId, isActive: true }, select: { id: true } }),
      brandId ? prisma.brand.findFirst({ where: { id: brandId, isActive: true }, select: { id: true } }) : Promise.resolve(null),
      prisma.product.findUnique({ where: { slug }, select: { id: true } }),
      sku ? prisma.product.findUnique({ where: { sku }, select: { id: true } }) : Promise.resolve(null),
    ]);
    if (!category) return jsonError("دسته‌بندی فعال پیدا نشد.");
    if (brandId && !brand) return jsonError("برند فعال پیدا نشد.");
    if (existingSlug || existingSku) return jsonError("نامک یا کد محصول قبلاً استفاده شده است.", 409);

    const categoryAttributes = await prisma.categoryAttribute.findMany({
      where: { categoryId, isActive: true },
      select: { id: true, name: true, isRequired: true, type: true, options: true },
    });
    const supplied = new Map<string, string>();
    for (const item of attributes) {
      if (!item || typeof item.attributeId !== "string") return jsonError("ویژگی محصول معتبر نیست.");
      supplied.set(item.attributeId, String(item.value ?? "").trim());
    }
    for (const attribute of categoryAttributes) {
      const value = supplied.get(attribute.id) || "";
      if (attribute.isRequired && !value) return jsonError(`ویژگی «${attribute.name}» الزامی است.`);
      if (value && attribute.type === "NUMBER" && !Number.isFinite(Number(value))) return jsonError(`مقدار «${attribute.name}» باید عددی باشد.`);
      if (value && attribute.type === "SELECT" && Array.isArray(attribute.options) && !attribute.options.some((option) => option === value)) return jsonError(`گزینه «${attribute.name}» معتبر نیست.`);
    }
    const validIds = new Set(categoryAttributes.map((item) => item.id));
    if ([...supplied.keys()].some((id) => !validIds.has(id))) return jsonError("یکی از ویژگی‌ها متعلق به دسته‌بندی انتخاب‌شده نیست.");
    const values = [...supplied.entries()].filter(([, value]) => value).map(([attributeId, value]) => ({ attributeId, value }));

    const product = await prisma.$transaction(async (tx) => tx.product.create({
      data: {
        sellerId: seller.id, categoryId, brandId, name, slug, sku,
        description: description || null, price: String(price),
        compareAtPrice: compareAtPrice === null ? null : String(compareAtPrice),
        stock, status: "PENDING_REVIEW",
        attributeValues: { create: values },
        images: { create: normalizedImages.map((image, index) => ({ ...image, sortOrder: index, isPrimary: index === 0 })) },
      },
      select: { id: true, name: true, slug: true, status: true, createdAt: true },
    }));

    return NextResponse.json({ success: true, message: "محصول برای بررسی و تأیید مدیر ارسال شد.", product }, { status: 201 });
  } catch (error) {
    console.error("SELLER_PRODUCTS_POST:", error);
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return jsonError("نامک یا کد محصول قبلاً ثبت شده است.", 409);
    return jsonError("ثبت محصول ناموفق بود.", 500);
  }
}

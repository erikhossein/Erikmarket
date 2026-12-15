import { NextResponse } from "next/server";
import { readLimitedJsonObject } from "@/lib/read-limited-json.mjs";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getAdminApiErrorStatus } from "@/lib/admin-api-errors.mjs";

async function readAdminProductBody(request: Request): Promise<Record<string, any> | null> {
  return readLimitedJsonObject(request, 64 * 1024);
}

export async function GET(request: Request) {
  try {
    await requirePermission("products.view");

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const search = searchParams.get("search")?.trim() || "";

    const where: any = {};

    if (
      status &&
      ["DRAFT", "PENDING_REVIEW", "APPROVED", "REJECTED", "ARCHIVED"].includes(status)
    ) {
      where.status = status;
    }

    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { slug: { contains: search, mode: "insensitive" } }
      ];
    }

    const products = await prisma.product.findMany({
      where,
      include: {
        seller: {
          select: {
            id: true,
            storeName: true,
            status: true,
            user: {
              select: { name: true, email: true }
            }
          }
        },
        category: true,
        brand: true,
        attributeValues: {
          include: { attribute: true }
        },
        revisions: {
          where: { status: "PENDING" },
          orderBy: { createdAt: "desc" }
        }
      },
      orderBy: { createdAt: "desc" },
      take: 500
    });

    return NextResponse.json({
      success: true,
      products
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("ADMIN_PRODUCTS_GET:", error);
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json(
      { success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : "دریافت محصولات ناموفق بود" },
      { status }
    );
  }
}


export async function POST(request: Request) {
  try {
    const admin = await requirePermission("products.manage");
    const body = await readAdminProductBody(request);
    if (!body) return NextResponse.json({ success: false, message: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });

    const sellerId = String(body.sellerId || "");
    const categoryId = String(body.categoryId || "");
    const brandId = typeof body.brandId === "string" && body.brandId ? body.brandId : null;
    const name = String(body.name || "").trim();
    const slug = String(body.slug || "").trim();
    const price = Number(body.price);
    const stock = Number(body.stock ?? 0);
    const attributes = Array.isArray(body.attributes) ? body.attributes : [];

    if (!sellerId || !categoryId || !name || !slug || !Number.isFinite(price) || price <= 0 || !Number.isInteger(stock) || stock < 0) {
      return NextResponse.json({ success: false, message: "اطلاعات محصول نامعتبر یا ناقص است" }, { status: 400 });
    }

    const [seller, category, brand, existing] = await Promise.all([
      prisma.sellerProfile.findFirst({ where: { id: sellerId, status: "APPROVED", user: { status: "ACTIVE" } } }),
      prisma.category.findFirst({ where: { id: categoryId, isActive: true } }),
      brandId ? prisma.brand.findFirst({ where: { id: brandId, isActive: true }, select: { id: true } }) : Promise.resolve(null),
      prisma.product.findUnique({ where: { slug }, select: { id: true } })
    ]);

    if (!seller) return NextResponse.json({ success: false, message: "فروشنده تأییدشده پیدا نشد" }, { status: 400 });
    if (!category) return NextResponse.json({ success: false, message: "دسته‌بندی فعال پیدا نشد" }, { status: 400 });
    if (brandId && !brand) return NextResponse.json({ success: false, message: "برند فعال پیدا نشد" }, { status: 400 });
    if (existing) return NextResponse.json({ success: false, message: "این نشانی محصول قبلاً استفاده شده است" }, { status: 409 });

    const categoryAttributes = await prisma.categoryAttribute.findMany({
      where: { categoryId, isActive: true },
      select: { id: true, name: true, isRequired: true, type: true, options: true }
    });

    const supplied = new Map(attributes.map((a: any) => [String(a.attributeId), String(a.value ?? "").trim()]));
    for (const attr of categoryAttributes) {
      const value = supplied.get(attr.id);
      if (attr.isRequired && !value) {
        return NextResponse.json({ success: false, message: `ویژگی «${attr.name}» الزامی است` }, { status: 400 });
      }
      if (value && attr.type === "NUMBER" && !Number.isFinite(Number(value))) {
        return NextResponse.json({ success: false, message: `مقدار «${attr.name}» باید عددی باشد` }, { status: 400 });
      }
      if (value && attr.type === "SELECT" && Array.isArray(attr.options) && !attr.options.includes(value)) {
        return NextResponse.json({ success: false, message: `گزینه انتخاب‌شده برای «${attr.name}» معتبر نیست` }, { status: 400 });
      }
    }

    const validIds = new Set(categoryAttributes.map(a => a.id));
    const values = attributes
      .filter((a: any) => validIds.has(String(a.attributeId)) && String(a.value ?? "").trim())
      .map((a: any) => ({ attributeId: String(a.attributeId), value: String(a.value).trim() }));

    const product = await prisma.$transaction(async tx => {
      const created = await tx.product.create({
        data: {
          sellerId,
          categoryId,
          brandId,
          name,
          slug,
          sku: body.sku ? String(body.sku).trim() : null,
          description: body.description ? String(body.description) : null,
          price: String(price),
          compareAtPrice: body.compareAtPrice ? String(body.compareAtPrice) : null,
          stock,
          status: "DRAFT",
          attributeValues: { create: values }
        },
        include: { category: true, brand: true, seller: true, attributeValues: true }
      });

      await tx.adminLog.create({
        data: {
          actorId: admin.id,
          action: "PRODUCT_CREATE",
          targetType: "Product",
          targetId: created.id,
          details: { productName: name, sellerId, categoryId }
        }
      });
      return created;
    });

    return NextResponse.json({ success: true, message: "محصول با موفقیت ایجاد شد", product }, { status: 201 });
  } catch (error) {
    console.error("ADMIN_PRODUCTS_POST:", error);
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "اجازه ساخت محصول را ندارید" : status === 404 ? "فروشنده، دسته‌بندی یا برند پیدا نشد" : status === 409 ? "شناسه یا نامک محصول تکراری است" : "ساخت محصول ناموفق بود" }, { status });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await readAdminProductBody(request);
    if (!body) return NextResponse.json({ success: false, message: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });

    const productId = String(body.productId || "");
    const action = String(body.action || "");
    const reviewActions = ["APPROVE", "REJECT", "REQUEST_CHANGES", "APPROVE_REVISION", "REJECT_REVISION"];
    const admin = await requirePermission(
      reviewActions.includes(action) ? "products.approve" : "products.manage"
    );
    const reason = String(body.reason || "").trim();

    if (!productId) {
      return NextResponse.json(
        { success: false, message: "شناسه محصول الزامی است" },
        { status: 400 }
      );
    }

    const product = await prisma.product.findUnique({
      where: { id: productId },
      select: {
        id: true,
        name: true,
        description: true,
        price: true,
        compareAtPrice: true,
        stock: true,
        status: true,
        categoryId: true,
        brandId: true,
        seller: {
          select: {
            status: true,
            user: { select: { status: true } }
          }
        }
      }
    });

    if (!product) {
      return NextResponse.json(
        { success: false, message: "محصول پیدا نشد" },
        { status: 404 }
      );
    }

    if (
      ["APPROVE", "APPROVE_REVISION"].includes(action) &&
      (product.seller.status !== "APPROVED" || product.seller.user.status !== "ACTIVE")
    ) {
      return NextResponse.json(
        { success: false, message: "محصول فروشنده غیرفعال قابل تأیید نیست" },
        { status: 409 }
      );
    }

    if (action === "EDIT") {
      const name = String(body.name || "").trim();
      const description = String(body.description || "").trim();
      const price = Number(body.price);
      const stock = Number(body.stock);
      const compareAtPrice =
        body.compareAtPrice === "" || body.compareAtPrice == null
          ? null
          : Number(body.compareAtPrice);

      const categoryId = String(body.categoryId || product.categoryId);
      const brandId = body.brandId === undefined
        ? product.brandId
        : (typeof body.brandId === "string" && body.brandId.trim() ? body.brandId.trim() : null);

      if (brandId && brandId !== product.brandId) {
        const brand = await prisma.brand.findFirst({
          where: { id: brandId, isActive: true },
          select: { id: true }
        });
        if (!brand) {
          return NextResponse.json(
            { success: false, message: "برند فعال و معتبر نیست" },
            { status: 400 }
          );
        }
      }

      if (body.categoryId) {
        const category = await prisma.category.findFirst({
          where: { id: categoryId, isActive: true },
          select: { id: true }
        });
        if (!category) {
          return NextResponse.json(
            { success: false, message: "دسته‌بندی معتبر نیست" },
            { status: 400 }
          );
        }
      }

      if (
        !name ||
        !Number.isFinite(price) ||
        price < 0 ||
        !Number.isInteger(stock) ||
        stock < 0 ||
        (compareAtPrice !== null &&
          (!Number.isFinite(compareAtPrice) || compareAtPrice < 0))
      ) {
        return NextResponse.json(
          { success: false, message: "اطلاعات محصول معتبر نیست" },
          { status: 400 }
        );
      }

      const attributesProvided = Array.isArray(body.attributes);
      const attributes = attributesProvided ? body.attributes : [];
      let values: { attributeId: string; value: string }[] = [];

      if (attributesProvided) {
        const categoryAttributes = await prisma.categoryAttribute.findMany({
          where: { categoryId, isActive: true },
          select: { id: true, name: true, isRequired: true, type: true, options: true }
        });

        const supplied = new Map(
          attributes.map((a: any) => [
            String(a.attributeId),
            String(a.value ?? "").trim()
          ])
        );

        for (const attr of categoryAttributes) {
          const value = supplied.get(attr.id);
          if (attr.isRequired && !value) {
            return NextResponse.json(
              { success: false, message: `ویژگی «${attr.name}» اجباری است` },
              { status: 400 }
            );
          }
          if (value && attr.type === "NUMBER" && !Number.isFinite(Number(value))) {
            return NextResponse.json(
              { success: false, message: `مقدار «${attr.name}» باید عددی باشد` },
              { status: 400 }
            );
          }
          if (value && attr.type === "SELECT" &&
              Array.isArray(attr.options) && !attr.options.includes(value)) {
            return NextResponse.json(
              { success: false, message: `گزینه انتخاب‌شده برای «${attr.name}» معتبر نیست` },
              { status: 400 }
            );
          }
        }

        const validIds = new Set(categoryAttributes.map(a => a.id));
        values = attributes
          .filter((a: any) =>
            validIds.has(String(a.attributeId)) &&
            String(a.value ?? "").trim()
          )
          .map((a: any) => ({
            attributeId: String(a.attributeId),
            value: String(a.value).trim()
          }));
      }

      const result = await prisma.$transaction(async tx => {
        let updated;

        if (product.status === "APPROVED") {
          const pending = await tx.productRevision.findFirst({
            where: { productId, status: "PENDING" },
            orderBy: { createdAt: "desc" }
          });

          const revisionData = {
            name,
            description: description || null,
            price,
            compareAtPrice,
            // Approved product inventory is managed only through the inventory
            // endpoint; never queue a stale stock snapshot in a product revision.
            stock: product.stock,
            status: "PENDING" as const,
            reviewNote: null,
            reviewedById: null,
            reviewedAt: null,
            ...(attributesProvided ? { attributeValues: values } : {})
          };

          if (pending) {
            updated = await tx.productRevision.update({
              where: { id: pending.id },
              data: {
                ...revisionData,
                categoryId: body.categoryId
                  ? categoryId
                  : (pending.categoryId || product.categoryId)
              }
            });
          } else {
            updated = await tx.productRevision.create({
              data: {
                productId,
                categoryId,
                submittedById: admin.id,
                ...revisionData
              }
            });
          }
        } else {
          const currentProduct = await tx.product.findUnique({
            where: { id: productId },
            select: { stock: true }
          });
          if (!currentProduct) throw new Error("PRODUCT_NOT_FOUND");

          const changed = await tx.product.updateMany({
            where: { id: productId, stock: currentProduct.stock },
            data: {
              name,
              categoryId,
              brandId,
              description: description || null,
              price,
              compareAtPrice,
              stock
            }
          });

          if (changed.count !== 1) {
            throw new Error("STOCK_CONFLICT");
          }

          updated = await tx.product.findUniqueOrThrow({ where: { id: productId } });

          if (currentProduct.stock !== stock) {
            await tx.stockMovement.create({
              data: {
                productId,
                actorId: admin.id,
                type: stock > currentProduct.stock ? "IN" : "OUT",
                quantity: Math.abs(stock - currentProduct.stock),
                previousStock: currentProduct.stock,
                newStock: stock,
                reason: "اصلاح موجودی توسط مدیر",
                note: "ویرایش محصول از پنل مدیریت"
              }
            });
          }

        if (attributesProvided) {
          await tx.productAttributeValue.deleteMany({ where: { productId } });

          if (values.length) {
            await tx.productAttributeValue.createMany({
              data: values.map(item => ({ productId, ...item }))
            });
          }
        }
        }

        if (product.status === "APPROVED" && body.brandId !== undefined) {
          await tx.product.update({ where: { id: productId }, data: { brandId } });
        }

        await tx.adminLog.create({
          data: {
            actorId: admin.id,
            action: "PRODUCT_EDIT",
            targetType: "Product",
            targetId: productId,
            details: {
              productName: name,
              brandId,
              revisionCreated: product.status === "APPROVED"
            }
          }
        });

        return updated;
      });

      return NextResponse.json({
        success: true,
        message: product.status === "APPROVED"
          ? "تغییرات مشخصات محصول برای بررسی ثبت شد؛ مدیریت موجودی از بخش انبار انجام می‌شود"
          : "محصول ویرایش شد",
        product: result
      });
    }

    if (["APPROVE_REVISION", "REJECT_REVISION"].includes(action)) {
      const revisionId = String(body.revisionId || "");

      if (!revisionId) {
        return NextResponse.json(
          { success: false, message: "شناسه تغییرات الزامی است" },
          { status: 400 }
        );
      }

      if (action === "REJECT_REVISION" && !reason) {
        return NextResponse.json(
          { success: false, message: "دلیل رد تغییرات الزامی است" },
          { status: 400 }
        );
      }

      const revision = await prisma.productRevision.findFirst({
        where: {
          id: revisionId,
          productId,
          status: "PENDING"
        }
      });

      if (!revision) {
        return NextResponse.json(
          { success: false, message: "تغییرات در انتظار بررسی پیدا نشد" },
          { status: 404 }
        );
      }

      await prisma.$transaction(async tx => {
        // Atomically claim the pending revision before applying it. Concurrent
        // approve/reject requests can no longer both act on the same revision.
        const claimed = await tx.productRevision.updateMany({
          where: { id: revisionId, productId, status: "PENDING" },
          data: {
            status: action === "APPROVE_REVISION" ? "APPROVED" : "REJECTED",
            reviewedById: admin.id,
            reviewedAt: new Date(),
            reviewNote: action === "REJECT_REVISION" ? reason : null
          }
        });
        if (claimed.count !== 1) throw new Error("REVISION_ALREADY_REVIEWED");

        if (action === "APPROVE_REVISION") {
          // Product revisions contain catalog fields only. Stock may have changed
          // since the revision was submitted due to sales or inventory operations,
          // so applying revision.stock here could overwrite the live inventory.
          await tx.product.update({
            where: { id: productId },
            data: {
              name: revision.name,
              description: revision.description,
              price: revision.price,
              compareAtPrice: revision.compareAtPrice,
              ...(revision.categoryId ? { categoryId: revision.categoryId } : {})
            }
          });

            if (Array.isArray(revision.attributeValues)) {
              const revisionAttributes = revision.attributeValues as Array<{
                attributeId: string;
                value: string;
              }>;

              await tx.productAttributeValue.deleteMany({
                where: { productId }
              });

              const validAttributes = revisionAttributes.filter(
                item => item &&
                  typeof item.attributeId === "string" &&
                  typeof item.value === "string"
              );

              if (validAttributes.length) {
                await tx.productAttributeValue.createMany({
                  data: validAttributes.map(item => ({
                    productId,
                    attributeId: item.attributeId,
                    value: item.value
                  }))
                });
              }
            }
        }

        await tx.adminLog.create({
          data: {
            actorId: admin.id,
            action: `PRODUCT_${action}`,
            targetType: "Product",
            targetId: productId,
            details: {
              revisionId,
              productName: revision.name,
              reason: reason || null
            }
          }
        });
      });

      return NextResponse.json({
        success: true,
        message: action === "APPROVE_REVISION"
          ? "تغییرات تأیید و روی محصول اعمال شد"
          : "تغییرات رد شد"
      });
    }

    const actions: Record<string, string> = {
      APPROVE: "APPROVED",
      REJECT: "REJECTED",
      REQUEST_CHANGES: "PENDING_REVIEW",
      ARCHIVE: "ARCHIVED",
      RESTORE: "DRAFT"
    };

    const newStatus = actions[action];

    if (!newStatus) {
      return NextResponse.json(
        { success: false, message: "عملیات نامعتبر است" },
        { status: 400 }
      );
    }

    if (
      ["REJECT", "REQUEST_CHANGES"].includes(action) &&
      !reason
    ) {
      return NextResponse.json(
        { success: false, message: "توضیحات این عملیات الزامی است" },
        { status: 400 }
      );
    }

    const updated = await prisma.$transaction(async tx => {
      // Compare-and-swap the previous status so concurrent review actions
      // cannot overwrite a decision made after the product was first read.
      const changed = await tx.product.updateMany({
        where: { id: productId, status: product.status },
        data: { status: newStatus as any }
      });

      if (changed.count !== 1) {
        throw new Error("PRODUCT_STATUS_CONFLICT");
      }

      const result = await tx.product.findUniqueOrThrow({
        where: { id: productId }
      });

      await tx.adminLog.create({
        data: {
          actorId: admin.id,
          action: `PRODUCT_${action}`,
          targetType: "Product",
          targetId: productId,
          details: {
            productName: product.name,
            previousStatus: product.status,
            newStatus,
            reason: reason || null
          }
        }
      });

      return result;
    });

    return NextResponse.json({
      success: true,
      message: "وضعیت محصول تغییر کرد",
      product: updated
    });
  } catch (error) {
    if (error instanceof Error && error.message === "REVISION_ALREADY_REVIEWED") {
      return NextResponse.json(
        { success: false, message: "این تغییرات قبلاً توسط مدیر دیگری بررسی شده است؛ فهرست را تازه‌سازی کنید." },
        { status: 409 }
      );
    }
    if (error instanceof Error && error.message === "PRODUCT_STATUS_CONFLICT") {
      return NextResponse.json(
        { success: false, message: "وضعیت محصول هم‌زمان توسط مدیر دیگری تغییر کرده است؛ فهرست را تازه‌سازی کنید." },
        { status: 409 }
      );
    }
    console.error("ADMIN_PRODUCTS_PATCH:", error);
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json(
      { success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : status === 404 ? "محصول یا نسخه تغییرات پیدا نشد" : status === 409 ? "تغییر هم‌زمان یا داده تکراری رخ داده است" : "تغییر وضعیت محصول ناموفق بود" },
      { status }
    );
  }
}

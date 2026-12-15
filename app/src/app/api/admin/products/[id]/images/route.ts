import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import type { ProductImage } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { getAdminApiErrorStatus } from "@/lib/admin-api-errors.mjs";
import { mkdir, writeFile, unlink } from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";
import { readLimitedJsonObject } from "@/lib/read-limited-json.mjs";

const dir = path.join(process.cwd(), "public/uploads/products");
const maxSize = 5 * 1024 * 1024;
const maxRequestSize = 52 * 1024 * 1024;

async function readBoundedFormData(request: Request): Promise<FormData | null> {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Buffer[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxRequestSize) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(Buffer.from(value));
  }
  const headers = new Headers(request.headers);
  headers.delete("content-length");
  headers.delete("transfer-encoding");
  const boundedRequest = new Request(request.url, {
    method: "POST",
    headers,
    body: Buffer.concat(chunks),
  });
  return boundedRequest.formData();
}

function validImage(buffer: Buffer) {
  return (
    (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) ||
    (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) ||
    (buffer.toString("ascii", 0, 4) === "RIFF" &&
     buffer.toString("ascii", 8, 12) === "WEBP")
  );
}


export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("products.view");
    const { id } = await context.params;

    const images = await prisma.productImage.findMany({
      where: { productId: id },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });

    return NextResponse.json({ success: true, images });
  } catch (error) {
    console.error("PRODUCT_IMAGE_LIST:", error);
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ error: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : "دریافت تصاویر ناموفق بود" }, { status });
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const writtenFiles: string[] = [];

  try {
    const admin = await requirePermission("products.manage");
    const { id } = await context.params;

    const product = await prisma.product.findUnique({ where: { id } });
    if (!product) return NextResponse.json({ error: "محصول پیدا نشد" }, { status: 404 });

    const contentLength = Number(request.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > 52 * 1024 * 1024) {
      return NextResponse.json({ error: "حجم درخواست آپلود بیش از حد مجاز است" }, { status: 413 });
    }

    const form = await readBoundedFormData(request);
    if (!form) {
      return NextResponse.json({ error: "بدنه درخواست آپلود بیش از ۵۲ مگابایت است یا خالی است" }, { status: 413 });
    }
    const files = [...form.getAll("files"), ...form.getAll("file")].filter(
      (item): item is File => item instanceof File
    );

    if (!files.length || files.length > 10)
      return NextResponse.json({ error: "تعداد تصاویر باید بین ۱ تا ۱۰ باشد" }, { status: 400 });

    if (files.some((file) => file.size === 0 || file.size > maxSize))
      return NextResponse.json({ error: "حجم هر تصویر باید بیشتر از صفر و حداکثر ۵ مگابایت باشد" }, { status: 400 });

    // Validate every file before writing any of them, so a bad later file
    // cannot leave a partially uploaded batch behind.
    const validated: Array<{ buffer: Buffer; filename: string; url: string }> = [];
    for (const file of files) {
      const buffer = Buffer.from(await file.arrayBuffer());
      if (!validImage(buffer))
        return NextResponse.json({ error: "فایل تصویر معتبر نیست" }, { status: 400 });

      const ext = buffer[0] === 0xff ? "jpg" :
        buffer[0] === 0x89 ? "png" : "webp";
      const filename = `${randomUUID()}.${ext}`;
      validated.push({ buffer, filename, url: `/uploads/products/${filename}` });
    }

    await mkdir(dir, { recursive: true });
    for (const item of validated) {
      const filePath = path.join(dir, item.filename);
      await writeFile(filePath, item.buffer, { flag: "wx" });
      writtenFiles.push(filePath);
    }

    // Count and insert under one serializable transaction to prevent two
    // concurrent upload batches from exceeding the per-product image limit.
    const images = await prisma.$transaction(async (tx) => {
      const count = await tx.productImage.count({ where: { productId: id } });
      if (count + validated.length > 20) {
        throw new Error("PRODUCT_IMAGE_LIMIT");
      }

      const created: ProductImage[] = [];
      for (const [index, item] of validated.entries()) {
        created.push(await tx.productImage.create({
          data: {
            productId: id,
            url: item.url,
            sortOrder: count + index,
            isPrimary: count === 0 && index === 0,
          },
        }));
      }
      await tx.adminLog.create({
        data: {
          actorId: admin.id,
          action: "PRODUCT_IMAGES_UPLOADED",
          targetType: "PRODUCT",
          targetId: id,
          details: { count: created.length, imageIds: created.map(image => image.id) },
        },
      });
      return created;
    }, { isolationLevel: "Serializable" });

    return NextResponse.json({ success: true, images });
  } catch (error) {
    await Promise.all(writtenFiles.map((filePath) => unlink(filePath).catch(() => {})));
    if (error instanceof Error && error.message === "PRODUCT_IMAGE_LIMIT") {
      return NextResponse.json({ error: "حداکثر ۲۰ تصویر برای هر محصول مجاز است" }, { status: 409 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json({ error: "آپلود هم‌زمان دیگری در حال انجام است؛ دوباره تلاش کنید" }, { status: 409 });
    }
    console.error("PRODUCT_IMAGE_UPLOAD:", error);
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({
      error: status === 401 ? "ابتدا وارد حساب شوید" :
        status === 403 ? "دسترسی غیرمجاز" :
        status === 404 ? "محصول پیدا نشد" :
        "خطا در آپلود تصاویر"
    }, { status });
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requirePermission("products.manage");
    const { id } = await context.params;
    const body = await readLimitedJsonObject(request, 16 * 1024);
    if (!body) return NextResponse.json({ success: false, error: "درخواست نامعتبر یا بیش از حد بزرگ است" }, { status: 400 });
    const imageId = body.imageId;
    if (typeof imageId !== "string" || imageId.length === 0 || imageId.length > 128) {
      return NextResponse.json({ success: false, error: "شناسه تصویر نامعتبر است" }, { status: 400 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const image = await tx.productImage.findFirst({
        where: { id: imageId, productId: id },
      });
      if (!image) return false;

      await tx.productImage.updateMany({
        where: { productId: id },
        data: { isPrimary: false },
      });
      await tx.productImage.update({
        where: { id: imageId },
        data: { isPrimary: true },
      });
      await tx.adminLog.create({
        data: {
          actorId: admin.id,
          action: "PRODUCT_PRIMARY_IMAGE_CHANGED",
          targetType: "PRODUCT",
          targetId: id,
          details: { imageId },
        },
      });
      return true;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if (!updated) return NextResponse.json({ error: "تصویر پیدا نشد" }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json({ error: "تغییر هم‌زمان دیگری انجام شد؛ دوباره تلاش کنید" }, { status: 409 });
    }
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ error: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : "خطا در انتخاب تصویر اصلی" }, { status });
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requirePermission("products.manage");
    const { id } = await context.params;
    const imageId = new URL(request.url).searchParams.get("imageId");

    const image = await prisma.$transaction(async (tx) => {
      const current = await tx.productImage.findFirst({
        where: { id: imageId || "", productId: id },
      });
      if (!current) return null;

      await tx.productImage.delete({ where: { id: current.id } });

      if (current.isPrimary) {
        const next = await tx.productImage.findFirst({
          where: { productId: id },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        });
        if (next) {
          await tx.productImage.update({
            where: { id: next.id },
            data: { isPrimary: true },
          });
        }
      }
      await tx.adminLog.create({
        data: {
          actorId: admin.id,
          action: "PRODUCT_IMAGE_DELETED",
          targetType: "PRODUCT",
          targetId: id,
          details: { imageId: current.id, wasPrimary: current.isPrimary },
        },
      });
      return current;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if (!image) return NextResponse.json({ error: "تصویر پیدا نشد" }, { status: 404 });

    const filename = path.basename(image.url);
    if (image.url === `/uploads/products/${filename}`) {
      await unlink(path.join(dir, filename)).catch(() => {});
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json({ error: "تغییر هم‌زمان دیگری انجام شد؛ دوباره تلاش کنید" }, { status: 409 });
    }
    const status = getAdminApiErrorStatus(error);
    return NextResponse.json({ error: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : "خطا در حذف تصویر" }, { status });
  }
}

import { NextResponse } from "next/server";
import type { ProductImage } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissions";
import { mkdir, writeFile, unlink } from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";


const dir = path.join(process.cwd(), "public/uploads/products");
const maxSize = 5 * 1024 * 1024;

function validImage(buffer: Buffer) {
  return (
    (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) ||
    (buffer[0] === 0x89 && buffer.toString("ascii", 1, 4) === "PNG") ||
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
    return NextResponse.json({ error: "دریافت تصاویر ناموفق بود" }, { status: 500 });
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("products.manage");
    const { id } = await context.params;

    const product = await prisma.product.findUnique({ where: { id } });
    if (!product) return NextResponse.json({ error: "محصول پیدا نشد" }, { status: 404 });

    const form = await request.formData();
    const files = [...form.getAll("files"), ...form.getAll("file")].filter(
      (item): item is File => item instanceof File
    );

    if (!files.length || files.length > 10)
      return NextResponse.json({ error: "تعداد تصاویر باید بین ۱ تا ۱۰ باشد" }, { status: 400 });

    await mkdir(dir, { recursive: true });

    const count = await prisma.productImage.count({ where: { productId: id } });
    if (count + files.length > 20)
      return NextResponse.json({ error: "حداکثر ۲۰ تصویر برای هر محصول مجاز است" }, { status: 400 });

    const images: ProductImage[] = [];

    for (const file of files) {
      if (file.size > maxSize || file.size === 0)
        return NextResponse.json({ error: "حجم هر تصویر باید حداکثر ۵ مگابایت باشد" }, { status: 400 });

      const buffer = Buffer.from(await file.arrayBuffer());
      if (!validImage(buffer))
        return NextResponse.json({ error: "فایل تصویر معتبر نیست" }, { status: 400 });

      const ext = buffer[0] === 0xff ? "jpg" :
        buffer[0] === 0x89 ? "png" : "webp";
      const filename = `${randomUUID()}.${ext}`;

      await writeFile(path.join(dir, filename), buffer);

      const image = await prisma.productImage.create({
        data: {
          productId: id,
          url: `/uploads/products/${filename}`,
          sortOrder: count + images.length,
          isPrimary: count === 0 && images.length === 0,
        },
      });

      images.push(image);
    }

    return NextResponse.json({ success: true, images });
  } catch (error) {
    console.error("PRODUCT_IMAGE_UPLOAD:", error);
    return NextResponse.json({ error: "خطا در آپلود تصاویر" }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("products.manage");
    const { id } = await context.params;
    const { imageId } = await request.json();

    const image = await prisma.productImage.findFirst({
      where: { id: imageId, productId: id },
    });
    if (!image) return NextResponse.json({ error: "تصویر پیدا نشد" }, { status: 404 });

    await prisma.$transaction([
      prisma.productImage.updateMany({ where: { productId: id }, data: { isPrimary: false } }),
      prisma.productImage.update({ where: { id: imageId }, data: { isPrimary: true } }),
    ]);

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "خطا در انتخاب تصویر اصلی" }, { status: 500 });
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission("products.manage");
    const { id } = await context.params;
    const imageId = new URL(request.url).searchParams.get("imageId");

    const image = await prisma.productImage.findFirst({
      where: { id: imageId || "", productId: id },
    });
    if (!image) return NextResponse.json({ error: "تصویر پیدا نشد" }, { status: 404 });

    await prisma.productImage.delete({ where: { id: image.id } });

    const filename = path.basename(image.url);
    if (image.url === `/uploads/products/${filename}`) {
      await unlink(path.join(dir, filename)).catch(() => {});
    }

    if (image.isPrimary) {
      const next = await prisma.productImage.findFirst({
        where: { productId: id },
        orderBy: { sortOrder: "asc" },
      });
      if (next) await prisma.productImage.update({
        where: { id: next.id },
        data: { isPrimary: true },
      });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "خطا در حذف تصویر" }, { status: 500 });
  }
}

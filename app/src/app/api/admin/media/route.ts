import { NextResponse } from "next/server";
import { mkdir, readdir, stat, unlink, writeFile } from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";
import { requirePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { getAdminApiErrorStatus } from "@/lib/admin-api-errors.mjs";

const directory = path.join(process.cwd(), "public/uploads/media");
const maxFileSize = 5 * 1024 * 1024;
const maxFilesPerUpload = 10;
const maxRequestSize = 52 * 1024 * 1024;

function imageExtension(buffer: Buffer): "jpg" | "png" | "webp" | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "jpg";
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") return "webp";
  return null;
}

function errorResponse(error: unknown, fallback: string) {
  const status = getAdminApiErrorStatus(error);
  return NextResponse.json(
    { success: false, message: status === 401 ? "ابتدا وارد حساب شوید" : status === 403 ? "دسترسی غیرمجاز" : fallback },
    { status }
  );
}

export async function GET() {
  try {
    await requirePermission("content.view");
    await mkdir(directory, { recursive: true });
    const entries = await readdir(directory, { withFileTypes: true });
    const files = await Promise.all(entries
      .filter(entry => entry.isFile() && /\.(?:jpg|jpeg|png|webp)$/i.test(entry.name))
      .map(async entry => {
        const details = await stat(path.join(directory, entry.name));
        return {
          name: entry.name,
          url: `/uploads/media/${encodeURIComponent(entry.name)}`,
          size: details.size,
          updatedAt: details.mtime.toISOString(),
        };
      }));
    files.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return NextResponse.json({ success: true, files });
  } catch (error) {
    console.error("ADMIN_MEDIA_LIST:", error);
    return errorResponse(error, "دریافت کتابخانه رسانه ناموفق بود");
  }
}

export async function POST(request: Request) {
  const written: string[] = [];
  try {
    const admin = await requirePermission("content.manage");
    const contentLength = Number(request.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > maxRequestSize) {
      return NextResponse.json({ success: false, message: "حجم درخواست آپلود بیش از حد مجاز است" }, { status: 413 });
    }

    const reader = request.body?.getReader();
    if (!reader) {
      return NextResponse.json({ success: false, message: "درخواست آپلود خالی است" }, { status: 400 });
    }
    const chunks: Uint8Array[] = [];
    let received = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > maxRequestSize) {
        await reader.cancel().catch(() => {});
        return NextResponse.json({ success: false, message: "حجم درخواست آپلود بیش از حد مجاز است" }, { status: 413 });
      }
      chunks.push(value);
    }
    const boundedRequest = new Request(request.url, {
      method: "POST",
      headers: request.headers,
      body: Buffer.concat(chunks),
    });
    const form = await boundedRequest.formData();
    const files = form.getAll("files").filter((item): item is File => item instanceof File);
    if (!files.length || files.length > maxFilesPerUpload) {
      return NextResponse.json({ success: false, message: "تعداد تصاویر باید بین ۱ تا ۱۰ باشد" }, { status: 400 });
    }
    if (files.some(file => file.size === 0 || file.size > maxFileSize)) {
      return NextResponse.json({ success: false, message: "حجم هر تصویر باید بیشتر از صفر و حداکثر ۵ مگابایت باشد" }, { status: 400 });
    }

    const validated: Array<{ buffer: Buffer; filename: string }> = [];
    for (const file of files) {
      const buffer = Buffer.from(await file.arrayBuffer());
      const extension = imageExtension(buffer);
      if (!extension) {
        return NextResponse.json({ success: false, message: "فقط تصاویر معتبر JPG، PNG و WebP پذیرفته می‌شوند" }, { status: 400 });
      }
      validated.push({ buffer, filename: `${randomUUID()}.${extension}` });
    }

    await mkdir(directory, { recursive: true });
    for (const item of validated) {
      const target = path.join(directory, item.filename);
      await writeFile(target, item.buffer, { flag: "wx" });
      written.push(target);
    }

    await prisma.adminLog.create({
      data: {
        actorId: admin.id,
        action: "MEDIA_FILES_UPLOADED",
        targetType: "MEDIA_LIBRARY",
        targetId: "shared",
        details: { count: validated.length, filenames: validated.map(item => item.filename) },
      },
    });

    const uploaded = validated.map(item => ({
      name: item.filename,
      url: `/uploads/media/${encodeURIComponent(item.filename)}`,
      size: item.buffer.length,
    }));
    return NextResponse.json({ success: true, files: uploaded }, { status: 201 });
  } catch (error) {
    await Promise.all(written.map(file => unlink(file).catch(() => {})));
    console.error("ADMIN_MEDIA_UPLOAD:", error);
    return errorResponse(error, "آپلود تصاویر ناموفق بود");
  }
}

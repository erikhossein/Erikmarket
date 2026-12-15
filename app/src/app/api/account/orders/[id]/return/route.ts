import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { canRequestReturn, validateReturnRequestInput } from "@/lib/return-request.mjs";
import { validateReturnItemSelection } from "@/lib/return-item-selection.mjs";


async function readRequestBody(request: Request): Promise<Record<string, unknown> | null> {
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
    return value !== null && typeof value === "object" && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session?.userId) return NextResponse.json({ error: "ابتدا وارد حساب کاربری شوید." }, { status: 401 });

    const body = await readRequestBody(request);
    if (!body) return NextResponse.json({ error: "بدنه درخواست معتبر نیست یا بیش از حد بزرگ است." }, { status: 400 });
    const input = validateReturnRequestInput(body);
    if (!input) return NextResponse.json({ error: "دلیل یا توضیحات درخواست مرجوعی معتبر نیست." }, { status: 400 });

    const { id } = await params;
    const result = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id, userId: session.userId },
        include: {
          payments: true,
          items: { select: { id: true, quantity: true } },
          returnRequests: { include: { items: { select: { orderItemId: true, quantity: true } } } },
        },
      });
      if (!order) return { error: "سفارش پیدا نشد.", status: 404 };
      if (!canRequestReturn(order, order.returnRequests)) {
        return { error: "این سفارش در حال حاضر شرایط ثبت درخواست مرجوعی را ندارد.", status: 409 };
      }
      const selectedItems = validateReturnItemSelection(body.items, order.items, order.returnRequests);
      if (!selectedItems) return { error: "کالا یا تعداد انتخاب‌شده معتبر نیست یا تعداد قابل مرجوعی کافی نیست.", status: 400 };
      const created = await tx.returnRequest.create({
        data: {
          orderId: order.id,
          userId: session.userId,
          reason: input.reason,
          description: input.description,
          items: { create: selectedItems },
        },
        select: { id: true, status: true, createdAt: true },
      });
      return { request: created };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ success: true, message: "درخواست مرجوعی ثبت شد و پس از بررسی مدیریت نتیجه اعلام می‌شود.", returnRequest: result.request }, { status: 201 });
  } catch (error) {
    console.error("CREATE_RETURN_REQUEST_ERROR:", error);
    const conflict = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034";
    return NextResponse.json({ error: conflict ? "درخواست هم‌زمان ثبت شده است؛ دوباره تلاش کنید." : "ثبت درخواست مرجوعی انجام نشد." }, { status: conflict ? 409 : 500 });
  }
}

import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readLimitedJsonObject } from "@/lib/read-limited-json.mjs";
import { validateProfileInput } from "@/lib/profile-validation.mjs";

export async function PATCH(request: Request) {
  try {
    const session = await getSession();
    if (!session?.userId) return NextResponse.json({ error: "برای ویرایش اطلاعات وارد حساب شوید." }, { status: 401 });

    const body = await readLimitedJsonObject(request, 8 * 1024);
    if (!body) return NextResponse.json({ error: "اطلاعات ارسالی نامعتبر است." }, { status: 400 });

    const validation = validateProfileInput(body);
    if (!validation.ok) return NextResponse.json({ error: validation.error }, { status: 400 });
    const { name, email, phone } = validation.data;

    const user = await prisma.user.update({
      where: { id: session.userId },
      data: { name, email: email || null, phone: phone || null },
      select: { id: true, name: true, email: true, phone: true, role: true, status: true },
    });
    return NextResponse.json({ success: true, user }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "این ایمیل یا شماره موبایل قبلاً برای حساب دیگری ثبت شده است." }, { status: 409 });
    }
    console.error("ACCOUNT_PROFILE_PATCH_ERROR:", error);
    return NextResponse.json({ error: "ذخیره اطلاعات حساب ناموفق بود." }, { status: 500 });
  }
}

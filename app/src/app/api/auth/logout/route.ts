import { NextResponse } from "next/server";
import { destroySession } from "@/lib/auth";

export async function POST() {
  try {
    await destroySession();

    return NextResponse.json({
      message: "با موفقیت از حساب خارج شدید.",
    });
  } catch (error) {
    console.error("LOGOUT_ERROR:", error);

    return NextResponse.json(
      { error: "خروج از حساب انجام نشد." },
      { status: 500 }
    );
  }
}

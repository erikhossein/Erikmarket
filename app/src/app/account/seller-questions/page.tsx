"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";

type Question = {
  id: string;
  question: string;
  answer: string | null;
  answeredAt: string | null;
  createdAt: string;
  product: { id: string; name: string; slug: string };
  user: { name: string };
};

export default function SellerQuestionsPage() {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [filter, setFilter] = useState<"ALL" | "UNANSWERED" | "ANSWERED">("UNANSWERED");

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/seller/questions", { credentials: "include", cache: "no-store" });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "دریافت پرسش‌ها ناموفق بود.");
      setQuestions(Array.isArray(data.questions) ? data.questions : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در دریافت پرسش‌ها");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function submitAnswer(event: FormEvent<HTMLFormElement>, questionId: string) {
    event.preventDefault();
    const answer = (answers[questionId] || "").trim();
    if (answer.length < 2 || answer.length > 1500) {
      setError("پاسخ باید بین ۲ تا ۱۵۰۰ نویسه باشد.");
      return;
    }
    setBusy(questionId);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/seller/questions", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId, answer }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "ثبت پاسخ ناموفق بود.");
      setMessage(data.message || "پاسخ ثبت شد.");
      setAnswers((old) => ({ ...old, [questionId]: "" }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "ثبت پاسخ ناموفق بود.");
    } finally {
      setBusy("");
    }
  }

  const visible = questions.filter((question) =>
    filter === "ALL" ? true : filter === "UNANSWERED" ? !question.answer : Boolean(question.answer)
  );
  const unanswered = questions.filter((question) => !question.answer).length;

  return (
    <main dir="rtl" aria-labelledby="seller-questions-heading" className="min-h-screen bg-slate-50 px-3 py-5 text-slate-900 sm:px-4 sm:py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href="/account/seller" className="text-sm text-rose-700 hover:underline">← بازگشت به پنل فروشنده</Link>
            <h1 id="seller-questions-heading" className="mt-3 text-xl font-black sm:text-2xl">پرسش‌های محصولات</h1>
            <p className="mt-2 text-sm text-slate-500">پرسش خریداران را پاسخ دهید؛ پاسخ شما با اعلان به خریدار اطلاع داده می‌شود.</p>
          </div>
          <button type="button" onClick={() => void load()} className="min-h-11 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold">به‌روزرسانی</button>
        </header>

        {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
        {message && <div role="status" aria-live="polite" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{message}</div>}

        <section className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border bg-white p-4"><div className="text-sm text-slate-500">کل پرسش‌ها</div><div className="mt-2 text-2xl font-black">{questions.length.toLocaleString("fa-IR")}</div></div>
          <div className="rounded-2xl border bg-white p-4"><div className="text-sm text-slate-500">بی‌پاسخ</div><div className="mt-2 text-2xl font-black text-amber-700">{unanswered.toLocaleString("fa-IR")}</div></div>
          <div className="rounded-2xl border bg-white p-4"><div className="text-sm text-slate-500">پاسخ‌داده‌شده</div><div className="mt-2 text-2xl font-black text-emerald-700">{(questions.length - unanswered).toLocaleString("fa-IR")}</div></div>
        </section>

        <div className="flex flex-wrap gap-2" aria-label="فیلتر پرسش‌ها">
          {([
            ["UNANSWERED", "بی‌پاسخ‌ها"],
            ["ANSWERED", "پاسخ‌داده‌شده‌ها"],
            ["ALL", "همه پرسش‌ها"],
          ] as const).map(([value, label]) => (
            <button key={value} type="button" onClick={() => setFilter(value)} aria-pressed={filter === value} className={filter === value ? "min-h-10 rounded-xl bg-neutral-900 px-4 py-2 text-sm font-bold text-white" : "min-h-10 rounded-xl border bg-white px-4 py-2 text-sm font-bold text-slate-700"}>{label}</button>
          ))}
        </div>

        {loading ? <div role="status" className="rounded-2xl border bg-white p-10 text-center text-slate-500">در حال دریافت پرسش‌ها...</div> : visible.length === 0 ? (
          <div className="rounded-2xl border bg-white p-10 text-center text-slate-500">{filter === "UNANSWERED" ? "پرسش بی‌پاسخی ندارید." : "پرسشی در این بخش وجود ندارد."}</div>
        ) : (
          <section aria-label="فهرست پرسش‌ها" className="space-y-4">
            {visible.map((question) => (
              <article key={question.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={"/products/" + question.product.slug + "#questions"} className="font-bold text-rose-700 hover:underline">{question.product.name}</Link>
                    <p className="mt-1 text-xs text-slate-500">پرسش از طرف {question.user.name} · {new Date(question.createdAt).toLocaleString("fa-IR")}</p>
                  </div>
                  <span className={question.answer ? "rounded-full bg-emerald-50 px-3 py-2 text-xs text-emerald-800" : "rounded-full bg-amber-50 px-3 py-2 text-xs text-amber-800"}>{question.answer ? "پاسخ داده شده" : "نیازمند پاسخ"}</span>
                </div>
                <p className="mt-4 whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-sm leading-8">{question.question}</p>
                {question.answer ? (
                  <div className="mt-3 rounded-xl border border-emerald-100 bg-emerald-50 p-4 text-sm leading-7"><div className="mb-1 text-xs font-bold text-emerald-800">پاسخ فروشگاه</div>{question.answer}</div>
                ) : (
                  <form onSubmit={(event) => void submitAnswer(event, question.id)} className="mt-4 space-y-3">
                    <label htmlFor={"answer-" + question.id} className="block text-sm font-semibold">پاسخ شما
                      <textarea id={"answer-" + question.id} rows={3} minLength={2} maxLength={1500} required value={answers[question.id] || ""} onChange={(event) => setAnswers((old) => ({ ...old, [question.id]: event.target.value }))} placeholder="پاسخ دقیق و محترمانه خود را بنویسید..." className="mt-2 w-full rounded-xl border border-slate-300 p-3 font-normal outline-none focus:border-rose-600" />
                    </label>
                    <button type="submit" disabled={busy === question.id} className="min-h-11 rounded-xl bg-neutral-900 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy === question.id ? "در حال ثبت..." : "ثبت و ارسال پاسخ"}</button>
                  </form>
                )}
              </article>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}

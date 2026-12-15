"use client";

import { useEffect, useState } from "react";

type Question = {
  id: string;
  question: string;
  answer: string | null;
  answeredAt: string | null;
  createdAt: string;
  user: { name: string };
};

export default function ProductQuestions({ productId }: { productId: string }) {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [canAnswer, setCanAnswer] = useState(false);
  const [question, setQuestion] = useState("");
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    try {
      const response = await fetch(`/api/products/${encodeURIComponent(productId)}/questions`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "دریافت پرسش‌ها ناموفق بود.");
      setQuestions(data.questions || []);
      setCanAnswer(data.canAnswer === true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در دریافت پرسش‌ها");
    }
  }

  useEffect(() => { void load(); }, [productId]);

  async function send(payload: Record<string, string>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/products/${encodeURIComponent(productId)}/questions`, {
        method: payload.questionId ? "PATCH" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "عملیات ناموفق بود.");
      setMessage(payload.questionId ? "پاسخ فروشگاه ثبت شد." : "پرسش شما ثبت شد.");
      if (!payload.questionId) setQuestion("");
      if (payload.questionId) setAnswerDrafts((old) => ({ ...old, [payload.questionId]: "" }));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "عملیات ناموفق بود.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="questions" dir="rtl" className="mx-auto mt-8 max-w-7xl rounded-3xl border border-neutral-200 bg-white p-5 sm:p-8">
      <div className="border-b border-neutral-100 pb-5">
        <h2 className="text-xl font-black text-neutral-900">پرسش و پاسخ محصول</h2>
        <p className="mt-1 text-sm text-neutral-500">سؤالت را درباره ویژگی‌ها، اندازه یا نحوه استفاده از محصول بپرس.</p>
      </div>
      <form onSubmit={(event) => { event.preventDefault(); void send({ question }); }} className="mt-5 grid gap-3 rounded-2xl bg-neutral-50 p-4">
        <label className="text-sm font-bold text-neutral-700" htmlFor="product-question">پرسش شما</label>
        <textarea id="product-question" value={question} onChange={(e) => setQuestion(e.target.value)} minLength={5} maxLength={1000} required rows={3} placeholder="سؤال خود را واضح بنویسید..." className="rounded-xl border border-neutral-200 bg-white p-3 text-sm outline-none focus:border-neutral-500" />
        <button disabled={busy} className="w-full rounded-xl bg-neutral-950 px-5 py-3 text-sm font-bold text-white disabled:opacity-50 sm:w-fit">{busy ? "در حال ارسال..." : "ثبت پرسش"}</button>
      </form>
      {error && <p role="alert" className="mt-3 text-sm text-rose-600">{error}</p>}
      {message && <p role="status" className="mt-3 text-sm text-emerald-700">{message}</p>}
      <div className="mt-6 space-y-4">
        {questions.length === 0 ? <p className="py-8 text-center text-sm text-neutral-500">هنوز پرسشی ثبت نشده است.</p> :
          questions.map((item) => (
            <article key={item.id} className="rounded-2xl border border-neutral-100 p-4 sm:p-5">
              <div className="flex flex-wrap justify-between gap-2 text-xs text-neutral-400">
                <span>{item.user.name}</span>
                <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleDateString("fa-IR")}</time>
              </div>
              <p className="mt-3 text-sm font-bold leading-7 text-neutral-800">پرسش: {item.question}</p>
              {item.answer ? (
                <div className="mt-4 rounded-xl bg-emerald-50 p-4">
                  <p className="text-xs font-bold text-emerald-800">پاسخ فروشگاه</p>
                  <p className="mt-2 whitespace-pre-line text-sm leading-7 text-neutral-700">{item.answer}</p>
                </div>
              ) : canAnswer ? (
                <form onSubmit={(event) => { event.preventDefault(); void send({ questionId: item.id, answer: answerDrafts[item.id] || "" }); }} className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]">
                  <input value={answerDrafts[item.id] || ""} onChange={(e) => setAnswerDrafts((old) => ({ ...old, [item.id]: e.target.value }))} minLength={2} maxLength={1500} placeholder="پاسخ خود را بنویسید..." className="min-w-0 rounded-xl border border-neutral-200 px-3 py-3 text-sm outline-none focus:border-neutral-500" />
                  <button disabled={busy} className="rounded-xl border border-neutral-300 px-4 py-3 text-xs font-bold text-neutral-700 disabled:opacity-50">ثبت پاسخ فروشگاه</button>
                </form>
              ) : (
                <p className="mt-3 text-xs text-neutral-500">هنوز پاسخی از فروشگاه ثبت نشده است.</p>
              )}
            </article>
          ))
        }
      </div>
    </section>
  );
}

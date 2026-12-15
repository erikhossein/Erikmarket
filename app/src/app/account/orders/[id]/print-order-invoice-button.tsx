"use client";

export default function PrintOrderInvoiceButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="print:hidden min-h-11 rounded-xl bg-neutral-900 px-4 py-2 text-sm font-bold text-white transition hover:bg-neutral-700"
    >
      چاپ / ذخیره صورتحساب
    </button>
  );
}

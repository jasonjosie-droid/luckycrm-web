'use client';

// IA/N7 (2026-08-13) — Renderer 2 MDX canon: billing-canon + net-profit.
//
// [HARD] 'use client' dòng đầu vì @mdx-js/react runtime dùng createContext (client
//    boundary). Xem src/components/ExplainButton.tsx:7-12 để hiểu lý do gốc + tiền
//    lệ prod build vỡ (cb7c381).
// [HARD] STATIC import — KHÔNG `await import()`. tsc không bắt được lỗi dynamic
//    import runtime; static giữ bundle tự trace được (đồng bộ luật với ExplainButton).
// [HARD] Trang CHỈ đọc — không state ngoài anchor scroll natural, không fetch,
//    không số liệu prod.
//
// Anchor: #chi-so-tien (billing-canon) · #net-profit — dùng heading id để deep-link
// từ nút Trợ giúp AppBar hoặc từ dòng "Đọc trước khi phản biện..." trong billing-canon.

import BillingCanonContent from '@/content/explain/billing-canon.mdx';
import NetProfitContent from '@/content/explain/net-profit.mdx';

export default function MoneyGuideClient() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold text-primary">Money Guide</h1>
        <p className="mt-1 text-sm text-secondary">
          Cách LKCRM tính tiền. Đọc trước khi phản biện một con số.
        </p>
      </header>

      <section id="chi-so-tien" className="prose prose-sm max-w-none text-primary scroll-mt-24">
        <BillingCanonContent />
      </section>

      <hr className="my-10 border-decorative" />

      <section id="net-profit" className="prose prose-sm max-w-none text-primary scroll-mt-24">
        <NetProfitContent />
      </section>
    </main>
  );
}

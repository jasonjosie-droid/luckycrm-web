// IA/N2a (2026-08-12) — STUB. Trang thật do N7 dựng (EXECUTOR §12 V1):
// RSC mỏng requireSession() → <MoneyGuideClient/> render 2 MDX
// (billing-canon + net-profit). Stub tồn tại để guard N2a (e) "mọi href
// trong SECTIONS có page.tsx thật" qua — cùng pattern N0 stub /projects
// chờ N1b. KHÔNG số liệu prod, KHÔNG state, KHÔNG import .mdx.

import { requireSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function MoneyGuideStub() {
  await requireSession();
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-2xl font-semibold mb-3">Money Guide</h1>
      <p className="text-sm opacity-70">
        Trang giải thích cách tính tiền của LKCRM đang được dựng lại (N7).
      </p>
    </main>
  );
}

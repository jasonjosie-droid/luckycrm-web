// IA/N1b-1 (2026-08-12) — STUB: form thật cook ở N1b-2 (§4.5 tab Profile).
// Route sống để N1b-1 V5 (4 trang intel) cross-link `?domain=<d>` không 404.
// Đọc query param `domain` để hiện lại — form thật sẽ prefill từ đây.

import Link from 'next/link';
import { requireSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

type PgProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function ProjectNewPage({ searchParams }: PgProps) {
  await requireSession();
  const sp = await searchParams;
  const domain = typeof sp.domain === 'string' ? sp.domain : '';

  return (
    <div className="max-w-[900px] mx-auto px-3 md:px-5 py-5 space-y-4">
      <header>
        <h1 className="text-2xl font-semibold text-primary">Dự án mới</h1>
        <p className="text-xs text-secondary mt-1">
          Form tạo dự án đang được dựng (khối N1b-2 · tab Profile của trang chi tiết).
        </p>
      </header>
      <div className="card p-6 text-center space-y-3">
        {domain && (
          <div className="text-sm text-secondary">
            Domain nhận từ Intel: <span className="font-mono text-primary">{domain}</span>
          </div>
        )}
        <div className="text-secondary text-sm">
          Trang tạo dự án đầy đủ (form + Suggest code + enrich) sẽ có ở N1b-2.
        </div>
        <Link href="/affiliate-offers" className="lp-btn inline-block" style={{ padding: '6px 14px', fontSize: 13 }}>
          ← Quay về danh sách
        </Link>
      </div>
    </div>
  );
}

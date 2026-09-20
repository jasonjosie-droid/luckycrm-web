// IA v2 · N8 (2026-08-13) — Tab AI thứ 8 của Analytics Hub (D14).
// Nội dung bê nguyên si từ /ai/page.tsx: 100% logic query aiInsight +
// visibleCidList + InsightBadge + filter tabs. KHÔNG viết lại, KHÔNG đổi
// công thức. Redirect /ai → /analytics-hub/ai đặt ở V3 CUỐI khối N8
// (tab thật đã render trước khi mọi deep-link cũ được rewrite).
import Link from 'next/link';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { visibleCidList } from '@/lib/access';
import InsightBadge from '@/components/InsightBadge';
import { relTime } from '@/lib/format';
import { PhaseAShell } from '../_components/PhaseAShell';

export const dynamic = 'force-dynamic';

export default async function AnalyticsHubAiPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const session = await requireSession();
  const sp = await searchParams;
  const cids = await visibleCidList(session);

  const insights = await prisma.aiInsight.findMany({
    where: {
      kind: sp.kind || undefined,
      cid: cids ? { in: cids } : undefined,
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });

  const counts = insights.reduce<Record<string, number>>((m, i) => { m[i.kind] = (m[i.kind] || 0) + 1; m._all = (m._all || 0) + 1; return m; }, {});
  const KINDS = ['HEALTH', 'BUDGET', 'ANOMALY', 'SUMMARY'];

  return (
    <PhaseAShell>
    <div>
      <h1 className="text-2xl font-strong mb-1">AI insights</h1>
      <p className="muted text-sm mb-4">Insight do Claude / Gemini generate. Bấm vào card để xem chi tiết, hoặc vào account detail để generate mới.</p>

      <div className="flex gap-2 mb-4 flex-wrap">
        <Link href="/analytics-hub/ai" className="lp-btn"
          style={{ height: 30, padding: '0 12px', fontSize: 12, background: !sp.kind ? 'var(--ink)' : 'var(--surface-panel)', color: !sp.kind ? 'var(--surface-panel)' : 'var(--ink)' }}>
          ALL ({counts._all || 0})
        </Link>
        {KINDS.map((k) => (
          <Link key={k} href={`/analytics-hub/ai?kind=${k}`} className="lp-btn"
            style={{ height: 30, padding: '0 12px', fontSize: 12, background: sp.kind === k ? 'var(--ink)' : 'var(--surface-panel)', color: sp.kind === k ? 'var(--surface-panel)' : 'var(--ink)' }}>
            {k} ({counts[k] || 0})
          </Link>
        ))}
      </div>

      {insights.length === 0 && (
        <div className="card p-8 text-center muted">
          Chưa có insight phù hợp filter. Vào 1 account → bấm Health/Budget/Anomaly để generate.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {insights.map((it) => (
          <Link key={it.id} href={`/accounts/${it.cid}`} className="card p-4 hover:opacity-95">
            <div className="flex items-center gap-2 mb-2">
              <InsightBadge severity={it.severity} />
              <span className="text-xs font-mono muted">{it.kind}</span>
              <span className="text-xs muted ml-auto">{relTime(it.createdAt)}</span>
            </div>
            <div className="font-medium text-sm mb-1">{it.title}</div>
            <div className="text-xs muted mb-2">{it.summary}</div>
            <div className="flex items-center gap-2 text-xs muted">
              <span className="font-mono">{it.cid}</span>
              <span>·</span>
              <span className="font-mono">{it.provider} ({it.tokensIn}/{it.tokensOut} tok)</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
    </PhaseAShell>
  );
}

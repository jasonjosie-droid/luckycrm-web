'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import InsightBadge from '@/components/InsightBadge';
import { relTime } from '@/lib/format';

type Insight = {
  id: number; cid: string | null; kind: string; title: string; summary: string; details: string;
  recommendation: string | null; severity: string; provider: string; model: string;
  tokensIn: number; tokensOut: number; createdAt: string | Date;
};

const KINDS: Array<{ key: 'HEALTH' | 'BUDGET' | 'ANOMALY' | 'SUMMARY'; label: string }> = [
  { key: 'HEALTH',  label: 'Health' },
  { key: 'BUDGET',  label: 'Budget' },
  { key: 'ANOMALY', label: 'Anomaly' },
  { key: 'SUMMARY', label: 'Summary' },
];

export default function AiInsightPanel({ cid, canWrite }: { cid: string; canWrite: boolean }) {
  const router = useRouter();
  const [insights, setInsights] = useState<Insight[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    fetch(`/api/ai/insights?cid=${encodeURIComponent(cid)}`)
      .then((r) => r.json())
      .then((j) => setInsights(j.items || []))
      .catch(() => {});
  }, [cid]);

  async function generate(kind: string) {
    setBusy(kind); setErr(null);
    const res = await fetch(`/api/ai/analyze/${encodeURIComponent(cid)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind }),
    });
    const json = await res.json();
    setBusy(null);
    if (!res.ok) { setErr(json.error || 'Lỗi'); return; }
    const refreshed = await fetch(`/api/ai/insights?cid=${encodeURIComponent(cid)}`).then((r) => r.json());
    setInsights(refreshed.items || []);
    setOpen(json.id);
    router.refresh();
  }

  async function del(id: number) {
    if (!confirm('Xoá insight?')) return;
    const res = await fetch(`/api/ai/insights/${id}`, { method: 'DELETE' });
    if (res.ok) setInsights(insights.filter((i) => i.id !== id));
  }

  return (
    <div className="card p-5 mt-6">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="font-semibold">AI insights</h2>
          <p className="muted text-xs">Claude (chính) + Gemini (fallback). Bấm 1 kind để generate.</p>
        </div>
        {canWrite && (
          <div className="flex gap-1">
            {KINDS.map((k) => (
              <button key={k.key}
                className="lp-btn"
                style={{ height: 30, padding: '0 10px', fontSize: 12 }}
                disabled={busy !== null}
                onClick={() => generate(k.key)}>
                {busy === k.key ? '…' : k.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {err && <div className="card-soft p-3 text-xs mb-3" style={{ color: 'var(--data-neg)' }}>{err}</div>}

      {insights.length === 0 && (
        <div className="text-xs muted py-4 text-center">Chưa có insight. Bấm 1 kind ở trên để generate.</div>
      )}

      {insights.map((it) => (
        <div key={it.id} className="card-soft p-3 mb-2">
          <div className="flex items-center gap-2 mb-1">
            <InsightBadge severity={it.severity} />
            <span className="text-xs font-mono muted">{it.kind}</span>
            <span className="font-medium text-sm flex-1">{it.title}</span>
            <span className="text-xs muted font-mono">{it.provider}·{it.model.split('-')[1]}</span>
            <span className="text-xs muted">{relTime(it.createdAt)}</span>
            {canWrite && (
              <button className="lp-btn" style={{ height: 22, padding: '0 6px', fontSize: 10, color: 'var(--data-neg)' }} onClick={() => del(it.id)}>×</button>
            )}
          </div>
          <div className="text-sm">{it.summary}</div>
          {open === it.id ? (
            <div className="mt-3 space-y-2">
              <div className="text-xs whitespace-pre-wrap">{it.details}</div>
              {it.recommendation && (
                <div className="card p-2 text-xs">
                  <div className="font-semibold mb-1">Khuyến nghị</div>
                  <div className="whitespace-pre-wrap">{it.recommendation}</div>
                </div>
              )}
              <div className="text-xs muted font-mono">{it.tokensIn} → {it.tokensOut} tokens</div>
              <button className="lp-btn" style={{ height: 24, padding: '0 8px', fontSize: 11 }} onClick={() => setOpen(null)}>Thu gọn</button>
            </div>
          ) : (
            <button className="text-xs muted hover:underline mt-1" onClick={() => setOpen(it.id)}>Xem chi tiết →</button>
          )}
        </div>
      ))}
    </div>
  );
}

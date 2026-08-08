'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { relTime } from '@/lib/format';

type Detection = { id: number; cid: string; metric: string; kind: string; observedValue: number; baselineMean: number; baselineStddev: number; zScore: number; severity: string; alertId: number | null; detectedAt: string; metricDate: string };
type Baseline = { id: number; accountId: number; metric: string; windowDays: number; mean: number; stddev: number; sampleCount: number; minValue: number; maxValue: number; computedAt: string };
type BaselineGroup = { account: { id: number; cid: string; accountName: string | null }; baselines: Baseline[] };

const SEV_COLOR: Record<string, string> = { URGENT: 'var(--status-bad-fg)', ACTION: 'var(--badge-bad-bg)', WATCH: 'var(--status-warn-fg)' };
const KIND_ICON: Record<string, string> = { COST_SPIKE: '📈', COST_DROP: '📉', CLICKS_DROP: '↘', CTR_DROP: '↘', ZERO_ACTIVITY: '⊘' };

export default function AnomaliesClient({ recent, baselineGroups }: { recent: Detection[]; baselineGroups: BaselineGroup[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<'recent' | 'baselines'>('recent');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>('');

  async function runNow() {
    setBusy(true); setMsg(null);
    const res = await fetch('/api/anomaly-scan', { method: 'POST' });
    setBusy(false);
    if (res.ok) {
      const j = await res.json();
      setMsg(`Scan xong: ${j.accountsScanned} account, ${j.baselinesUpdated} baseline update, ${j.anomaliesDetected} anomaly mới.`);
      router.refresh();
    } else setMsg('Fail — cần role MANAGER+');
  }

  const filteredBaselines = baselineGroups.filter((g) =>
    !filter || g.account.cid.includes(filter) || (g.account.accountName || '').toLowerCase().includes(filter.toLowerCase())
  );

  return (
    <>
      <div className="flex gap-2 mb-4">
        <button className={`lp-btn ${tab === 'recent' ? 'lp-btn-primary' : ''}`} onClick={() => setTab('recent')}>Detection ({recent.length})</button>
        <button className={`lp-btn ${tab === 'baselines' ? 'lp-btn-primary' : ''}`} onClick={() => setTab('baselines')}>Baselines ({baselineGroups.length} account)</button>
        <div className="flex-1" />
        <button className="lp-btn lp-btn-primary" onClick={runNow} disabled={busy}>{busy ? 'Đang scan…' : 'Chạy scan ngay'}</button>
      </div>
      {msg && <div className="card-soft p-3 text-xs mb-3">{msg}</div>}

      {tab === 'recent' && (
        <div className="card overflow-hidden">
          <div className="lp-table-wrap">
            <table className="lp-table">
              <thead><tr><th>Khi</th><th>CID</th><th>Kind</th><th>Metric</th><th>Observed</th><th>Baseline</th><th>Z-score</th><th>Severity</th><th>Alert</th></tr></thead>
              <tbody>
                {recent.map((d) => (
                  <tr key={d.id}>
                    <td className="text-xs muted">{relTime(d.detectedAt)}<br /><span style={{ fontSize: 10 }}>{d.metricDate}</span></td>
                    <td><Link href={`/accounts/${d.cid}`} className="font-mono text-xs hover:underline">{d.cid}</Link></td>
                    <td><span className="text-sm">{KIND_ICON[d.kind] || '?'} {d.kind.replace(/_/g, ' ')}</span></td>
                    <td className="text-xs font-mono">{d.metric}</td>
                    <td className="font-mono text-xs" style={{ color: d.kind.includes('SPIKE') ? 'var(--badge-bad-bg)' : '#111' }}>{d.observedValue.toFixed(2)}</td>
                    <td className="font-mono text-xs muted">μ={d.baselineMean.toFixed(2)}<br />σ={d.baselineStddev.toFixed(2)}</td>
                    <td className="font-mono text-xs font-bold" style={{ color: Math.abs(d.zScore) >= 3 ? 'var(--badge-bad-bg)' : 'var(--status-warn-fg)' }}>{d.zScore > 900 ? '+∞' : d.zScore < -900 ? '-∞' : d.zScore.toFixed(2)}</td>
                    <td><span className="text-xs font-bold" style={{ color: SEV_COLOR[d.severity] || 'var(--text-secondary)' }}>{d.severity}</span></td>
                    <td>{d.alertId && <Link href="/alerts" className="text-xs hover:underline muted">#{d.alertId}</Link>}</td>
                  </tr>
                ))}
                {recent.length === 0 && <tr><td colSpan={9} className="text-center muted py-8">Chưa có anomaly nào phát hiện. Chạy scan để bắt đầu.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'baselines' && (
        <>
          <input className="lp-input mb-3" style={{ maxWidth: 320 }} placeholder="Filter CID hoặc account name…" value={filter} onChange={(e) => setFilter(e.target.value)} />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {filteredBaselines.map((g) => (
              <div key={g.account.id} className="card p-4">
                <div className="mb-2">
                  <Link href={`/accounts/${g.account.cid}`} className="font-medium hover:underline">{g.account.accountName || g.account.cid}</Link>
                  <span className="text-xs muted ml-2 font-mono">{g.account.cid}</span>
                </div>
                <table className="lp-table" style={{ fontSize: 11 }}>
                  <thead><tr><th>Metric</th><th>μ</th><th>σ</th><th>Min</th><th>Max</th><th>n</th></tr></thead>
                  <tbody>
                    {g.baselines.map((b) => (
                      <tr key={b.id}>
                        <td className="font-mono">{b.metric}</td>
                        <td className="font-mono">{b.mean.toFixed(2)}</td>
                        <td className="font-mono muted">{b.stddev.toFixed(2)}</td>
                        <td className="font-mono muted">{b.minValue.toFixed(2)}</td>
                        <td className="font-mono muted">{b.maxValue.toFixed(2)}</td>
                        <td className="text-center">{b.sampleCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
            {filteredBaselines.length === 0 && <div className="text-sm muted col-span-full text-center py-8">Không có baseline khớp filter.</div>}
          </div>
        </>
      )}

      <div className="card-soft p-4 mt-5 text-xs muted">
        <strong className="ink">Cơ chế:</strong> Với mỗi CID, group daily metric 14 ngày qua (trừ hôm nay) → compute μ và σ.
        Nếu metric today có |z-score| ≥ 2 (WATCH) / 2.5 (ACTION) / 3 (URGENT) → phát hiện anomaly + tạo alert (link tới alert engine cũ + Telegram + notification + webhook).
        Cần tối thiểu 5 baseline day để trigger. CTR_DROP cần today impressions ≥ 100 để tránh false positive từ low-traffic day. ZERO_ACTIVITY: đã có click trung bình {'>'}5/day nhưng today = 0.
      </div>
    </>
  );
}

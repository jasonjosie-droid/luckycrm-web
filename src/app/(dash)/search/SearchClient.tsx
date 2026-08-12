'use client';

import Link from 'next/link';
import { Icon, type IconName } from '@/components/shell/icons';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

type Hit = { id: string; type: string; title: string; sub: string; href: string; score: number; snippet?: string };
type Result = { ok: true; query: string; tokens: string[]; total: number; facets: Record<string, number>; hits: Hit[]; tookMs: number };
type HistoryItem = { query: string; category: string | null; hitCount: number; createdAt: string };

const TYPE_ICON: Record<string, IconName> = { account: 'folder', campaign: 'campaign', employee: 'person', task: 'check', alert: 'notification_important', page: 'article' };
const TYPE_LABEL: Record<string, string> = { account: 'Accounts', campaign: 'Campaigns', employee: 'Employees', task: 'Tasks', alert: 'Alerts', page: 'Pages' };
const CATEGORIES = ['all', 'accounts', 'campaigns', 'employees', 'tasks', 'alerts', 'pages'];

export default function SearchClient({ initialQ, initialCategory, initialResult, history }: { initialQ: string; initialCategory: string; initialResult: Result | null; history: HistoryItem[] }) {
  const router = useRouter();
  const [q, setQ] = useState(initialQ);
  const [category, setCategory] = useState(initialCategory);
  const [result, setResult] = useState<Result | null>(initialResult);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!q.trim()) { setResult(null); return; }
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const res = await fetch('/api/v2/search?q=' + encodeURIComponent(q) + '&type=' + category + '&limit=200&save=0');
        const j = await res.json();
        if (j.ok) setResult(j);
      } catch {}
      setBusy(false);
    }, 200);
    return () => clearTimeout(t);
  }, [q, category]);

  function commit() {
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (category !== 'all') params.set('type', category);
    router.replace('/search?' + params.toString());
  }

  return (
    <>
      <div className="card p-4 mb-4">
        <div className="flex gap-2 mb-3">
          <input
            className="lp-input flex-1" placeholder="Nhập query…"
            value={q} onChange={(e) => setQ(e.target.value)} onBlur={commit} autoFocus
            style={{ fontSize: 15 }}
          />
          <button className="lp-btn lp-btn-primary" onClick={commit}>Search</button>
        </div>
        <div className="flex gap-2 flex-wrap">
          {CATEGORIES.map((c) => (
            <button key={c} className="lp-btn" style={{ height: 26, padding: '0 10px', fontSize: 11,
              background: category === c ? 'var(--ink)' : 'var(--bg)', color: category === c ? 'var(--bg)' : 'var(--ink)' }}
              onClick={() => { setCategory(c); setTimeout(commit, 0); }}>
              {c === 'all' ? 'All' : (TYPE_LABEL[c.replace(/s$/, '')] || c)}
              {result && result.facets[c.replace(/s$/, '')] !== undefined && ` (${result.facets[c.replace(/s$/, '')]})`}
            </button>
          ))}
        </div>
      </div>

      {!q.trim() && (
        <div className="card p-5">
          <div className="text-sm font-semibold mb-3">Recent searches ({history.length})</div>
          {history.length === 0 ? (
            <div className="text-sm muted">Chưa có history. Gõ query trên để bắt đầu.</div>
          ) : (
            <ul className="text-sm space-y-1.5">
              {history.map((h, i) => (
                <li key={i}>
                  <button className="hover:underline" onClick={() => { setQ(h.query); if (h.category) setCategory(h.category); }}><Icon name="access_time" size={12} className="inline-block align-[-2px] mr-1" /> {h.query}</button>
                  <span className="text-xs muted ml-2">{h.hitCount} hits · {new Date(h.createdAt).toLocaleDateString('vi-VN')}{h.category && ' · ' + h.category}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {q.trim() && result && (
        <>
          <div className="text-xs muted mb-3">
            <strong className="ink">{result.total}</strong> kết quả · {busy ? 'đang search…' : `${result.tookMs}ms`} · tokens: {result.tokens.map((t) => <code key={t} className="mx-1">{t}</code>)}
          </div>
          {result.hits.length === 0 ? (
            <div className="card p-8 text-center muted">Không tìm thấy kết quả cho <strong className="ink">{q}</strong></div>
          ) : (
            <div className="card overflow-hidden">
              <table className="lp-table">
                <thead><tr><th></th><th>Type</th><th>Title</th><th>Sub / snippet</th><th>Score</th></tr></thead>
                <tbody>
                  {result.hits.map((h) => (
                    <tr key={h.id}>
                      <td style={{ width: 30 }}><span style={{ fontSize: 18, opacity: 0.7 }}>{TYPE_ICON[h.type] || '·'}</span></td>
                      <td className="text-xs muted font-mono">{h.type}</td>
                      <td><Link href={h.href} className="hover:underline font-medium">{h.title}</Link></td>
                      <td className="text-xs muted">
                        {h.sub}
                        {h.snippet && <div className="mt-0.5" style={{ fontStyle: 'italic' }}>{h.snippet}</div>}
                      </td>
                      <td className="text-xs font-mono muted">{h.score.toFixed(0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </>
  );
}

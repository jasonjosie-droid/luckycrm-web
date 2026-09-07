'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon, type IconName } from '@/components/shell/icons';

type Hit = { id: string; type: string; title: string; sub: string; href: string; score: number; snippet?: string };
type HistoryItem = { query: string; category: string | null; hitCount: number; createdAt: string };

const TYPE_ICON: Record<string, IconName> = {
  account: 'folder', campaign: 'campaign', employee: 'person', task: 'check', alert: 'notification_important', page: 'article',
};
const TYPE_LABEL: Record<string, string> = {
  account: 'Accounts', campaign: 'Campaigns', employee: 'Employees', task: 'Tasks', alert: 'Alerts', page: 'Pages',
};

export default function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Hit[]>([]);
  const [facets, setFacets] = useState<Record<string, number>>({});
  const [category, setCategory] = useState<string>('all');
  const [tookMs, setTookMs] = useState<number>(0);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(0);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      }
      if (e.key === 'Escape') setOpen(false);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 30);
      fetch('/api/v2/search/history').then((r) => r.json()).then((j) => { if (j.ok) setHistory(j.items || []); }).catch(() => {});
    } else {
      setQ(''); setHits([]); setFacets({}); setActive(0); setCategory('all');
    }
  }, [open]);

  useEffect(() => {
    if (!open || !q.trim()) { setHits([]); setFacets({}); return; }
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const res = await fetch('/api/v2/search?q=' + encodeURIComponent(q) + '&type=' + category);
        const j = await res.json();
        if (j.ok) { setHits(j.hits || []); setFacets(j.facets || {}); setTookMs(j.tookMs || 0); setActive(0); }
      } catch {}
      setBusy(false);
    }, 150);
    return () => clearTimeout(t);
  }, [q, category, open]);

  function go(hit: Hit) { router.push(hit.href); setOpen(false); }
  function goHistory(item: HistoryItem) { setQ(item.query); if (item.category) setCategory(item.category); }

  function onInputKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(hits.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter' && hits[active]) { e.preventDefault(); go(hits[active]); }
  }

  async function clearHistory() {
    await fetch('/api/v2/search/history', { method: 'DELETE' });
    setHistory([]);
  }

  // IA/N7 (2026-08-13) · Trigger đóng dạng "input rộng" theo demo R2 §2 mục 12
  // (dòng 624-627). Đây CHỈ là trigger — click cũng gọi setOpen(true) như nút cũ.
  // [HARD] KHÔNG render kết quả inline (chặn 2 nguồn search — luật
  //    second-copy-always-drifts). Guard N7 (e) canh: hits.map <= 1 nhánh.
  // Placeholder + chip: tiếng Anh theo D11.
  // K-DASH-V2-SHELL · D371 spec §app-bar §3 · search pill trigger (Ctrl+K).
  if (!open) return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-label="Open search"
      className="dv2-search-btn"
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 8,
        height: 34, padding: '0 6px 0 12px',
        border: '1px solid var(--dv2-border)', borderRadius: 999,
        background: 'var(--dv2-surface)', color: 'var(--dv2-fg-mute-2)',
        fontSize: 12.5, textAlign: 'left', cursor: 'pointer',
        boxShadow: 'var(--dv2-shadow-search)',
        minWidth: 280, maxWidth: 440, flex: 1,
        transition: 'border 0.15s, box-shadow 0.15s',
        fontFamily: 'inherit',
      }}
    >
      <span style={{ display: 'inline-flex', color: 'var(--dv2-fg-mute-3)' }}><Icon name="search" size={16} /></span>
      <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        Tìm CID, offer, nhân sự...
      </span>
      <span style={{ display: 'inline-flex', gap: 3, flexShrink: 0 }}>
        <kbd style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 600, padding: '2px 5px', border: '1px solid var(--dv2-border)', borderBottomWidth: 2, borderRadius: 5, background: 'var(--dv2-surface-hover)', color: 'var(--dv2-fg-mute)', lineHeight: 1 }}>Ctrl</kbd>
        <kbd style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 600, padding: '2px 6px', border: '1px solid var(--dv2-border)', borderBottomWidth: 2, borderRadius: 5, background: 'var(--dv2-surface-hover)', color: 'var(--dv2-fg-mute)', lineHeight: 1 }}>K</kbd>
      </span>
    </button>
  );

  const facetChips = [
    { id: 'all', label: 'All', count: hits.length },
    ...Object.entries(facets).map(([type, n]) => ({ id: type + 's', label: TYPE_LABEL[type] || type, count: n })),
  ];

  const grouped = new Map<string, Hit[]>();
  hits.forEach((h) => {
    if (!grouped.has(h.type)) grouped.set(h.type, []);
    grouped.get(h.type)!.push(h);
  });

  let runningIdx = 0;

  return (
    <>
      <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)', zIndex: 100 }} />
      <div style={{ position: 'fixed', top: '8vh', left: '50%', transform: 'translateX(-50%)', width: 'calc(100vw - 16px)', maxWidth: 680, zIndex: 101 }}>
        <div className="card" style={{ boxShadow: 'var(--shadow-panel)', overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: '75vh' }}>
          <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border-decorative)', display: 'flex', alignItems: 'center', gap: 10 }}>
            <Icon name="search" size={18} />
            <input
              ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onInputKey}
              placeholder="Search accounts / campaigns / employees / alerts / tasks…"
              style={{ flex: 1, border: 0, outline: 'none', background: 'transparent', color: 'var(--ink)', fontSize: 15 }}
            />
            {busy && <span className="text-xs muted">…</span>}
            <kbd style={{ fontSize: 10, padding: '2px 6px', border: '1px solid var(--border-decorative)', borderRadius: 4, color: 'var(--muted)' }}>ESC</kbd>
          </div>

          {q.trim() && hits.length > 0 && (
            <div style={{ padding: '8px 12px', borderBottom: '1px solid var(--border-decorative)', display: 'flex', gap: 6, overflowX: 'auto' }}>
              {facetChips.map((f) => (
                <button key={f.id} onClick={() => setCategory(f.id === 'all' ? 'all' : f.id)}
                  className="lp-btn" style={{ height: 24, padding: '0 8px', fontSize: 11, whiteSpace: 'nowrap',
                    background: (category === 'all' && f.id === 'all') || category === f.id ? 'var(--ink)' : 'var(--surface-panel)',
                    color: (category === 'all' && f.id === 'all') || category === f.id ? 'var(--surface-panel)' : 'var(--ink)' }}>
                  {f.label} · {f.count}
                </button>
              ))}
            </div>
          )}

          <div style={{ overflowY: 'auto', flex: 1, padding: 4 }}>
            {!q.trim() && (
              <>
                <div style={{ padding: '14px 14px 4px', fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.6, color: 'var(--muted)', fontWeight: 700, display: 'flex', justifyContent: 'space-between' }}>
                  <span>Recent searches</span>
                  {history.length > 0 && <button className="text-xs hover:underline" onClick={clearHistory}>Xoá</button>}
                </div>
                {history.length === 0 ? (
                  <div style={{ padding: '24px 16px' }} className="text-sm muted">Bắt đầu gõ để tìm. Ctrl+K bất kỳ đâu. ↑↓ điều hướng, Enter chọn.</div>
                ) : history.map((h, i) => (
                  <button key={i} onClick={() => goHistory(h)} style={{ width: '100%', textAlign: 'left', padding: '8px 14px', border: 0, background: 'transparent', color: 'var(--ink)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
                    <span style={{ opacity: 0.5, display: 'inline-flex' }}><Icon name="access_time" size={12} /></span>
                    <span className="flex-1">{h.query}</span>
                    <span className="text-xs muted">{h.hitCount} hits · {new Date(h.createdAt).toLocaleDateString('vi-VN')}</span>
                  </button>
                ))}
              </>
            )}

            {q.trim() && !busy && hits.length === 0 && <div style={{ padding: '24px 16px' }} className="text-sm muted">Không tìm thấy kết quả cho <strong>{q}</strong></div>}

            {[...grouped.entries()].map(([type, items]) => (
              <div key={type}>
                <div style={{ padding: '10px 14px 4px', fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5, color: 'var(--muted)', fontWeight: 700 }}>{TYPE_LABEL[type]} ({items.length})</div>
                {items.map((h) => {
                  const idx = runningIdx++;
                  const isActive = idx === active;
                  return (
                    <button key={h.id} onMouseEnter={() => setActive(idx)} onClick={() => go(h)}
                      style={{ width: '100%', textAlign: 'left', padding: '10px 14px', border: 0, background: isActive ? 'var(--surface)' : 'transparent', color: 'var(--ink)', cursor: 'pointer', display: 'flex', alignItems: 'flex-start', gap: 12, fontSize: 13 }}>
                      <span style={{ opacity: 0.7, marginTop: 1, display: 'inline-flex' }}>{TYPE_ICON[h.type] ? <Icon name={TYPE_ICON[h.type]} size={16} /> : <span>·</span>}</span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h.title}</div>
                        <div className="muted" style={{ fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h.sub}</div>
                        {h.snippet && <div className="muted" style={{ fontSize: 10, marginTop: 2, fontStyle: 'italic', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h.snippet}</div>}
                      </div>
                      <span className="text-xs muted font-mono" style={{ opacity: 0.6, marginTop: 1 }}>{h.score.toFixed(0)}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          <div style={{ padding: '8px 14px', borderTop: '1px solid var(--border-decorative)', fontSize: 10, color: 'var(--muted)', display: 'flex', gap: 12 }}>
            <span><kbd style={{ padding: '1px 4px', border: '1px solid var(--border-decorative)', borderRadius: 3 }}>Up/Down</kbd> điều hướng</span>
            <span><kbd style={{ padding: '1px 4px', border: '1px solid var(--border-decorative)', borderRadius: 3 }}>Enter</kbd> chọn</span>
            <span><kbd style={{ padding: '1px 4px', border: '1px solid var(--border-decorative)', borderRadius: 3 }}>ESC</kbd> đóng</span>
            {q.trim() && <span style={{ marginLeft: 'auto' }}>{hits.length} hits · {tookMs}ms</span>}
          </div>
        </div>
      </div>
    </>
  );
}

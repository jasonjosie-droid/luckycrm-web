'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { WIDGET_CATALOG, SIZE_COLS, widgetById, DEFAULT_LAYOUT } from '@/lib/widgets';
import {
  WidgetShell, StatAccounts, StatAlertsOpen, StatSpendToday, StatActiveCampaigns, StatDevicesOnline,
  ChartSpend7d, ChartAlertsSeverity,
  ListTopSpenders, ListRecentAlerts, ListMyTasks, ListOverdueTasks, ListRecentSyncs,
} from '@/components/widgets/Widget';

const RENDERERS: Record<string, (d: unknown) => React.ReactNode> = {
  'stat-accounts':         (d) => <StatAccounts d={d as Parameters<typeof StatAccounts>[0]['d']} />,
  'stat-alerts-open':      (d) => <StatAlertsOpen d={d as Parameters<typeof StatAlertsOpen>[0]['d']} />,
  'stat-spend-today':      (d) => <StatSpendToday d={d as Parameters<typeof StatSpendToday>[0]['d']} />,
  'stat-active-campaigns': (d) => <StatActiveCampaigns d={d as Parameters<typeof StatActiveCampaigns>[0]['d']} />,
  'stat-devices-online':   (d) => <StatDevicesOnline d={d as Parameters<typeof StatDevicesOnline>[0]['d']} />,
  'chart-spend-7d':        (d) => <ChartSpend7d d={d as Parameters<typeof ChartSpend7d>[0]['d']} />,
  'chart-alerts-severity': (d) => <ChartAlertsSeverity d={d as Parameters<typeof ChartAlertsSeverity>[0]['d']} />,
  'list-top-spenders':     (d) => <ListTopSpenders d={d as Parameters<typeof ListTopSpenders>[0]['d']} />,
  'list-recent-alerts':    (d) => <ListRecentAlerts d={d as Parameters<typeof ListRecentAlerts>[0]['d']} />,
  'list-my-tasks':         (d) => <ListMyTasks d={d as Parameters<typeof ListMyTasks>[0]['d']} />,
  'list-overdue-tasks':    (d) => <ListOverdueTasks d={d as Parameters<typeof ListOverdueTasks>[0]['d']} />,
  'list-recent-syncs':     (d) => <ListRecentSyncs d={d as Parameters<typeof ListRecentSyncs>[0]['d']} />,
};

export default function DashboardGrid({ initialLayout, dataMap }: { initialLayout: string[]; dataMap: Record<string, unknown> }) {
  const router = useRouter();
  const [layout, setLayout] = useState(initialLayout);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showPicker, setShowPicker] = useState(false);

  async function save(next: string[]) {
    setBusy(true);
    await fetch('/api/user/dashboard-layout', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ layout: next }),
    });
    setBusy(false);
    router.refresh();
  }

  async function resetDefault() {
    if (!confirm('Reset về layout mặc định?')) return;
    setBusy(true);
    await fetch('/api/user/dashboard-layout', { method: 'DELETE' });
    setBusy(false);
    setLayout(DEFAULT_LAYOUT);
    router.refresh();
  }

  function move(idx: number, dir: -1 | 1) {
    const next = [...layout];
    const swap = idx + dir;
    if (swap < 0 || swap >= next.length) return;
    [next[idx], next[swap]] = [next[swap], next[idx]];
    setLayout(next);
    save(next);
  }

  function remove(idx: number) {
    const next = layout.filter((_, i) => i !== idx);
    setLayout(next);
    save(next);
  }

  function add(id: string) {
    if (layout.includes(id)) return;
    const next = [...layout, id];
    setLayout(next);
    save(next);
    setShowPicker(false);
    router.refresh();
  }

  const available = WIDGET_CATALOG.filter((w) => !layout.includes(w.id));

  return (
    <>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <div className="flex gap-2">
          {editing ? (
            <>
              <button className="lp-btn" onClick={() => setShowPicker(true)} disabled={available.length === 0 || busy}>+ Thêm widget</button>
              <button className="lp-btn" onClick={resetDefault} disabled={busy}>Reset default</button>
              <button className="lp-btn lp-btn-primary" onClick={() => setEditing(false)} disabled={busy}>Xong</button>
            </>
          ) : (
            <button className="lp-btn" onClick={() => setEditing(true)}>⚙ Chỉnh sửa</button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {layout.map((widgetId, idx) => {
          const def = widgetById(widgetId);
          if (!def) return null;
          const data = dataMap[widgetId];
          const renderer = RENDERERS[widgetId];
          return (
            <div key={widgetId} className={SIZE_COLS[def.size]}>
              <WidgetShell
                title={def.title}
                editing={editing}
                onRemove={() => remove(idx)}
                onUp={() => move(idx, -1)}
                onDown={() => move(idx, 1)}
              >
                {data && renderer ? renderer(data) : <div className="text-xs muted py-4 text-center">no data</div>}
              </WidgetShell>
            </div>
          );
        })}
      </div>

      {editing && layout.length === 0 && (
        <div className="card p-8 text-center muted">
          Layout trống. Click <strong>+ Thêm widget</strong> để bắt đầu, hoặc <button className="underline" onClick={resetDefault}>reset default</button>.
        </div>
      )}

      {showPicker && (
        <>
          <div onClick={() => setShowPicker(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)', zIndex: 60 }} />
          <div className="card" style={{ position: 'fixed', top: '10vh', left: '50%', transform: 'translateX(-50%)', width: 'calc(100vw - 32px)', maxWidth: 560, zIndex: 61, maxHeight: '75vh', overflow: 'auto' }}>
            <div className="p-5" style={{ borderBottom: '1px solid var(--border)' }}>
              <div className="flex items-center justify-between">
                <div className="font-semibold">Chọn widget để thêm</div>
                <button className="lp-btn" style={{ height: 28, padding: '0 10px', fontSize: 12 }} onClick={() => setShowPicker(false)}>✕</button>
              </div>
              <div className="text-xs muted mt-1">{available.length} widget khả dụng · phân loại theo stat / chart / list</div>
            </div>
            <div className="p-3">
              {available.length === 0 ? (
                <div className="text-sm muted py-8 text-center">Đã thêm hết widget khả dụng.</div>
              ) : available.map((w) => (
                <button key={w.id} onClick={() => add(w.id)}
                  className="w-full text-left p-3 rounded hover:bg-surface flex items-start justify-between gap-3"
                  style={{ background: 'transparent', border: '1px solid transparent' }}
                  onMouseEnter={(e) => e.currentTarget.style.background = 'var(--surface)'}
                  onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}>
                  <div>
                    <div className="text-sm font-medium">{w.title}</div>
                    <div className="text-xs muted mt-0.5">{w.description}</div>
                  </div>
                  <span className="text-xs muted font-mono">{w.category} · {w.size}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </>
  );
}

'use client';

// PANDORA · client tabs (Atlas | Card | Drift).
// R2 · Không dùng @mdx-js/react — card body render bằng <pre> nguyên bản
//        (P1 chưa có card body; P2 sẽ thêm markdown parser thường nếu cần).

import { useMemo, useState } from 'react';
import type { PandoraAtlas, PandoraDrift, PandoraCard } from '@/lib/pandora/types';

type Tab = 'atlas' | 'card' | 'drift';

export default function PandoraClient({ atlas }: { atlas: PandoraAtlas }) {
  const [tab, setTab] = useState<Tab>('atlas');

  return (
    <div>
      <div className="flex gap-2 mb-4 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
        <TabButton active={tab === 'atlas'} onClick={() => setTab('atlas')}>
          Atlas
        </TabButton>
        <TabButton active={tab === 'card'} onClick={() => setTab('card')}>
          Card <span className="ml-1 text-xs muted">({atlas.counts.cards})</span>
        </TabButton>
        <TabButton active={tab === 'drift'} onClick={() => setTab('drift')}>
          Drift <span className="ml-1 text-xs" style={{ color: 'var(--fire, #d94f4a)' }}>({atlas.counts.drift})</span>
        </TabButton>
      </div>

      {tab === 'atlas' && <AtlasTab atlas={atlas} />}
      {tab === 'card' && <CardTab cards={atlas.cards} />}
      {tab === 'drift' && <DriftTab drift={atlas.drift} />}
    </div>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className="px-3 py-2 text-sm font-medium border-b-2 transition-colors"
      style={{
        borderColor: active ? 'var(--fire, #d94f4a)' : 'transparent',
        color: active ? 'var(--fg)' : 'var(--fg-muted)',
      }}
    >
      {children}
    </button>
  );
}

function AtlasTab({ atlas }: { atlas: PandoraAtlas }) {
  const c = atlas.counts;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatTile label="Pages" value={c.pages} />
        <StatTile label="API routes" value={c.apiRoutes} />
        <StatTile label="Models" value={c.models} />
        <StatTile label="Libs" value={c.libs} />
        <StatTile label="Nav items" value={c.navItems} />
        <StatTile label="LPP files" value={c.lppFiles} />
        <StatTile label="LPP columns" value={c.lppColumns} />
        <StatTile label="Cards" value={c.cards} />
      </div>

      <details className="border rounded p-3" style={{ borderColor: 'var(--border-subtle)' }}>
        <summary className="cursor-pointer font-semibold text-sm">Pages ({atlas.pages.length})</summary>
        <ul className="mt-2 text-xs font-mono space-y-1">
          {atlas.pages.map((p) => (
            <li key={p.file}><code>{p.href}</code> <span className="muted">— {p.file}</span></li>
          ))}
        </ul>
      </details>

      <details className="border rounded p-3" style={{ borderColor: 'var(--border-subtle)' }}>
        <summary className="cursor-pointer font-semibold text-sm">API routes ({atlas.apiRoutes.length})</summary>
        <ul className="mt-2 text-xs font-mono space-y-1">
          {atlas.apiRoutes.map((r) => (
            <li key={r.file}>
              <span className="muted mr-2">[{r.methods.join(',') || '—'}]</span>
              <code>{r.path}</code>
            </li>
          ))}
        </ul>
      </details>

      <details className="border rounded p-3" style={{ borderColor: 'var(--border-subtle)' }}>
        <summary className="cursor-pointer font-semibold text-sm">Models ({atlas.models.length})</summary>
        <ul className="mt-2 text-xs font-mono grid grid-cols-2 md:grid-cols-3 gap-1">
          {atlas.models.map((m) => (
            <li key={m.name}><code>{m.name}</code> <span className="muted">·{m.fields}f</span></li>
          ))}
        </ul>
      </details>

      <details className="border rounded p-3" style={{ borderColor: 'var(--border-subtle)' }}>
        <summary className="cursor-pointer font-semibold text-sm">LPP columns ({atlas.lppColumns.length})</summary>
        <table className="mt-2 text-xs w-full">
          <thead className="text-left muted">
            <tr>
              <th className="pr-3 py-1">key</th>
              <th className="pr-3 py-1">title</th>
              <th className="pr-3 py-1">Standard</th>
              <th className="pr-3 py-1">Expert</th>
              <th className="pr-3 py-1">Conditional</th>
            </tr>
          </thead>
          <tbody>
            {atlas.lppColumns.map((c) => (
              <tr key={c.key}>
                <td className="pr-3 py-1 font-mono">{c.key}</td>
                <td className="pr-3 py-1">{c.title}</td>
                <td className="pr-3 py-1">{c.inStandard ? '✓' : '—'}</td>
                <td className="pr-3 py-1">{c.inExpert ? '✓' : '—'}</td>
                <td className="pr-3 py-1">{c.conditional ? '✓ (guard)' : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>

      <details className="border rounded p-3" style={{ borderColor: 'var(--border-subtle)' }}>
        <summary className="cursor-pointer font-semibold text-sm">LPP files ({atlas.lppFiles.length})</summary>
        <ul className="mt-2 text-xs font-mono space-y-1">
          {atlas.lppFiles.map((f) => (
            <li key={f.path}><code>{f.path}</code> <span className="muted">·{f.loc}L</span></li>
          ))}
        </ul>
      </details>
    </div>
  );
}

function CardTab({ cards }: { cards: PandoraCard[] }) {
  if (cards.length === 0) {
    return (
      <div className="p-6 text-center border rounded" style={{ borderColor: 'var(--border-subtle)' }}>
        <p className="muted text-sm">
          Chưa có card nào trong <code>docs/pandora/</code>.<br />
          Card sẽ được viết ở phase sau (L-1 P3 — nhóm Tiền sau khi L-4 + L-5 xong).
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {cards.map((c) => (
        <div key={c.id} className="border rounded p-3" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex items-baseline gap-2">
            <code className="font-semibold">{c.id}</code>
            {c.sealed && (
              <span className="text-xs px-1.5 py-0.5 rounded" style={{ background: 'var(--surface-2)', color: 'var(--fg-muted)' }}>
                sealed
              </span>
            )}
            {c.mechanism && (
              <span className="text-xs muted">·mechanism: <code>{c.mechanism}</code></span>
            )}
          </div>
          <div className="text-sm mt-1">{c.title}</div>
          <div className="text-xs muted mt-1 font-mono">{c.file}</div>
          {c.ownsRoutes.length > 0 && (
            <div className="text-xs mt-1">owns_routes: {c.ownsRoutes.map((r) => <code key={r} className="mr-1">{r}</code>)}</div>
          )}
        </div>
      ))}
    </div>
  );
}

function DriftTab({ drift }: { drift: PandoraDrift[] }) {
  const [filter, setFilter] = useState<string>('all');
  const byType = useMemo(() => {
    const acc: Record<string, number> = {};
    for (const d of drift) acc[d.type] = (acc[d.type] || 0) + 1;
    return acc;
  }, [drift]);

  const items = filter === 'all' ? drift : drift.filter((d) => d.type === filter);

  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-3">
        <FilterChip active={filter === 'all'} onClick={() => setFilter('all')} label="Tất cả" count={drift.length} />
        {Object.entries(byType).map(([type, count]) => (
          <FilterChip
            key={type}
            active={filter === type}
            onClick={() => setFilter(type)}
            label={type}
            count={count}
          />
        ))}
      </div>

      {items.length === 0 ? (
        <p className="muted text-sm">Không có drift nào khớp filter.</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {items.map((d, i) => (
            <li
              key={i}
              className="border-l-2 pl-3 py-1"
              style={{ borderColor: d.severity === 'red' ? 'var(--fire, #d94f4a)' : '#e0a020' }}
            >
              <span className="text-xs uppercase font-mono mr-2" style={{ color: 'var(--fg-muted)' }}>
                {d.type}
              </span>
              <code>{d.subject}</code>
              <div className="text-xs muted mt-0.5">{d.detail}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FilterChip({ active, onClick, label, count }: { active: boolean; onClick: () => void; label: string; count: number }) {
  return (
    <button
      onClick={onClick}
      className="text-xs px-2 py-1 rounded border transition-colors"
      style={{
        borderColor: active ? 'var(--fire, #d94f4a)' : 'var(--border-subtle)',
        background: active ? 'var(--surface-2)' : 'transparent',
      }}
    >
      {label} <span className="muted">({count})</span>
    </button>
  );
}

function StatTile({ label, value }: { label: string; value: number }) {
  return (
    <div className="border rounded p-3" style={{ borderColor: 'var(--border-subtle)' }}>
      <div className="text-xs muted">{label}</div>
      <div className="text-2xl font-bold font-mono">{value}</div>
    </div>
  );
}

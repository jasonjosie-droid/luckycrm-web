'use client';

// PANDORA · client tabs (Atlas | Card | Drift).
// R2 · Không dùng @mdx-js/react — card body render bằng <pre> nguyên bản.
// P2 · Draft overlay: node có nháp → hiển thị body nháp + badge vàng "BẢN NHÁP · sửa HH:mm · chưa commit".
//      Editor textarea nằm ở tab Card, cho phép chọn card có sẵn hoặc nhập nodeId mới.

import { useMemo, useState } from 'react';
import type { PandoraAtlas, PandoraDrift, PandoraCard } from '@/lib/pandora/types';
import type { DraftPreview } from '@/lib/pandora/drafts';
import { Icon } from '@/components/shell/icons';

type Tab = 'atlas' | 'card' | 'drift';

export default function PandoraClient({
  atlas,
  initialDrafts,
}: {
  atlas: PandoraAtlas;
  initialDrafts: DraftPreview[];
}) {
  const [tab, setTab] = useState<Tab>('atlas');
  const [drafts, setDrafts] = useState<DraftPreview[]>(initialDrafts);

  return (
    <div>
      <div className="flex gap-2 mb-4 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
        <TabButton active={tab === 'atlas'} onClick={() => setTab('atlas')}>
          Atlas
        </TabButton>
        <TabButton active={tab === 'card'} onClick={() => setTab('card')}>
          Card <span className="ml-1 text-xs muted">({atlas.counts.cards})</span>
          {drafts.length > 0 && (
            <span className="ml-1 text-xs" style={{ color: 'var(--status-warn-fg)' }}>·{drafts.length} nháp</span>
          )}
        </TabButton>
        <TabButton active={tab === 'drift'} onClick={() => setTab('drift')}>
          Drift <span className="ml-1 text-xs" style={{ color: 'var(--fire, var(--badge-bad-bg))' }}>({atlas.counts.drift})</span>
        </TabButton>
      </div>

      {tab === 'atlas' && <AtlasTab atlas={atlas} />}
      {tab === 'card' && (
        <CardTab cards={atlas.cards} drafts={drafts} setDrafts={setDrafts} />
      )}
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
        borderColor: active ? 'var(--fire, var(--badge-bad-bg))' : 'transparent',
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
        <table className="lp-table mt-2 text-xs w-full">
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
                <td className="pr-3 py-1">{c.inStandard ? <Icon name="check" size={12} /> : '—'}</td>
                <td className="pr-3 py-1">{c.inExpert ? <Icon name="check" size={12} /> : '—'}</td>
                <td className="pr-3 py-1">{c.conditional ? <span className="inline-flex items-center gap-1"><Icon name="check" size={12} /> (guard)</span> : '—'}</td>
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

// ─── Card tab with editor ───────────────────────────────────────────────────
function CardTab({
  cards,
  drafts,
  setDrafts,
}: {
  cards: PandoraCard[];
  drafts: DraftPreview[];
  setDrafts: (next: DraftPreview[]) => void;
}) {
  // Merge cards + drafts into a single selectable list.
  const draftByNodeId = useMemo(() => {
    const m = new Map<string, DraftPreview>();
    for (const d of drafts) m.set(d.nodeId, d);
    return m;
  }, [drafts]);

  const items = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ nodeId: string; title: string; hasCard: boolean; draft: DraftPreview | null }> = [];
    for (const c of cards) {
      list.push({ nodeId: c.id, title: c.title || c.id, hasCard: true, draft: draftByNodeId.get(c.id) ?? null });
      seen.add(c.id);
    }
    for (const d of drafts) {
      if (seen.has(d.nodeId)) continue;
      list.push({ nodeId: d.nodeId, title: d.nodeId, hasCard: false, draft: d });
    }
    return list.sort((a, b) => a.nodeId.localeCompare(b.nodeId));
  }, [cards, drafts, draftByNodeId]);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(items[0]?.nodeId ?? null);
  const selectedCard = useMemo(() => cards.find((c) => c.id === selectedNodeId) ?? null, [cards, selectedNodeId]);
  const selectedDraft = selectedNodeId ? draftByNodeId.get(selectedNodeId) ?? null : null;

  const [editorMode, setEditorMode] = useState<'view' | 'edit'>('view');
  const [nodeIdInput, setNodeIdInput] = useState('');
  const [bodyInput, setBodyInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  function beginEditExisting() {
    if (!selectedNodeId) return;
    setNodeIdInput(selectedNodeId);
    // P2 FIX-1: nếu đã có nháp → dùng nháp; nếu chưa có nháp nhưng card đã commit
    // (không phải sealed) → seed từ card.body (atlas mới nhất từ git). Sealed card
    // luôn card.body === null theo spec, không có body ở đây được.
    const seed = selectedDraft?.body ?? selectedCard?.body ?? '';
    setBodyInput(seed);
    setEditorMode('edit');
    setMsg(null);
  }
  function beginEditNew() {
    setNodeIdInput('');
    setBodyInput('');
    setEditorMode('edit');
    setMsg(null);
  }
  function cancelEdit() {
    setEditorMode('view');
    setMsg(null);
  }

  async function refreshDrafts() {
    const res = await fetch('/api/pandora/drafts', { cache: 'no-store' });
    if (!res.ok) return;
    const j = (await res.json()) as { drafts?: DraftPreview[] };
    if (j.drafts) setDrafts(j.drafts);
  }

  async function saveDraft() {
    const nodeId = nodeIdInput.trim();
    if (!nodeId) {
      setMsg('nodeId trống');
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/pandora/drafts', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nodeId,
          body: bodyInput,
          baseHash: selectedCard?.bodyHash ?? null,
        }),
      });
      const j = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !j.ok) {
        setMsg(`Save fail: ${j.error ?? res.status}`);
      } else {
        setMsg('Đã lưu nháp.');
        setSelectedNodeId(nodeId);
        await refreshDrafts();
        setEditorMode('view');
      }
    } catch (e) {
      setMsg(`Save fail: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  async function deleteDraft() {
    if (!selectedNodeId) return;
    if (!confirm(`Xoá nháp "${selectedNodeId}"?`)) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/pandora/drafts?nodeId=${encodeURIComponent(selectedNodeId)}`, {
        method: 'DELETE',
      });
      const j = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !j.ok) {
        setMsg(`Delete fail: ${j.error ?? res.status}`);
      } else {
        setMsg('Đã xoá nháp.');
        await refreshDrafts();
      }
    } catch (e) {
      setMsg(`Delete fail: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  if (items.length === 0) {
    return (
      <div className="space-y-3">
        <div className="p-6 text-center border rounded" style={{ borderColor: 'var(--border-subtle)' }}>
          <p className="muted text-sm">
            Chưa có card nào trong <code>docs/pandora/</code> và chưa có nháp nào.
          </p>
          <p className="text-sm mt-2">
            <button onClick={beginEditNew} className="underline">Bắt đầu viết nháp đầu tiên</button>
          </p>
        </div>
        {editorMode === 'edit' && (
          <Editor
            nodeIdInput={nodeIdInput}
            setNodeIdInput={setNodeIdInput}
            bodyInput={bodyInput}
            setBodyInput={setBodyInput}
            onSave={saveDraft}
            onCancel={cancelEdit}
            busy={busy}
            msg={msg}
            allowNodeIdEdit={true}
          />
        )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-12 gap-4">
      <aside className="col-span-4 border rounded p-2 max-h-[70vh] overflow-y-auto" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="flex gap-2 mb-2">
          <button onClick={beginEditNew} className="text-xs px-2 py-1 rounded border" style={{ borderColor: 'var(--border-subtle)' }}>
            + Nháp mới
          </button>
        </div>
        <ul className="space-y-1 text-sm">
          {items.map((it) => (
            <li key={it.nodeId}>
              <button
                onClick={() => { setSelectedNodeId(it.nodeId); setEditorMode('view'); }}
                className="w-full text-left px-2 py-1 rounded hover:bg-black/5"
                style={{
                  background: it.nodeId === selectedNodeId ? 'var(--surface-2)' : 'transparent',
                }}
              >
                <span className="font-mono text-xs">{it.nodeId}</span>
                {it.draft && (
                  <span
                    className="ml-1 text-[10px]"
                    style={{ color: it.draft.stale ? 'var(--fire, var(--badge-bad-bg))' : 'var(--badge-warn-bg)' }}                  ><span style={{ display: 'inline-block', width: 6, height: 6, borderRadius: 999, background: 'currentColor' }} /></span>
                )}
                {!it.hasCard && <span className="ml-1 text-[10px] muted">(chỉ nháp)</span>}
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <section className="col-span-8">
        {selectedNodeId ? (
          <div className="space-y-3">
            <div className="flex items-baseline gap-2">
              <code className="font-semibold">{selectedNodeId}</code>
              {selectedCard?.sealed && (
                <span className="text-xs px-1.5 py-0.5 rounded" style={{ background: 'var(--surface-2)', color: 'var(--fg-muted)' }}>
                  sealed
                </span>
              )}
              {selectedCard?.mechanism && (
                <span className="text-xs muted">·mechanism: <code>{selectedCard.mechanism}</code></span>
              )}
            </div>
            {selectedCard?.file && (
              <div className="text-xs muted font-mono">{selectedCard.file}</div>
            )}
            {selectedCard && selectedCard.ownsRoutes.length > 0 && (
              <div className="text-xs">owns_routes: {selectedCard.ownsRoutes.map((r) => <code key={r} className="mr-1">{r}</code>)}</div>
            )}
            {selectedDraft && <DraftBadge draft={selectedDraft} />}

            {editorMode === 'view' ? (
              <>
                <BodyView draft={selectedDraft} card={selectedCard} />
                <div className="flex gap-2">
                  <button
                    onClick={beginEditExisting}
                    className="text-xs px-2 py-1 rounded border"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    {selectedDraft ? 'Sửa nháp' : 'Sửa'}
                  </button>
                  {selectedDraft && (
                    <button
                      onClick={deleteDraft}
                      disabled={busy}
                      className="text-xs px-2 py-1 rounded border"
                      style={{ borderColor: 'var(--fire, var(--badge-bad-bg))', color: 'var(--fire, var(--badge-bad-bg))' }}
                    >
                      Xoá nháp
                    </button>
                  )}
                </div>
                {msg && <div className="text-xs muted">{msg}</div>}
              </>
            ) : (
              <Editor
                nodeIdInput={nodeIdInput}
                setNodeIdInput={setNodeIdInput}
                bodyInput={bodyInput}
                setBodyInput={setBodyInput}
                onSave={saveDraft}
                onCancel={cancelEdit}
                busy={busy}
                msg={msg}
                allowNodeIdEdit={!selectedCard}
              />
            )}
          </div>
        ) : (
          <div className="muted text-sm">Chọn 1 card / nháp bên trái để xem.</div>
        )}
      </section>
    </div>
  );
}

function DraftBadge({ draft }: { draft: DraftPreview }) {
  const editedAt = new Date(draft.editedAt);
  const hh = String(editedAt.getHours()).padStart(2, '0');
  const mm = String(editedAt.getMinutes()).padStart(2, '0');
  const stale = draft.stale;
  return (
    <div
      className="text-xs px-2 py-1 rounded inline-block"
      style={{
        background: stale ? 'rgba(217,79,74,0.1)' : 'rgba(224,160,32,0.15)',
        color: stale ? 'var(--fire, var(--badge-bad-bg))' : 'var(--status-warn-fg)',
      }}
    >
      <span className="inline-flex items-center gap-1">{stale && <Icon name="warning" size={11} />}{stale ? 'BẢN NHÁP QUÁ 7 NGÀY' : 'BẢN NHÁP'}</span> · sửa {hh}:{mm} · chưa commit
    </div>
  );
}

function BodyView({ draft, card }: { draft: DraftPreview | null; card: PandoraCard | null }) {
  if (draft) {
    return (
      <pre
        className="text-xs p-3 rounded overflow-auto whitespace-pre-wrap"
        style={{ background: 'var(--surface-2)', maxHeight: '50vh' }}
      >
        {draft.body || '(nháp trống)'}
      </pre>
    );
  }
  if (card?.sealed) {
    return (
      <div className="p-3 rounded muted text-sm" style={{ background: 'var(--surface-2)' }}>
        Card này là <strong>sealed</strong>. Body nằm ở <code>PandoraSealed</code>, chỉ đọc qua API /api/pandora/sealed sau step-up TOTP.
      </div>
    );
  }
  if (card?.body) {
    // FIX-1: non-sealed card đã commit — render nguyên văn từ atlas (không cần đọc file server-side).
    return (
      <pre
        className="text-xs p-3 rounded overflow-auto whitespace-pre-wrap"
        style={{ background: 'var(--surface-2)', maxHeight: '50vh' }}
      >
        {card.body}
      </pre>
    );
  }
  return (
    <div className="p-3 rounded muted text-sm" style={{ background: 'var(--surface-2)' }}>
      Không có nội dung.
    </div>
  );
}

function Editor({
  nodeIdInput,
  setNodeIdInput,
  bodyInput,
  setBodyInput,
  onSave,
  onCancel,
  busy,
  msg,
  allowNodeIdEdit,
}: {
  nodeIdInput: string;
  setNodeIdInput: (v: string) => void;
  bodyInput: string;
  setBodyInput: (v: string) => void;
  onSave: () => void;
  onCancel: () => void;
  busy: boolean;
  msg: string | null;
  allowNodeIdEdit: boolean;
}) {
  return (
    <div className="space-y-2">
      <div>
        <label className="text-xs muted block mb-1">nodeId <span className="text-[10px]">(kebab, dấu chấm phân cấp — VD accounts.close-book)</span></label>
        <input
          value={nodeIdInput}
          onChange={(e) => setNodeIdInput(e.target.value)}
          className="w-full text-sm font-mono px-2 py-1 rounded border"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--surface-1)' }}
          disabled={!allowNodeIdEdit}
          placeholder="section.feature-name"
        />
      </div>
      <div>
        <label className="text-xs muted block mb-1">body (markdown)</label>
        <textarea
          value={bodyInput}
          onChange={(e) => setBodyInput(e.target.value)}
          className="w-full text-xs font-mono px-2 py-2 rounded border"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--surface-1)', minHeight: '40vh' }}
          placeholder={`## Hoạt động được là nhờ gì\n<diễn giải>\n\n## Vì sao thiết kế thế này\n<ý đồ>\n\n## Đụng vào thì hỏng gì\n<landmine>`}
        />
      </div>
      <div className="flex gap-2 items-center">
        <button
          onClick={onSave}
          disabled={busy}
          className="text-xs px-3 py-1 rounded border font-semibold"
          style={{ borderColor: 'var(--fire, var(--badge-bad-bg))', background: 'var(--fire, var(--badge-bad-bg))', color: 'white' }}
        >
          {busy ? '…' : 'Lưu nháp'}
        </button>
        <button
          onClick={onCancel}
          disabled={busy}
          className="text-xs px-3 py-1 rounded border"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          Huỷ
        </button>
        {msg && <span className="text-xs muted ml-2">{msg}</span>}
      </div>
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
              style={{ borderColor: d.severity === 'red' ? 'var(--fire, var(--badge-bad-bg))' : 'var(--badge-warn-bg)' }}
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
        borderColor: active ? 'var(--fire, var(--badge-bad-bg))' : 'var(--border-subtle)',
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

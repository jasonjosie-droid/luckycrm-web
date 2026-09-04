'use client';

// K7a-v2 · V5 — Tab Database: 16 mục danh mục (theo cột sheet Database) + panel value bên phải.
// Danh sách mục SINH TỪ DỮ LIỆU (buildDatabaseItems) — không viết cứng nhánh (E12a · guard `(i)`).
// `Ngách Nhỏ` và `Tiêu chí` hiện thành 1 mục cho mỗi nhánh NICHE_MAJOR active (D101a).

import { useState } from 'react';
import type { DatabaseItem } from './database-items';
import KindPanel from './KindPanel';
import AccountTypesPanel from './AccountTypesPanel';

type Props = { items: DatabaseItem[] };

export default function DatabaseTab({ items }: Props) {
  const [selectedId, setSelectedId] = useState<string>(items[0]?.id ?? '');
  const selected = items.find((i) => i.id === selectedId) ?? items[0];

  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
      <aside className="md:col-span-1">
        <div className="text-xs uppercase text-secondary mb-2 tracking-wide">
          Mục ({items.length})
        </div>
        <ul className="rounded-lg border border-decorative divide-y divide-decorative overflow-hidden">
          {items.map((it) => (
            <li key={it.id}>
              <button
                onClick={() => setSelectedId(it.id)}
                className={'w-full text-left px-3 py-2 text-sm hover:bg-surface-raised ' + (
                  it.id === selected?.id ? 'bg-surface-raised font-semibold' : ''
                )}
              >
                {it.label}
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <div className="md:col-span-3">
        {selected && selected.kind === 'ACCOUNT_TYPE' ? (
          <AccountTypesPanel />
        ) : selected ? (
          <KindPanel
            kind={selected.kind}
            parentValue={selected.parentValue}
            title={selected.label}
            subtitle={
              selected.parentValue
                ? <>Nhánh cha (<code>NICHE_MAJOR</code>): <b>{selected.parentValue}</b></>
                : undefined
            }
            warningNote={selected.warningNote}
            allowGlobalDefault={true}
          />
        ) : null}
      </div>
    </div>
  );
}

'use client';

// K7a-v2 · V5 — Client cho /settings/catalog (D99 vế 3 · D101a · D102).
//
// TABLIST 4 tab (khai từ `tabs.ts` dưới dạng DỮ LIỆU) — thêm tab thứ 5 (OAuth Sheet · khối `S`)
// chỉ cần thêm dòng vào CATALOG_TABS, không viết lại logic (D102).
//
// Mỗi tab có NHÃN PHẠM VI hiện rõ (D102): "Dùng chung mọi nhóm" ↔ "Chỉ nhóm ⟨tên⟩".
// K7a-v2 4 tab đầu đều `scope: 'global'`; tab thứ 5 sẽ `scope: 'per-workspace'` khi khối S dựng.

import { useState } from 'react';
import { CATALOG_TABS, scopeLabel } from './tabs';
import DatabaseTab from './DatabaseTab';
import CurrenciesPanel from './CurrenciesPanel';
import KindPanel from './KindPanel';
import AosSheetTab from './AosSheetTab';
import type { DatabaseItem } from './database-items';
import type { SyncTargetMeta } from '@/lib/aos-sheet/sync-targets';

type Currency = {
  id: number;
  code: string;
  name: string;
  decimals: number;
  active: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
};

type Props = {
  databaseItems: DatabaseItem[];
  currencies: Currency[];
  workspaceName: string | null;
  currentSheetId: string | null;
  // K7c-γ · V2 · D128c — timestamps đổi link + dismiss (ISO strings từ server).
  sheetLinkChangedAt: string | null;
  sheetLinkAlertDismissedAt: string | null;
  // K7c-γ · V1 · SYNC_TARGET_META từ bảng khai server — render nút từ dữ liệu.
  syncTargets: readonly SyncTargetMeta[];
};

export default function CatalogClient({
  databaseItems,
  currencies,
  workspaceName,
  currentSheetId,
  sheetLinkChangedAt,
  sheetLinkAlertDismissedAt,
  syncTargets,
}: Props) {
  const [activeId, setActiveId] = useState<string>(CATALOG_TABS[0]?.id ?? 'database');
  const active = CATALOG_TABS.find((t) => t.id === activeId) ?? CATALOG_TABS[0];

  return (
    <div className="max-w-6xl mx-auto py-8 px-4">
      <div className="mb-4">
        <h1 className="text-2xl font-strong">Danh mục · Catalog</h1>
        <p className="text-sm text-secondary mt-1">
          Tất cả danh mục lựa chọn dùng chung ở một chỗ.
        </p>
      </div>

      {/* Tab bar */}
      <div className="mb-4 flex flex-wrap gap-1 border-b border-decorative" role="tablist" aria-label="Catalog tabs">
        {CATALOG_TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={t.id === activeId}
            data-selected={t.id === activeId ? '' : undefined}
            onClick={() => setActiveId(t.id)}
            className={'px-4 py-2 text-sm font-medium border-b-2 -mb-px ' + (
              t.id === activeId
                ? 'border-primary text-primary'
                : 'border-transparent text-secondary hover:text-primary'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Nhãn phạm vi bắt buộc (D102) — nói rõ tab này sửa gì */}
      {active && (
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-decorative bg-surface-panel px-3 py-1 text-xs">
          <span className="text-secondary">Phạm vi:</span>
          <b>{scopeLabel(active.scope, workspaceName)}</b>
        </div>
      )}

      {/* Tab content */}
      <div>
        {active?.id === 'database' && <DatabaseTab items={databaseItems} />}
        {active?.id === 'currencies' && <CurrenciesPanel initial={currencies} />}
        {active?.id === 'job-titles' && (
          <KindPanel
            kind="JOB_TITLE"
            title="Chức vụ · Job Titles"
            subtitle={
              <>
                Áp cho <b>mọi bậc</b>, danh sách <b>MỞ</b>, không bắt buộc. Chức vụ <b>KHÔNG</b> quyết định quyền — chỉ mô tả *làm nghề gì*.
              </>
            }
            allowGlobalDefault={true}
          />
        )}
        {active?.id === 'expense-categories' && (
          <KindPanel
            kind="EXPENSE_CATEGORY"
            title="Khoản chi · Expense Categories"
            subtitle={
              <>
                Nhãn phổ thông (VD <code>Lương</code>) là <b>global</b>; nhãn riêng của nhóm (VD *&quot;Chi hoa hồng cho anh X&quot;*) mặc định <b>per-workspace</b>.
                Bỏ tick &quot;áp dụng mọi nhóm&quot; khi giá trị chỉ dùng ở nhóm này (D89 miễn trừ RULE-2 chỉ cho <code>Currency</code>).
              </>
            }
            allowGlobalDefault={false}
          />
        )}
        {active?.id === 'aos-sheet' && (
          <AosSheetTab
            currentSheetId={currentSheetId}
            workspaceName={workspaceName}
            sheetLinkChangedAt={sheetLinkChangedAt}
            sheetLinkAlertDismissedAt={sheetLinkAlertDismissedAt}
            syncTargets={syncTargets}
          />
        )}
      </div>
    </div>
  );
}

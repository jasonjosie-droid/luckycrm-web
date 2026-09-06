// K-ADS-SCANNER-UX-EXTRACT · CP-2 · pagination + page-size row (lines 692-703).
// Behavior-preserve: identical Trước/Sau + pageSize select.

'use client';

import { btnSm, inp, muted } from './styles';
import { PAGE_SIZES } from './types';

export type PaginationRowProps = {
  page: number;
  totalPages: number;
  total: number;
  pageSize: string;
  setPageSize: (v: string) => void;
  setPage: (n: number) => void;
};

export function PaginationRow({ page, totalPages, total, pageSize, setPageSize, setPage }: PaginationRowProps) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'var(--sp-4)', borderTop: '1px solid var(--border-decorative)', paddingTop: 'var(--sp-4)' }}>
      <span style={muted}>Trang {page}/{totalPages} · {total} record</span>
      <div style={{ display: 'flex', gap: 'var(--sp-2b)', alignItems: 'center' }}>
        <button type="button" onClick={() => setPage(Math.max(1, page - 1))} disabled={page <= 1} style={btnSm}>Trước</button>
        <select value={pageSize} onChange={(e) => setPageSize(e.target.value)} style={inp}>
          {PAGE_SIZES.map((v) => <option key={v} value={v}>{v}</option>)}
        </select>
        <button type="button" onClick={() => setPage(Math.min(totalPages, page + 1))} disabled={page >= totalPages} style={btnSm}>Sau</button>
      </div>
    </div>
  );
}

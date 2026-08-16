'use client';

// K4 · FUND v2 · V2 · "Quỹ Giữ per người" (D69 · D39 · D114f).
//
// D69 (Jason chốt 14/08): Quỹ Giữ = số tiền X ĐÃ GÓP vào quỹ.
//   - Giang chưa góp = 0 (KHÔNG phải −442.948.917,7 như sheet).
//   - Giang góp 221.474.459 ⇒ Giang 221,4tr / Châu 442,9tr — CẢ HAI DƯƠNG.
// [HARD] RULE-4: CẤM chép công thức từ sheet — sheet tính CÔNG NỢ TƯƠNG ĐỐI, sai.
//
// D114f: `Quỹ Giữ(X) = Σ FundContribution(X) + Σ ProfitSplit(X, toCapital=true)`.
// Import chung `sumHoldingsByUser` từ fund-holdings.mjs — cả test và UI đọc 1 nguồn.
//
// D39: hiện ở trang Fund, MỌI FOUNDER cùng workspace xem được (page.tsx đã gác LEADER+
// nên list này đến chỉ vai đã qua cửa; canManageContrib gác WRITE riêng).

import { useMemo } from 'react';
// [HARD] Import THẲNG từ `.mjs` sidecar — barrel `@/lib/treasury` re-export `service.ts`
// kéo `db.ts` → `ws-context.ts` → `node:async_hooks` (server-only). 'use client' component
// KHÔNG được import server module qua barrel (cùng luật `feedback_lkcrm_no_touch_modules`).
// fund-holdings.mjs là hàm thuần, an toàn cả 2 phía.
import { sumHoldingsByUser } from '@/lib/treasury/fund-holdings.mjs';
import type { ContributionRow, ProfitSplitRow } from '@/lib/treasury/fund-holdings.mjs';
import type { FounderOption } from './ContribFormModal';

type Props = {
  contributions: ContributionRow[];
  profitSplits: ProfitSplitRow[];
  founders: FounderOption[];
};

const fmtVnd = (v: number | string | null | undefined) =>
  v == null || v === '' ? '' : '₫' + Math.round(Number(v)).toLocaleString('en-US');

export default function HoldingsPanel({ contributions, profitSplits, founders }: Props) {
  const { rows, nonVnd, totalVnd } = useMemo(() => {
    const { byUser, nonVndByCurrency } = sumHoldingsByUser({ contributions, profitSplits });
    const namesByUid = new Map<number, string>();
    for (const f of founders) namesByUid.set(f.id, f.name);
    // Kết hợp: mỗi founder hiện dòng riêng (kể cả 0), + user đã xoá.
    const seen = new Set<number | null>();
    const list: Array<{ userId: number | null; name: string; contribVnd: number; profitVnd: number; totalVnd: number }> = [];
    for (const f of founders) {
      const b = byUser.get(f.id);
      seen.add(f.id);
      list.push({
        userId: f.id,
        name: f.name,
        contribVnd: b?.contributionsVnd ?? 0,
        profitVnd: b?.profitCapitalVnd ?? 0,
        totalVnd: b?.vnd ?? 0,
      });
    }
    for (const [uid, b] of byUser) {
      if (uid == null) {
        list.push({ userId: null, name: '(người dùng đã xoá)', contribVnd: b.contributionsVnd, profitVnd: b.profitCapitalVnd, totalVnd: b.vnd });
      } else if (!seen.has(uid)) {
        list.push({ userId: uid, name: `người dùng đã xoá (#${uid})`, contribVnd: b.contributionsVnd, profitVnd: b.profitCapitalVnd, totalVnd: b.vnd });
      }
    }
    const total = list.reduce((s, r) => s + r.totalVnd, 0);
    return { rows: list, nonVnd: nonVndByCurrency, totalVnd: total };
  }, [contributions, profitSplits, founders]);

  return (
    <div className="th-panel">
      <div className="th-panel-title">
        <span>
          Quỹ Giữ per Người <span className="th-panel-subtitle">= Σ Góp Quỹ + Σ Chia Lãi (đã tick vốn góp) · D69 · D114f</span>
        </span>
        <div className="th-panel-actions">
          <details style={{ position: 'relative' }}>
            <summary className="th-btn-mini" style={{ cursor: 'help' }} aria-label="Giải thích Quỹ Giữ">?</summary>
            <div
              className="card p-3"
              style={{ position: 'absolute', right: 0, top: '100%', width: 340, zIndex: 10, background: 'var(--surface, #fff)', border: '1px solid var(--border, #e5e7eb)' }}
            >
              <div className="text-sm font-semibold mb-1">Quỹ Giữ là gì?</div>
              <p className="text-xs mb-2">Là tổng tiền mỗi người ĐÃ GÓP vào quỹ chung — cộng thêm phần lãi được chia MÀ TICK &quot;chuyển thành vốn góp&quot; (D114f · D72).</p>
              <p className="text-xs mb-2">Người chưa góp lần nào ⇒ <b>0</b> (không âm).</p>
              <div className="text-xs" style={{ background: 'var(--status-warn-bg, #fff3cd)', padding: 6, borderRadius: 4, color: 'var(--status-warn-fg, #664d03)' }}>
                [HARD] <b>Con số này KHÁC ô cùng tên trong Google Sheet.</b> Sheet đang tính công nợ tương đối giữa 2 người (đối xứng ±442.948.917,7) — Jason đã chốt <b>sheet sai</b> (D69 · RULE-4).
              </div>
            </div>
          </details>
        </div>
      </div>

      <div className="th-plain-table-wrap" style={{ maxHeight: 300, overflow: 'auto' }}>
        <table className="th-plain-table" style={{ borderCollapse: 'separate', borderSpacing: 0, width: '100%' }}>
          <thead>
            <tr>
              <th style={{ minWidth: 160 }}>Người</th>
              <th style={{ minWidth: 130, textAlign: 'right' }}>Đã Góp (VNĐ)</th>
              <th style={{ minWidth: 130, textAlign: 'right' }}>Lãi tick (VNĐ)</th>
              <th style={{ minWidth: 140, textAlign: 'right' }}>Quỹ Giữ (VNĐ)</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} style={{ padding: 16, textAlign: 'center', color: 'var(--text-muted, #6b7280)' }}>
                  Chưa có FOUNDER nào trong workspace này (D114d).
                </td>
              </tr>
            ) : rows.map((r) => (
              <tr key={String(r.userId)}>
                <td>{r.name}</td>
                <td style={{ textAlign: 'right' }}>{fmtVnd(r.contribVnd)}</td>
                <td style={{ textAlign: 'right' }}>{fmtVnd(r.profitVnd)}</td>
                <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtVnd(r.totalVnd)}</td>
              </tr>
            ))}
            {rows.length > 0 && (
              <tr>
                <td style={{ fontWeight: 600 }}>Tổng</td>
                <td></td>
                <td></td>
                <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmtVnd(totalVnd)}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {Object.keys(nonVnd).length > 0 && (
        <div className="p-2 text-xs" style={{ background: 'var(--status-warn-bg, #fff3cd)', color: 'var(--status-warn-fg, #664d03)' }}>
          <b>Chú ý:</b> Có đóng góp non-VND bỏ ngoài Quỹ Giữ (không có tỷ giá thật cùng kỳ — §N6 · D30a):
          {Object.entries(nonVnd).map(([code, amt]) => ` ${code}: ${amt.toLocaleString('en-US')}`).join(' ·')}
        </div>
      )}
    </div>
  );
}

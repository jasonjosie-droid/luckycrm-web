'use client';

// K4b · Tầng 1 · "Quỹ & Người" — 6 cột giá trị · HAI khái niệm TÁCH BẠCH (D116).
//
// K4 (D69 · D114f) đã có `sumHoldingsByUser` → Quỹ Giữ. K4b thêm
// `sumStillHoldingByUser` → thêm cột `Đã rút` + `Còn giữ` mà KHÔNG đè Quỹ Giữ.
// K4c (D117) thêm vế `Σ Expense(isPersonalAdvance)` vào Quỹ Giữ + cột con "Ứng CN".
//   Quỹ Giữ(X) = Σ FundContribution + Σ ProfitSplit(toCapital) + Σ Expense(isPersonalAdvance) ← D69 · D114f · D117
//   Đã rút(X)  = Σ Expense(cat='Rút quỹ' · paidBy khớp X)             ← D115(1)
//   Còn giữ(X) = Quỹ Giữ − Đã rút                                     ← D116 (mới)
//
// [HARD] Hai cột "Quỹ Giữ" và "Còn giữ" KHÔNG được gộp — mỗi cột trả lời câu hỏi
// khác. Guard (h) canh: nhãn "Quỹ Giữ" cấm áp cho biểu thức có vế trừ.
//
// Hàng tổng ĐẶT TRÊN dữ liệu (V3 · D115a①).

import { useMemo } from 'react';
// §TREASURY-2-DOORS · D275 · nhập qua cửa client-safe, không sâu vào miền.
import {
  sumStillHoldingByUser,
  type ContributionRow,
  type ProfitSplitRow,
  type WithdrawalRow,
  type PersonalAdvanceRow,
} from '@/lib/treasury/client';
import type { FounderOption } from '../_client/ContributionLedger';

type Props = {
  contributions: ContributionRow[];
  profitSplits: ProfitSplitRow[];
  withdrawals: WithdrawalRow[];
  personalAdvances: PersonalAdvanceRow[];    // K4c · D117
  founders: FounderOption[];
  // K5b · V5 · D126b · Subset contributions TRONG KỲ đã chọn — dùng cho cột
  // "Góp trong kỳ" cạnh "Đã Góp" (luỹ kế). Không phá D69 (Quỹ Giữ vẫn LUỸ KẾ).
  contributionsInPeriod?: ContributionRow[];
  period?: { from: string; to: string };
};

const fmtVnd = (v: number | string | null | undefined) =>
  v == null || v === '' ? '' : '₫' + Math.round(Number(v)).toLocaleString('en-US');

function fmtSigned(v: number): string {
  const rounded = Math.round(v);
  if (rounded === 0) return '₫0';
  const s = fmtVnd(Math.abs(rounded));
  return rounded < 0 ? `−${s.replace('₫', '')} ₫` : s;
}

export default function HoldingsPanel({ contributions, profitSplits, withdrawals, personalAdvances, founders, contributionsInPeriod, period }: Props) {
  const { rows, nonVndByCurrency, nonVndWithdrawnByCurrency, totals } = useMemo(() => {
    const founderRefs = founders.map((f) => ({ id: f.id, name: f.name }));
    const { byUser, nonVndByCurrency, nonVndWithdrawnByCurrency } = sumStillHoldingByUser({
      contributions, profitSplits, personalAdvances, withdrawals, founders: founderRefs,
    });

    // K5b · V5 · D126b · Gộp "Góp trong kỳ" per FOUNDER — CHỈ VND (nhất quán
    // sumHoldingsByUser). Không dựng hàm thuần thứ hai — logic đơn giản một chỗ.
    const periodByUser = new Map<number | null, number>();
    for (const c of contributionsInPeriod ?? []) {
      if ((c.currency || 'VND').toUpperCase() !== 'VND') continue;
      const n = Number(c.amount);
      if (!Number.isFinite(n)) continue;
      const uid = c.contributorUserId;
      periodByUser.set(uid, (periodByUser.get(uid) ?? 0) + n);
    }

    const seen = new Set<number | null>();
    const list: Array<{
      userId: number | null;
      name: string;
      contribVnd: number;
      contribInPeriodVnd: number;   // K5b · V5 · D126b — MỚI
      profitVnd: number;
      advanceVnd: number;
      quyGiuVnd: number;
      withdrawnVnd: number;
      conGiuVnd: number;
    }> = [];

    for (const f of founders) {
      const b = byUser.get(f.id);
      seen.add(f.id);
      list.push({
        userId: f.id,
        name: f.name,
        contribVnd: b?.contributionsVnd ?? 0,
        contribInPeriodVnd: periodByUser.get(f.id) ?? 0,
        profitVnd: b?.profitCapitalVnd ?? 0,
        advanceVnd: b?.personalAdvanceVnd ?? 0,
        quyGiuVnd: b?.quyGiuVnd ?? 0,
        withdrawnVnd: b?.withdrawnVnd ?? 0,
        conGiuVnd: b?.conGiuVnd ?? 0,
      });
    }
    for (const [uid, b] of byUser) {
      if (seen.has(uid)) continue;
      const label = uid == null ? '(người dùng đã xoá / paidBy không khớp)' : `người dùng đã xoá (#${uid})`;
      list.push({
        userId: uid,
        name: label,
        contribVnd: b.contributionsVnd,
        contribInPeriodVnd: periodByUser.get(uid) ?? 0,
        profitVnd: b.profitCapitalVnd,
        advanceVnd: b.personalAdvanceVnd,
        quyGiuVnd: b.quyGiuVnd,
        withdrawnVnd: b.withdrawnVnd,
        conGiuVnd: b.conGiuVnd,
      });
    }

    const totals = list.reduce(
      (acc, r) => ({
        contribVnd: acc.contribVnd + r.contribVnd,
        contribInPeriodVnd: acc.contribInPeriodVnd + r.contribInPeriodVnd,
        profitVnd: acc.profitVnd + r.profitVnd,
        advanceVnd: acc.advanceVnd + r.advanceVnd,
        quyGiuVnd: acc.quyGiuVnd + r.quyGiuVnd,
        withdrawnVnd: acc.withdrawnVnd + r.withdrawnVnd,
        conGiuVnd: acc.conGiuVnd + r.conGiuVnd,
      }),
      { contribVnd: 0, contribInPeriodVnd: 0, profitVnd: 0, advanceVnd: 0, quyGiuVnd: 0, withdrawnVnd: 0, conGiuVnd: 0 },
    );

    return { rows: list, nonVndByCurrency, nonVndWithdrawnByCurrency, totals };
  }, [contributions, profitSplits, personalAdvances, withdrawals, founders, contributionsInPeriod]);

  return (
    <div className="th-holdings">
      <div className="th-holdings-help">
        <b>Ba nguồn CỘNG vào Quỹ Giữ (D69 · D114f · D117):</b>
        <span> · <b>Đã góp</b> tiền mặt vào quỹ</span>
        <span> · <b>Lãi vào vốn</b> (D72 tick từng lần)</span>
        <span> · <b>Ứng CN</b> = chi cá nhân tick "Ứng cá nhân" (D117 · MỚI)</span>
        <span> · <b>Còn giữ</b> = Quỹ Giữ − Đã rút (D116 · MỚI)</span>
        <span className="th-holdings-help-warn"> · KHÁC ô cùng tên trong Google Sheet (sheet tính công nợ tương đối, sai — D69 · RULE-4)</span>
      </div>

      {/* K5b · V5 · D126b · NHÃN NHÓM cột: 3 cột đầu + Quỹ Giữ + Còn giữ = LUỸ KẾ
          (từ đầu tới nay · D69). Cột "Góp trong kỳ" = theo kỳ đã chọn (Tầng 2/3/4).
          Chú thích ở nhóm, KHÔNG tag từng ô. */}
      <div className="th-ledger-table-wrap">
        <table className="th-ledger-table">
          <thead>
            <tr>
              <th rowSpan={2} style={{ minWidth: 140, verticalAlign: 'bottom' }}>Người</th>
              <th colSpan={5} style={{ textAlign: 'center', fontStyle: 'italic', fontSize: 11, color: 'var(--muted)' }}>Luỹ kế · từ đầu tới nay (D69 · KHÔNG cắt kỳ)</th>
              <th colSpan={1} style={{ textAlign: 'center', fontStyle: 'italic', fontSize: 11, color: 'var(--muted)', background: 'var(--m11-panel-alt)' }}>
                Trong kỳ{period ? ` · ${period.from} → ${period.to}` : ''} (D126b)
              </th>
              <th colSpan={1} style={{ textAlign: 'center', fontStyle: 'italic', fontSize: 11, color: 'var(--muted)' }}>Luỹ kế</th>
            </tr>
            <tr>
              <th style={{ minWidth: 120, textAlign: 'right' }}>Đã Góp</th>
              <th style={{ minWidth: 120, textAlign: 'right' }}>Lãi vào vốn</th>
              <th style={{ minWidth: 120, textAlign: 'right' }} title="D117 · chi cá nhân tick Ứng cá nhân — suy vào Quỹ Giữ">Ứng CN (D117)</th>
              <th style={{ minWidth: 140, textAlign: 'right', background: 'var(--m11-panel-alt)' }}>Quỹ Giữ (D69)</th>
              <th style={{ minWidth: 120, textAlign: 'right' }}>Đã rút</th>
              <th style={{ minWidth: 130, textAlign: 'right', background: 'var(--m11-panel-alt)' }} title="D126b · Góp trong kỳ đã chọn — KHÔNG đưa vào Quỹ Giữ (Quỹ Giữ luôn LUỸ KẾ · D69)">Góp trong kỳ</th>
              <th style={{ minWidth: 140, textAlign: 'right', background: 'var(--m11-panel-alt)' }}>Còn giữ (D116)</th>
            </tr>
            {/* Hàng tổng ĐẶT TRÊN dữ liệu · V3 · D115a① */}
            <tr className="th-ledger-total-top">
              <th>Tổng</th>
              <th style={{ textAlign: 'right' }}>{fmtVnd(totals.contribVnd)}</th>
              <th style={{ textAlign: 'right' }}>{fmtVnd(totals.profitVnd)}</th>
              <th style={{ textAlign: 'right' }}>{fmtVnd(totals.advanceVnd)}</th>
              <th style={{ textAlign: 'right', fontWeight: 700 }}>{fmtVnd(totals.quyGiuVnd)}</th>
              <th style={{ textAlign: 'right' }}>{fmtVnd(totals.withdrawnVnd)}</th>
              <th style={{ textAlign: 'right', fontWeight: 600 }}>{fmtVnd(totals.contribInPeriodVnd)}</th>
              <th style={{ textAlign: 'right', fontWeight: 700 }}>{fmtSigned(totals.conGiuVnd)}</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="th-ledger-empty">
                  Chưa có FOUNDER nào trong workspace này (D114d).
                </td>
              </tr>
            ) : rows.map((r) => (
              <tr key={String(r.userId)}>
                <td>{r.name}</td>
                <td style={{ textAlign: 'right' }} title="D69 · Đã góp tiền mặt vào quỹ (luỹ kế)">{fmtVnd(r.contribVnd)}</td>
                <td style={{ textAlign: 'right' }} title="D72 · Lãi tick vào vốn góp">{fmtVnd(r.profitVnd)}</td>
                <td style={{ textAlign: 'right' }} title="D117 · Chi cá nhân tick Ứng cá nhân — suy vào Quỹ Giữ">{fmtVnd(r.advanceVnd)}</td>
                <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtVnd(r.quyGiuVnd)}</td>
                <td style={{ textAlign: 'right' }}>{fmtVnd(r.withdrawnVnd)}</td>
                <td style={{ textAlign: 'right', fontWeight: 600 }} title="D126b · Góp trong kỳ đã chọn — chỉ cột này theo kỳ">{fmtVnd(r.contribInPeriodVnd)}</td>
                <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmtSigned(r.conGiuVnd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {(Object.keys(nonVndByCurrency).length > 0 || Object.keys(nonVndWithdrawnByCurrency).length > 0) && (
        <div className="th-ledger-warn">
          <b>Chú ý:</b> Có khoản non-VND bỏ ngoài (không có tỷ giá thật cùng kỳ — §N6 · D30a):
          {Object.keys(nonVndByCurrency).length > 0 && (
            <span> · Góp: {Object.entries(nonVndByCurrency).map(([k, v]) => `${k}: ${v.toLocaleString('en-US')}`).join(' ·')}</span>
          )}
          {Object.keys(nonVndWithdrawnByCurrency).length > 0 && (
            <span> · Rút: {Object.entries(nonVndWithdrawnByCurrency).map(([k, v]) => `${k}: ${v.toLocaleString('en-US')}`).join(' ·')}</span>
          )}
        </div>
      )}
    </div>
  );
}

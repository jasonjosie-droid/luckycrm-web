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
// K-TREASURY-FUND-V2-α (D383): name-hashed avatar bubble — REUSE (vế⑤),
// spec:236-249 person progress rows + spec:276 table "Người" column.
import { avatarHue, HUE_STYLES } from '@/lib/color-hash';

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

  // K-TREASURY-FUND-V2-α (D383): hero "Còn giữ toàn quỹ" + per-person progress
  // list — spec:227-249. Progress % = share of TOTAL còn-giữ (existing
  // `totals.conGiuVnd` + per-row `conGiuVnd`, already computed above — pure
  // presentation, 0 new formula per ④/⑥). Rows with 0-or-negative conGiuVnd
  // render 0-width bar (visual only, no data change).
  const heroTotal = totals.conGiuVnd;
  const progressRows = rows.filter((r) => r.userId != null);

  return (
    <div className="th-holdings">
      <div className="th-holdings-help">
        <b>Ba nguồn CỘNG vào Quỹ Giữ:</b>
        <span> · <b>Đã góp</b> tiền mặt vào quỹ</span>
        <span> · <b>Lãi vào vốn</b> tick từng lần</span>
        <span> · <b>Ứng CN</b> = chi cá nhân tick "Ứng cá nhân"</span>
        <span> · <b>Còn giữ</b> = Quỹ Giữ − Đã rút</span>
      </div>

      {/* Hero + person progress — spec:227-249 */}
      <div className="tfv2-t1-grid">
        <div className="tfv2-hero">
          <span className="tfv2-hero-label">Còn giữ toàn quỹ</span>
          <span className="tfv2-hero-value">{fmtVnd(heroTotal)}</span>
          <span className="tfv2-hero-meta">{progressRows.length} người giữ · luỹ kế</span>
        </div>
        <div className="tfv2-person-list">
          {progressRows.map((r) => {
            const hue = HUE_STYLES[avatarHue(r.name)];
            const share = heroTotal > 0 ? Math.max(0, Math.min(100, (r.conGiuVnd / heroTotal) * 100)) : 0;
            return (
              <div key={String(r.userId)} className="tfv2-person-row">
                <span className="tfv2-person-name" title={r.name}>
                  <span className="tfv2-avatar-bubble" style={{ background: hue.bg, color: hue.fg }}>{r.name.charAt(0).toUpperCase()}</span>
                  {r.name}
                </span>
                <div className="tfv2-person-bar-track">
                  <div className="tfv2-person-bar-fill" style={{ width: `${share}%`, background: `linear-gradient(90deg, ${hue.bg}, ${hue.fg})` }} />
                </div>
                <span className="tfv2-person-val">
                  {fmtSigned(r.conGiuVnd)} <span className="tfv2-person-pct">{share.toFixed(0)}%</span>
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* K5b · V5 · D126b · NHÃN NHÓM cột: 3 cột đầu + Quỹ Giữ + Còn giữ = LUỸ KẾ
          (từ đầu tới nay · D69). Cột "Góp trong kỳ" = theo kỳ đã chọn (Tầng 2/3/4).
          Chú thích ở nhóm, KHÔNG tag từng ô. */}
      <div className="tfv2-table-wrap">
        <table className="tfv2-table">
          <thead>
            <tr>
              <th rowSpan={2} style={{ minWidth: 140, verticalAlign: 'bottom' }}>Người</th>
              <th colSpan={5} className="tfv2-fg-muted-cell" style={{ textAlign: 'center', fontStyle: 'italic', fontSize: 11 }}>Luỹ kế · từ đầu tới nay</th>
              <th colSpan={1} className="tfv2-hl" style={{ textAlign: 'center', fontStyle: 'italic', fontSize: 11 }}>
                Trong kỳ{period ? ` · ${period.from} → ${period.to}` : ''}
              </th>
              <th colSpan={1} className="tfv2-fg-muted-cell" style={{ textAlign: 'center', fontStyle: 'italic', fontSize: 11 }}>Luỹ kế</th>
            </tr>
            <tr>
              <th className="tfv2-num">Đã Góp</th>
              <th className="tfv2-num">Lãi vào vốn</th>
              <th className="tfv2-num" title="Chi cá nhân tick Ứng cá nhân — suy vào Quỹ Giữ">Ứng CN</th>
              <th className="tfv2-num tfv2-hl">Quỹ Giữ</th>
              <th className="tfv2-num">Đã rút</th>
              <th className="tfv2-num tfv2-hl" title="Góp trong kỳ đã chọn — KHÔNG đưa vào Quỹ Giữ (Quỹ Giữ luôn LUỸ KẾ)">Góp trong kỳ</th>
              <th className="tfv2-num">Còn giữ</th>
            </tr>
            {/* Hàng tổng ĐẶT TRÊN dữ liệu · V3 · D115a① */}
            <tr className="tfv2-row-total">
              <td>Σ Tổng</td>
              <td className="tfv2-num">{fmtVnd(totals.contribVnd)}</td>
              <td className="tfv2-num">{fmtVnd(totals.profitVnd)}</td>
              <td className="tfv2-num">{fmtVnd(totals.advanceVnd)}</td>
              <td className="tfv2-num tfv2-fg-pos">{fmtVnd(totals.quyGiuVnd)}</td>
              <td className="tfv2-num tfv2-fg-neg">{fmtVnd(totals.withdrawnVnd)}</td>
              <td className="tfv2-num tfv2-hl">{fmtVnd(totals.contribInPeriodVnd)}</td>
              <td className="tfv2-num tfv2-fg-pos">{fmtSigned(totals.conGiuVnd)}</td>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="th-ledger-empty">
                  Chưa có FOUNDER nào trong workspace này.
                </td>
              </tr>
            ) : rows.map((r) => {
              const hue = HUE_STYLES[avatarHue(r.name)];
              return (
                <tr key={String(r.userId)}>
                  <td>
                    {r.userId != null ? (
                      <span className="tfv2-person-name">
                        <span className="tfv2-avatar-bubble" style={{ background: hue.bg, color: hue.fg }}>{r.name.charAt(0).toUpperCase()}</span>
                        {r.name}
                      </span>
                    ) : r.name}
                  </td>
                  <td className="tfv2-num" title="D69 · Đã góp tiền mặt vào quỹ (luỹ kế)">{fmtVnd(r.contribVnd)}</td>
                  <td className="tfv2-num" title="D72 · Lãi tick vào vốn góp">{fmtVnd(r.profitVnd)}</td>
                  <td className="tfv2-num" title="D117 · Chi cá nhân tick Ứng cá nhân — suy vào Quỹ Giữ">{fmtVnd(r.advanceVnd)}</td>
                  <td className="tfv2-num" style={{ fontWeight: 600 }}>{fmtVnd(r.quyGiuVnd)}</td>
                  <td className="tfv2-num tfv2-fg-neg">{fmtVnd(r.withdrawnVnd)}</td>
                  <td className="tfv2-num tfv2-hl" style={{ fontWeight: 600 }} title="D126b · Góp trong kỳ đã chọn — chỉ cột này theo kỳ">{fmtVnd(r.contribInPeriodVnd)}</td>
                  <td className="tfv2-num tfv2-fg-pos" style={{ fontWeight: 600 }}>{fmtSigned(r.conGiuVnd)}</td>
                </tr>
              );
            })}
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

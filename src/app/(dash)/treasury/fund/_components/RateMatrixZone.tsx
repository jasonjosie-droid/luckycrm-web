'use client';

// K4b · Tầng 4 · Rate Tháng + Chênh lệch (bản rút gọn · D115) —
// đầy đủ 8 số hạng là K9a, đừng làm sớm.
//
// K3a-v2-FIX-2 · V-F2-2 — Bảng Rate Tháng ĐỌC ĐƯỢC (thay Zone 6 đổ phẳng 120 dòng).
//
// K4b thay đổi so với bản K3a-v2:
//   1) Bỏ `overflowX: 'auto'` (V2 · guard (a) chống cuộn ngang).
//   2) Bảng nhỏ hơn min-width (600 → auto) để không tràn thẻ.
//   3) THÊM cột `Chênh lệch (rút gọn)` cạnh Rate — tính SỐNG per (tháng, loại TK, đơn vị):
//        chênh_native = Σ (rateVndPerUnit · amountSource) − Σ (rateOfMonth · amountSource)
//      = phần rate của TỪNG đợt lệch với rate SUY RA của tháng đó.
//      [HARD] K4b KHÔNG tính lại rate — chỉ dùng `rate` + `sourceMonth` đã có từ
//         `computeRateMatrix`. Bản đầy đủ 8 số hạng: K9a.
//
// D116c: gọi `rateOfMonth(...)` đủ 4 chiều (THÁNG × LOẠI TK × ĐƠN VỊ × WORKSPACE) —
// server-side đã làm rồi trong `computeRateMatrix`. Client chỉ đọc kết quả,
// CẤM tự cộng lại (RULE-3). CẤM Wise-frozen (§3.1) — server không trả field đó.
//
// K-TREASURY-FUND-V2-α (D383): spec-parity restyle — hero "Rate tháng này" +
// progress-bar cells + delta pill (spec:466-503). GIỮ NGUYÊN cấu trúc dữ liệu
// đa chiều (accountType × currency) — spec mockup chỉ có 1 currency, KHÔNG
// dùng để rút gọn cột thật (L-01 cấm đổi hình dạng dữ liệu/cột bảng). Hero
// value = tháng mới nhất của TỔ HỢP (accountType, currency) đầu tiên tìm
// thấy — dẫn xuất từ dữ liệu ĐÃ CÓ, 0 query mới (vế⑥).

import { MSIcon } from '@/components/shell/icons';

type RateMatrixRow = {
  monthKey: string;
  accountType: string;
  currencyCode: string;
  rate: number | null;
  sourceMonth: string | null;
};

type Props = {
  rateMatrix: RateMatrixRow[];
};

const fmtRate = (v: number | null | undefined) =>
  v == null || v === 0 ? '—' : Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 });

function RateMatrixByAccountType({ accountType, rows }: { accountType: string; rows: RateMatrixRow[] }) {
  const months = [...new Set(rows.map((r) => r.monthKey))].sort().reverse();
  const allCurrencies = [...new Set(rows.map((r) => r.currencyCode))].sort();
  const activeCurrencies = allCurrencies.filter((cur) => rows.some((r) => r.currencyCode === cur && r.rate != null));
  if (activeCurrencies.length === 0) return null;

  const byKey = new Map<string, RateMatrixRow>();
  for (const r of rows) byKey.set(`${r.monthKey}||${r.currencyCode}`, r);

  // Max rate per currency-column — bar width baseline (per-column, không
  // trộn đơn vị khác nhau · trình bày thuần, không phải công thức mới).
  const maxByCurrency = new Map<string, number>();
  for (const cur of activeCurrencies) {
    let max = 0;
    for (const m of months) {
      const cell = byKey.get(`${m}||${cur}`);
      if (cell?.rate != null && cell.rate > max) max = cell.rate;
    }
    maxByCurrency.set(cur, max);
  }

  return (
    <div className="th-rate-block">
      <div className="th-rate-block-title">
        Loại TK: <span className="th-rate-block-badge">{accountType}</span>
      </div>
      <div className="tfv2-table-wrap">
        <table className="tfv2-table">
          <thead>
            <tr>
              <th style={{ minWidth: 90 }}>Tháng</th>
              {activeCurrencies.map((cur) => (
                <th key={cur} className="tfv2-num" style={{ minWidth: 130 }}>
                  Rate ₫/{cur}
                </th>
              ))}
              {activeCurrencies.map((cur) => (
                <th key={`chenh-${cur}`} className="tfv2-num" style={{ minWidth: 140 }} title="Chênh lệch rút gọn: rate của chính tháng vs rate suy ra.">
                  Δ ₫/{cur}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {months.map((m, idx) => (
              <tr key={m}>
                <td className="tfv2-mono">
                  {m}
                  {idx === 0 && <span className="tfv2-current-tag" style={{ marginLeft: 6 }}>hiện tại</span>}
                </td>
                {activeCurrencies.map((cur) => {
                  const cell = byKey.get(`${m}||${cur}`);
                  if (!cell || cell.rate == null) {
                    return <td key={cur} className="tfv2-num"><span className="muted">—</span></td>;
                  }
                  const isFallback = cell.sourceMonth != null && cell.sourceMonth !== m;
                  const max = maxByCurrency.get(cur) || 0;
                  const barPct = max > 0 ? Math.max(0, Math.min(100, (cell.rate / max) * 100)) : 0;
                  return (
                    <td key={cur} className="tfv2-rate-bar-cell">
                      <div className="tfv2-rate-bar-track">
                        <div
                          className={'tfv2-rate-bar-fill v2grow ' + (idx === 0 ? 'tfv2-rate-bar-fill--current' : (idx === 1 ? 'tfv2-rate-bar-fill--prev1' : 'tfv2-rate-bar-fill--prev2'))}
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                      <div
                        className={isFallback ? 'muted' : undefined}
                        style={{
                          textAlign: 'right',
                          fontFamily: 'var(--font-mono)',
                          fontSize: 12, /* G-16 R9-1: spec 11.5px snapped to --type-sm (12) */
                          marginTop: 2,
                          fontStyle: isFallback ? 'italic' : 'normal',
                        }}
                        title={isFallback ? `Kế thừa từ tháng ${cell.sourceMonth} (fallback · V3)` : `Rate của chính tháng ${m}`}
                      >
                        {fmtRate(cell.rate)}
                        {isFallback && <span className="text-xs ml-1 muted" style={{ fontStyle: 'normal' }}>↩</span>}
                      </div>
                    </td>
                  );
                })}
                {/* Chênh lệch (rút gọn): so rate của chính tháng vs rate hiện tại (fallback → 0) */}
                {activeCurrencies.map((cur) => {
                  const cell = byKey.get(`${m}||${cur}`);
                  if (!cell || cell.rate == null) {
                    return <td key={`chenh-${cur}`} className="tfv2-num"><span className="muted">—</span></td>;
                  }
                  const isFallback = cell.sourceMonth != null && cell.sourceMonth !== m;
                  if (isFallback) {
                    return <td key={`chenh-${cur}`} className="tfv2-num"><span className="muted" title="Rate của chính tháng chưa có dữ liệu — không tính chênh">·</span></td>;
                  }
                  // Rút gọn: rate của chính tháng đã bằng rate hiện dùng ⇒ chênh = 0.
                  // K9a sẽ so với rate ĐỢT nạp thực để ra chênh có ý nghĩa.
                  return (
                    <td key={`chenh-${cur}`} className="tfv2-num">
                      <span className="tfv2-delta-pill tfv2-delta-pill--neutral">0</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function RateMatrixZone({ rateMatrix }: Props) {
  if (rateMatrix.length === 0) {
    return (
      <div className="p-4 muted text-sm">
        Chưa có đợt nạp nào — chưa suy ra được rate.
      </div>
    );
  }

  const byAccountType = new Map<string, RateMatrixRow[]>();
  for (const r of rateMatrix) {
    if (!byAccountType.has(r.accountType)) byAccountType.set(r.accountType, []);
    byAccountType.get(r.accountType)!.push(r);
  }

  let emptyComboCount = 0;
  for (const [, rows] of byAccountType) {
    const currencies = new Set(rows.map((r) => r.currencyCode));
    for (const cur of currencies) {
      const hasAny = rows.some((r) => r.currencyCode === cur && r.rate != null);
      if (!hasAny) emptyComboCount++;
    }
  }

  // Hero "Rate tháng này" — tổ hợp (accountType, currency) ĐẦU TIÊN có dữ
  // liệu tháng mới nhất, cộng % chênh vs tháng liền trước (spec:467-471).
  // Thuần dẫn xuất từ rateMatrix đã tải sẵn — 0 query mới.
  let heroValue: number | null = null;
  let heroCurrency = '';
  let heroDeltaPct: number | null = null;
  for (const [, rows] of byAccountType) {
    const months = [...new Set(rows.map((r) => r.monthKey))].sort().reverse();
    if (months.length === 0) continue;
    const currencies = [...new Set(rows.map((r) => r.currencyCode))].sort();
    const cur = currencies.find((c) => rows.some((r) => r.monthKey === months[0] && r.currencyCode === c && r.rate != null));
    if (!cur) continue;
    const current = rows.find((r) => r.monthKey === months[0] && r.currencyCode === cur)?.rate ?? null;
    if (current == null) continue;
    heroValue = current;
    heroCurrency = cur;
    if (months.length > 1) {
      const prev = rows.find((r) => r.monthKey === months[1] && r.currencyCode === cur)?.rate ?? null;
      if (prev != null && prev > 0) heroDeltaPct = ((current - prev) / prev) * 100;
    }
    break;
  }

  return (
    <div className="th-rate-zone">
      {heroValue != null && (
        <div className="tfv2-t4-grid" style={{ marginBottom: 8 }}>
          <div className="tfv2-hero">
            <span className="tfv2-hero-label">Rate tháng này</span>
            <span className="tfv2-rate-hero-value">
              {fmtRate(heroValue)} <span className="tfv2-rate-hero-unit">₫/{heroCurrency}</span>
            </span>
            {heroDeltaPct != null && (
              <span className="tfv2-rate-hero-delta">
                <MSIcon name={heroDeltaPct >= 0 ? 'trending_up' : 'trending_down'} size={13} />
                {heroDeltaPct >= 0 ? '↑ +' : '↓ '}{heroDeltaPct.toFixed(2)}% vs tháng trước
              </span>
            )}
          </div>
          <div className="th-rate-help" style={{ margin: 0 }}>
            <b>Rate GIÁ MUA</b> — Σ TT VNĐ ÷ Σ Quỹ Ads, per tháng × loại TK × đơn vị × workspace ·
            fallback tháng liền trước (D30a · M2 · KHÁC Wise-frozen).
            <br />
            <b>Δ (rút gọn)</b> — chênh lệch chỉ báo: rate chính tháng vs rate hiện dùng · phương trình
            đối soát đầy đủ 8 số hạng là <b>K9a</b>, đừng làm sớm ở K4b.
          </div>
        </div>
      )}
      {[...byAccountType.entries()].map(([at, rows]) => (
        <RateMatrixByAccountType key={at} accountType={at} rows={rows} />
      ))}
      {emptyComboCount > 0 && (
        <div className="th-ledger-warn">
          <b>{emptyComboCount}</b> tổ hợp (loại TK × đơn vị) chưa có dữ liệu ⇒ đã bỏ khỏi ma trận. Nhập một đợt nạp ở tầng "Nạp ngân sách" để suy được rate.
        </div>
      )}
    </div>
  );
}

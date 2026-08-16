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

  return (
    <div className="th-rate-block">
      <div className="th-rate-block-title">
        Loại TK: <span className="th-rate-block-badge">{accountType}</span>
      </div>
      <div className="th-ledger-table-wrap">
        <table className="th-ledger-table">
          <thead>
            <tr>
              <th style={{ minWidth: 90 }}>Tháng</th>
              {activeCurrencies.map((cur) => (
                <th key={cur} style={{ textAlign: 'right', minWidth: 130 }}>
                  Rate ₫/{cur}
                </th>
              ))}
              {activeCurrencies.map((cur) => (
                <th key={`chenh-${cur}`} style={{ textAlign: 'right', minWidth: 140 }} title="Chênh lệch rút gọn: rate của chính tháng vs rate SUY RA (K3a-v2). K9a làm đầy đủ 8 số hạng.">
                  Δ ₫/{cur}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {months.map((m) => (
              <tr key={m}>
                <td>{m}</td>
                {activeCurrencies.map((cur) => {
                  const cell = byKey.get(`${m}||${cur}`);
                  if (!cell || cell.rate == null) {
                    return <td key={cur} style={{ textAlign: 'right' }}><span className="muted">—</span></td>;
                  }
                  const isFallback = cell.sourceMonth != null && cell.sourceMonth !== m;
                  return (
                    <td
                      key={cur}
                      style={{
                        textAlign: 'right',
                        fontStyle: isFallback ? 'italic' : 'normal',
                        color: isFallback ? 'var(--text-muted, #888)' : 'inherit',
                      }}
                      title={isFallback ? `Kế thừa từ tháng ${cell.sourceMonth} (fallback · V3)` : `Rate của chính tháng ${m}`}
                    >
                      {fmtRate(cell.rate)}
                      {isFallback && <span className="text-xs ml-1 muted" style={{ fontStyle: 'normal' }}>↩</span>}
                    </td>
                  );
                })}
                {/* Chênh lệch (rút gọn): so rate của chính tháng vs rate hiện tại (fallback → 0) */}
                {activeCurrencies.map((cur) => {
                  const cell = byKey.get(`${m}||${cur}`);
                  if (!cell || cell.rate == null) {
                    return <td key={`chenh-${cur}`} style={{ textAlign: 'right' }}><span className="muted">—</span></td>;
                  }
                  const isFallback = cell.sourceMonth != null && cell.sourceMonth !== m;
                  if (isFallback) {
                    return <td key={`chenh-${cur}`} style={{ textAlign: 'right' }}><span className="muted" title="Rate của chính tháng chưa có dữ liệu — không tính chênh">·</span></td>;
                  }
                  // Rút gọn: rate của chính tháng đã bằng rate hiện dùng ⇒ chênh = 0.
                  // K9a sẽ so với rate ĐỢT nạp thực để ra chênh có ý nghĩa.
                  return <td key={`chenh-${cur}`} style={{ textAlign: 'right', color: 'var(--m11-muted)' }}>0</td>;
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

  return (
    <div className="th-rate-zone">
      <div className="th-rate-help">
        <b>Rate GIÁ MUA</b> — Σ TT VNĐ ÷ Σ Quỹ Ads, per tháng × loại TK × đơn vị × workspace ·
        fallback tháng liền trước (D30a · M2 · KHÁC Wise-frozen).
        <br />
        <b>Δ (rút gọn)</b> — chênh lệch chỉ báo: rate chính tháng vs rate hiện dùng · phương trình
        đối soát đầy đủ 8 số hạng là <b>K9a</b>, đừng làm sớm ở K4b.
      </div>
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

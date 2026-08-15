'use client';

// K3a-v2-FIX-2 · V-F2-2 — Bảng Rate Tháng ĐỌC ĐƯỢC (thay Zone 6 đổ phẳng 120 dòng).
//
// Lý do chọn kiểu MA TRẬN (hàng = tháng · cột = đơn vị · tách khung theo loại TK):
//   - `computeRateMatrix` sinh 6 × N-loại-TK × M-đơn-vị dòng. Đổ phẳng: 120 dòng khi 4 loại × 5 đơn vị,
//     cột Rate bị cắt khỏi khung, khó đọc. Ma trận: 6 hàng × M cột / mỗi loại — mắt quét được.
//   - Tách khung theo loại TK giữ tinh thần "cấm trung bình chéo đơn vị" (V3): mỗi loại TK có scope riêng.
//   - Lọc tổ hợp CÓ dữ liệu: mỗi khung chỉ hiện đơn vị NÀO có ít nhất 1 tháng đã suy được rate; dòng
//     tóm tắt "N tổ hợp chưa có dữ liệu" bên dưới để KHÔNG im lặng (feedback_data_gate_needs_a_writer).
//   - Rate fallback (kế thừa từ tháng trước, `sourceMonth !== monthKey`) hiện italic + tag "kế thừa" +
//     title chỉ tháng gốc — người đọc phân biệt được số THẬT vs số KÉO LẠI (V-F2-2 ngữ nghĩa).
//   - Nhãn hệ "giá mua" ở header khung (D30a).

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

export default function RateMatrixZone({ rateMatrix }: Props) {
  if (rateMatrix.length === 0) {
    return (
      <section className="th-zone">
        <div className="th-panel">
          <div className="th-panel-title">
            <span>Rate Tháng · <span className="th-panel-subtitle">GIÁ MUA (D30a · khác Wise-frozen)</span></span>
          </div>
          <div className="p-4 muted text-sm">Chưa có đợt nạp nào — chưa suy ra được rate.</div>
        </div>
      </section>
    );
  }

  // Group by accountType — mỗi loại TK 1 khung ma trận.
  const byAccountType = new Map<string, RateMatrixRow[]>();
  for (const r of rateMatrix) {
    if (!byAccountType.has(r.accountType)) byAccountType.set(r.accountType, []);
    byAccountType.get(r.accountType)!.push(r);
  }

  // Đếm tổ hợp (accountType, currency) chưa có dữ liệu — dòng tóm tắt "N tổ hợp trống" (data_gate).
  let emptyComboCount = 0;
  for (const [, rows] of byAccountType) {
    const currencies = new Set(rows.map((r) => r.currencyCode));
    for (const cur of currencies) {
      const hasAny = rows.some((r) => r.currencyCode === cur && r.rate != null);
      if (!hasAny) emptyComboCount++;
    }
  }

  return (
    <section className="th-zone">
      <div className="th-panel">
        <div className="th-panel-title">
          <span>Rate Tháng · <span className="th-panel-subtitle">GIÁ MUA (₫/1 đơn vị · Σ TT VNĐ ÷ Σ Quỹ Ads · hồi tố · fallback tháng liền trước) — khác Wise-frozen</span></span>
        </div>
        <div style={{ padding: '0.5rem' }}>
          {[...byAccountType.entries()].map(([at, rows]) => (
            <RateMatrixByAccountType key={at} accountType={at} rows={rows} />
          ))}

          {emptyComboCount > 0 && (
            <div className="p-3 mt-2 rounded text-xs muted" style={{ background: 'var(--surface-raised, #f5f5f5)' }}>
              <b>{emptyComboCount}</b> tổ hợp (loại TK × đơn vị) chưa có dữ liệu ⇒ đã bỏ khỏi ma trận. Nhập một đợt nạp ở nút <b>+ Đợt nạp</b> phía trên để suy được rate.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function RateMatrixByAccountType({ accountType, rows }: { accountType: string; rows: RateMatrixRow[] }) {
  const months = [...new Set(rows.map((r) => r.monthKey))].sort().reverse(); // Mới nhất trên
  const allCurrencies = [...new Set(rows.map((r) => r.currencyCode))].sort();
  // Chỉ giữ đơn vị có ≥1 tháng có rate (lọc tổ hợp rỗng).
  const activeCurrencies = allCurrencies.filter((cur) => rows.some((r) => r.currencyCode === cur && r.rate != null));

  if (activeCurrencies.length === 0) return null; // toàn bộ trống → không dựng khung

  // Build map (monthKey, currencyCode) → row
  const byKey = new Map<string, RateMatrixRow>();
  for (const r of rows) byKey.set(`${r.monthKey}||${r.currencyCode}`, r);

  return (
    <div className="mb-4">
      <div className="text-sm font-semibold mb-1" style={{ color: 'var(--text, #333)' }}>
        Loại TK: <span className="font-mono">{accountType}</span>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table className="th-plain" style={{ minWidth: 400 }}>
          <thead>
            <tr>
              <th style={{ textAlign: 'left', padding: '0.35rem 0.6rem' }}>Tháng</th>
              {activeCurrencies.map((cur) => (
                <th key={cur} style={{ textAlign: 'right', padding: '0.35rem 0.6rem' }}>
                  Rate ₫/{cur}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {months.map((m) => (
              <tr key={m}>
                <td style={{ padding: '0.35rem 0.6rem' }}>{m}</td>
                {activeCurrencies.map((cur) => {
                  const cell = byKey.get(`${m}||${cur}`);
                  if (!cell || cell.rate == null) {
                    return <td key={cur} style={{ padding: '0.35rem 0.6rem', textAlign: 'right' }}><span className="muted">—</span></td>;
                  }
                  const isFallback = cell.sourceMonth != null && cell.sourceMonth !== m;
                  return (
                    <td
                      key={cur}
                      style={{
                        padding: '0.35rem 0.6rem',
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
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

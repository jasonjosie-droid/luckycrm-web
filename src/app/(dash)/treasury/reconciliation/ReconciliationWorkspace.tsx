'use client';

// K9a · client workspace cho `/treasury/reconciliation` (D32 · §K.2 · D125c · D126)
//
// Layout:
//   · Header + DateRangePicker (dùng lại /expenses · RULE-3)
//   · Thác nước 8 vế (WaterfallBlock tái dùng từ Net Profit · RULE-3)
//   · Bảng 8 vế + cảnh báo mặt DƯƠNG (E17) — thiếu vế nào nói TÊN vế thiếu
//   · Nhóm ③ D125c: đợt nạp trong kỳ + custody tồn đọng (một nguồn, hai bề mặt)
//   · Custody ledger (FOUNDER+ · sổ nhập tại chỗ · CẤM prompt/confirm · D92b)
//
// Nhãn hệ VNĐ ở NHÓM (D30a · D126c) — không tag từng số.
// Cảnh báo `(h)` theo ngưỡng project_lkcrm_money_principles_v1 (lệch >3% VÀ
// >200$) — CẤM dựng ngưỡng thứ hai (RULE-3).

import { useMemo, useState } from 'react';
import DateRangePicker from '@/components/timeframe/DateRangePicker';
// K9a · V3-FIX-1 (§0.1e vế 3): WaterfallBlock đã dời sang shared components,
// CẤM import chéo private `_components/` của route khác — hiện tại `treasury/
// reconciliation` KHÔNG còn phụ thuộc `analytics-hub/net-profit/_components/`.
import { WaterfallBlock, type Step } from '@/components/charts/WaterfallBlock';
import CustodyLedger, { type CustodyRow } from './_client/CustodyLedger';
import TreasuryAccountLedger, { type TreasuryAccountRow } from './_client/TreasuryAccountLedger';
import TreasuryTransferLedger, { type TreasuryTransferRow } from './_client/TreasuryTransferLedger';
import { MONEY_LABELS } from '@/lib/field-registry';

type Reconciliation = {
  outflowVnd: number | null;
  a: number | null;
  b: number | null;
  c: number | null;
  d: number | null;
  e: number | null;
  f: number | null;
  g: number | null;
  h: number | null;
  hSwallowsG: boolean;
  missing: string[];
};

type Warnings = {
  outflowSkippedCount: number;
  feeSkippedCount: number;
  adsUnclassifiedCidCount: number;
  adsMissingRateRowCount: number;
  gadsBalanceMissingRateCount: number;
  gadsBalanceUnclassifiedCount: number;
  custodyMissingByKind: Record<string, number>;
  currencyRatesMissing: string[];
};

type Topup = {
  id: number;
  date: string;
  accountType: string;
  amount: string;
  amountSource: string | null;
  currency: string;
  rateVndPerUnit: string | null;
  status: string;
  note: string | null;
};

type CurrencyOpt = { id: number; code: string; name: string; decimals: number };

type Props = {
  period: { from: string; to: string };
  toMonth: string;
  canWriteCustody: boolean;
  currencies: CurrencyOpt[];
  reconciliation: Reconciliation;
  // FIX-1 · rate giá vốn USD/VND workspace-wide tại toMonth (D30a — server-side
  // rateOfMonth) · null ⇒ workspace skip so ngưỡng (h) + nhãn "chưa đủ dữ liệu".
  // CẤM rơi về hằng số (bài học FIX-1: hằng 25.000 lệch giá vốn thật 12%).
  usdVndRateAtEnd: number | null;
  warnings: Warnings;
  topupsInPeriod: Topup[];
  custodySnapshots: CustodyRow[];
  writeWorkspaceId: number | null;
  // K9b · V6 · 2 tab mới — TreasuryAccount + TreasuryTransfer.
  treasuryAccounts: TreasuryAccountRow[];
  treasuryTransfers: TreasuryTransferRow[];
  gFxDiffPerHop?: Array<{ fromCurrency: string; toCurrency: string; contribVnd: number | null; reason: string }>;
};

const fmtVndCompact = (v: number): string => {
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(2)}B₫`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(2)}M₫`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(1)}K₫`;
  return `${sign}${abs.toFixed(0)}₫`;
};
const fmtVndFull = (v: number | null): string =>
  v == null ? '—' : '₫' + Math.round(v).toLocaleString('en-US');

// Ngưỡng cảnh báo (h): lệch >3% VÀ >200$ · project_lkcrm_money_principles_v1.
// K9a hệ VNĐ ⇒ 200$ dịch sang VNĐ bằng CHÍNH rate giá vốn của workspace tại
// toMonth (D30a — `rateOfMonth('USD') server-side · CẤM Wise-frozen · CẤM hằng`).
// FIX-1 (MASTER 18/08): bỏ hằng 25.000 — giá vốn thật tháng 8 là 28.254/28.350,
// lệch 12% ⇒ (h) kêu SỚM 12%. Không có rate ⇒ 'insufficient-rate' + nhãn
// "chưa đủ dữ liệu để so ngưỡng" (D127b · CẤM rơi về hằng).
const H_THRESHOLD_PCT = 0.03;
const H_THRESHOLD_USD = 200;

type HAlertState = 'ok' | 'warn' | 'skip' | 'insufficient-rate';

function computeHAlert(outflow: number | null, h: number | null, usdVndRate: number | null): HAlertState {
  if (outflow == null || h == null || outflow === 0) return 'skip';
  if (usdVndRate == null || !Number.isFinite(usdVndRate) || usdVndRate === 0) return 'insufficient-rate';
  const pct = Math.abs(h) / Math.abs(outflow);
  const hUsdReal = Math.abs(h) / usdVndRate;
  return pct > H_THRESHOLD_PCT && hUsdReal > H_THRESHOLD_USD ? 'warn' : 'ok';
}

export default function ReconciliationWorkspace({
  period,
  toMonth,
  canWriteCustody,
  currencies,
  reconciliation,
  usdVndRateAtEnd,
  warnings,
  topupsInPeriod,
  custodySnapshots,
  writeWorkspaceId,
  treasuryAccounts,
  treasuryTransfers,
  gFxDiffPerHop,
}: Props) {
  const [snapshots, setSnapshots] = useState<CustodyRow[]>(custodySnapshots);
  const [accounts, setAccounts] = useState<TreasuryAccountRow[]>(treasuryAccounts);
  const [transfers, setTransfers] = useState<TreasuryTransferRow[]>(treasuryTransfers);
  const [k9bTab, setK9bTab] = useState<'accounts' | 'transfers'>('accounts');
  const rec = reconciliation;

  // Steps cho WaterfallBlock — 8 vế + outflow (start bar) + h (end bar). Nhãn
  // ngắn để vừa SVG 480px (khuôn Net Profit đã kiểm được).
  const steps: Step[] = useMemo(() => {
    const s: Step[] = [{ label: 'Quỹ ra', delta: rec.outflowVnd ?? 0, kind: 'start' }];
    // FLOAT (a)-(d) — trừ khỏi outflow vì đây là tiền CÒN ĐÓ.
    s.push({ label: '− (a) USDT', delta: -(rec.a ?? 0), kind: 'sub' });
    s.push({ label: '− (b) Agency', delta: -(rec.b ?? 0), kind: 'sub' });
    s.push({ label: '− (c) VCC', delta: -(rec.c ?? 0), kind: 'sub' });
    s.push({ label: '− (d) GAds', delta: -(rec.d ?? 0), kind: 'sub' });
    s.push({ label: `− (e) ${MONEY_LABELS.totalPay.label}`, delta: -(rec.e ?? 0), kind: 'sub' });
    s.push({ label: '− (f) Phí', delta: -(rec.f ?? 0), kind: 'sub' });
    if (rec.g != null) s.push({ label: '− (g) Lệch tỷ giá', delta: -rec.g, kind: 'sub' });
    s.push({ label: '(h) Thất thoát', delta: rec.h ?? 0, kind: 'end' });
    return s;
  }, [rec]);

  const stepsInvoice: Step[] = useMemo(() => {
    // Invoice → Agency (b) + GAds balance (d). Ngưỡng → VCC (c) + GAds (d, thường 0).
    // Tách hai đường theo `Loại TK` (prompt V3 · findings §K.2 bảng dưới).
    const s: Step[] = [{ label: 'Quỹ (Invoice)', delta: 0, kind: 'start' }];
    s.push({ label: '(b) Agency', delta: rec.b ?? 0, kind: 'sub' });
    s.push({ label: '(d) GAds bal', delta: rec.d ?? 0, kind: 'sub' });
    return s;
  }, [rec]);
  const stepsThreshold: Step[] = useMemo(() => {
    const s: Step[] = [{ label: 'Quỹ (Ngưỡng)', delta: 0, kind: 'start' }];
    s.push({ label: '(c) VCC', delta: rec.c ?? 0, kind: 'sub' });
    return s;
  }, [rec]);

  const hAlert = computeHAlert(rec.outflowVnd, rec.h, usdVndRateAtEnd);

  const hasCustodyWarnings = Object.values(warnings.custodyMissingByKind).some((n) => n > 0)
    || warnings.currencyRatesMissing.length > 0;

  return (
    <div className="th-workspace">
      <div className="th-header">
        <div>
          <h1 className="th-title">Đối soát <span className="th-title-accent">ký quỹ</span></h1>
          <div className="th-breadcrumb">
            Dashboard › Treasury › Reconciliation · Phương trình đóng 8 số hạng (D32 · §K.2)
          </div>
        </div>
      </div>

      {/* Nhãn dải hệ + kỳ (D126c · nhãn đặt ở NHÓM, không rải từng số) */}
      <section className="rounded-xl border border-decorative bg-surface-panel p-3">
        <div className="text-xs text-secondary mb-2" style={{ fontStyle: 'italic' }}>
          <b>Hệ VNĐ</b> (D30a · giá vốn · KHÔNG Wise-frozen). Kỳ đang xem: <b>{period.from} → {period.to}</b>.
          Số dư cuối kỳ tại các nơi giữ = FLOAT — <b>tiền còn đó, chưa tiêu</b> (§K.2 luật đọc).
        </div>
        <DateRangePicker initialFrom={period.from} initialTo={period.to} />
      </section>

      {/* Bảng 8 vế + waterfall */}
      <section className="rounded-xl border border-decorative bg-surface-panel p-4">
        <div className="text-sm font-semibold text-primary mb-3">
          8 số hạng · phương trình đóng
        </div>

        {rec.missing.length > 0 && (
          <div className="rounded-md border border-status-bad-line bg-status-bad-bg p-3 mb-3 text-sm">
            <b className="text-data-neg">Chưa đủ dữ liệu · thiếu vế:</b>{' '}
            <span className="text-data-neg">{rec.missing.join(' · ')}</span>
            <div className="text-xs text-secondary mt-1">
              (h) chưa tính được cho tới khi các vế trên có dữ liệu (D127b · CẤM bịa 0 · CẤM `?? 0`).
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-3">
          <WaterfallBlock title="Tổng thác nước (8 vế)" steps={steps} fmtValue={fmtVndCompact} />
          <div className="grid grid-cols-1 gap-3">
            <WaterfallBlock title="Đường Invoice · float (b)+(d)" steps={stepsInvoice} fmtValue={fmtVndCompact} />
            <WaterfallBlock title="Đường Ngưỡng · float (c)" steps={stepsThreshold} fmtValue={fmtVndCompact} />
          </div>
        </div>

        <table className="th-ledger-table">
          <thead>
            <tr>
              <th style={{ width: 80 }}>Vế</th>
              <th>Nghĩa</th>
              <th style={{ textAlign: 'right', width: 180 }}>Giá trị (VNĐ)</th>
              <th style={{ width: 240 }}>Ghi chú</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><b>Quỹ ra</b></td>
              <td>VNĐ đã rời Quỹ trong kỳ = Σ (Tiền Chuyển × Rate ₫/đơn vị) các đợt nạp</td>
              <td style={{ textAlign: 'right' }}><b>{fmtVndFull(rec.outflowVnd)}</b></td>
              <td>
                {warnings.outflowSkippedCount > 0 && (
                  <span className="text-data-neg">{warnings.outflowSkippedCount} đợt thiếu Tiền Chuyển/Rate ⇒ loại</span>
                )}
              </td>
            </tr>
            <tr>
              <td>(a)</td>
              <td>USDT ví — <i>tiền còn đó, chưa tiêu</i></td>
              <td style={{ textAlign: 'right' }}>{fmtVndFull(rec.a)}</td>
              <td>{warnings.custodyMissingByKind['USDT_WALLET'] > 0 && <span className="text-data-neg">{warnings.custodyMissingByKind['USDT_WALLET']} dòng chưa quy được</span>}</td>
            </tr>
            <tr>
              <td>(b)</td>
              <td>Google Agency — <i>float · đường Invoice</i></td>
              <td style={{ textAlign: 'right' }}>{fmtVndFull(rec.b)}</td>
              <td>{warnings.custodyMissingByKind['AGENCY'] > 0 && <span className="text-data-neg">{warnings.custodyMissingByKind['AGENCY']} dòng chưa quy được</span>}</td>
            </tr>
            <tr>
              <td>(c)</td>
              <td>VCC Provider — <i>float · đường Ngưỡng</i></td>
              <td style={{ textAlign: 'right' }}>{fmtVndFull(rec.c)}</td>
              <td>{warnings.custodyMissingByKind['VCC_PROVIDER'] > 0 && <span className="text-data-neg">{warnings.custodyMissingByKind['VCC_PROVIDER']} dòng chưa quy được</span>}</td>
            </tr>
            <tr>
              <td>(d)</td>
              <td>balanceAmount GAds cuối kỳ — <i>float · Google giữ hộ</i></td>
              <td style={{ textAlign: 'right' }}>{fmtVndFull(rec.d)}</td>
              <td>
                {warnings.gadsBalanceUnclassifiedCount > 0 && <span className="text-data-neg">{warnings.gadsBalanceUnclassifiedCount} CID chưa gán Loại TK</span>}
                {warnings.gadsBalanceMissingRateCount > 0 && <span className="text-data-neg"> · {warnings.gadsBalanceMissingRateCount} CID thiếu tỷ giá</span>}
              </td>
            </tr>
            <tr>
              <td>(e)</td>
              <td>{MONEY_LABELS.totalPay.label} LPP theo kỳ — <i>đã tiêu đúng mục đích</i></td>
              <td style={{ textAlign: 'right' }}>{fmtVndFull(rec.e)}</td>
              <td>
                {warnings.adsUnclassifiedCidCount > 0 && <span className="text-data-neg">{warnings.adsUnclassifiedCidCount} CID chưa gán Loại TK</span>}
                {warnings.adsMissingRateRowCount > 0 && <span className="text-data-neg"> · {warnings.adsMissingRateRowCount} tháng thiếu tỷ giá</span>}
              </td>
            </tr>
            <tr>
              <td>(f)</td>
              <td>Σ phí mọi chặng — <i>chi phí thật</i></td>
              <td style={{ textAlign: 'right' }}>{fmtVndFull(rec.f)}</td>
              <td>{warnings.feeSkippedCount > 0 && <span className="text-data-neg">{warnings.feeSkippedCount} đợt thiếu vế</span>}</td>
            </tr>
            <tr>
              <td>(g)</td>
              <td>
                Lệch tỷ giá đã thực hiện — <i>chi phí thật</i>
                {rec.g != null && (
                  <div className="text-xs muted" style={{ fontStyle: 'italic' }}>
                    tính từ TreasuryTransfer chain (rate lịch sử vs giá vốn kỳ cuối)
                  </div>
                )}
              </td>
              <td style={{ textAlign: 'right' }}>
                {rec.g == null ? <span className="muted" style={{ fontStyle: 'italic' }}>chưa đo được</span> : fmtVndFull(rec.g)}
              </td>
              <td>
                {rec.g == null
                  ? 'K9b (TreasuryTransfer) mở được khi lưu rate từng chặng.'
                  : <span className="text-secondary">K9b · nguồn = TreasuryTransfer per hop.</span>}
              </td>
            </tr>
            <tr style={{
              background: hAlert === 'warn' ? 'var(--status-bad-bg)' : undefined,
              borderTop: '2px solid var(--decorative)',
            }}>
              <td><b>(h)</b></td>
              <td>
                <b>Chênh không giải thích được ← THẤT THOÁT</b>
                {rec.hSwallowsG && (
                  <div className="text-xs muted" style={{ fontStyle: 'italic' }}>
                    ! (h) đang chứa (g) chưa tách được — K9b sẽ tách.
                  </div>
                )}
              </td>
              <td style={{ textAlign: 'right' }}>
                <b style={{ color: hAlert === 'warn' ? 'var(--data-neg)' : undefined }}>{fmtVndFull(rec.h)}</b>
              </td>
              <td>
                {hAlert === 'warn' && <span className="text-data-neg"><b>CẢNH BÁO</b> · lệch &gt;3% và &gt;$200 (memory `money_principles_v1` · giá vốn USD/VND tháng: {usdVndRateAtEnd?.toLocaleString('en-US')})</span>}
                {hAlert === 'ok' && <span className="text-secondary">Trong ngưỡng chấp nhận (giá vốn USD/VND tháng: {usdVndRateAtEnd?.toLocaleString('en-US')}).</span>}
                {hAlert === 'skip' && <span className="muted">Chưa đủ dữ liệu để tính.</span>}
                {hAlert === 'insufficient-rate' && (
                  <span className="muted" style={{ fontStyle: 'italic' }} title="D30a · rateOfMonth('USD') tại kỳ cuối chưa có · CẤM rơi về hằng số">
                    chưa đủ dữ liệu để so ngưỡng (thiếu giá vốn USD tháng {toMonth})
                  </span>
                )}
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      {/* V4 · Nhóm ③ D125c — MỘT nguồn hai bề mặt (K5b `/expenses` là nguồn thứ
          nhất; đây là bề mặt thứ hai của cùng dữ liệu). Đợt nạp trong kỳ + custody
          tồn đọng — CẤM tính tồn đọng lần thứ hai (RULE-3 · prompt V4). */}
      <section className="rounded-xl border border-decorative bg-surface-panel p-4">
        <div className="text-sm font-semibold text-primary mb-2">
          Đợt nạp trong kỳ (nhóm ③ · D125c) — kiểm khớp với FLOAT tồn đọng
        </div>
        <div className="text-xs text-secondary mb-2" style={{ fontStyle: 'italic' }}>
          <b>{topupsInPeriod.length}</b> đợt nạp trong <b>{period.from} → {period.to}</b>. Nếu tổng {' '}
          <b>Tiền Chuyển × Rate ₫/đơn vị</b> khớp với vế "Quỹ ra" ở bảng trên thì cửa ghi
          topup không rò dữ liệu. FLOAT (a)(b)(c)(d) hiện <b>ở bảng trên</b> — CẤM tính lần
          hai ở màn này (Jason L60 · <i>"không dùng nữa thì rút về cho khớp"</i>).
        </div>
        <div className="th-ledger-table-wrap">
          <table className="th-ledger-table">
            <thead>
              <tr>
                <th style={{ width: 110 }}>Ngày</th>
                <th style={{ width: 100 }}>Loại TK</th>
                <th style={{ textAlign: 'right', width: 140 }}>Quỹ Ads</th>
                <th style={{ textAlign: 'right', width: 140 }}>Tiền Chuyển</th>
                <th style={{ width: 90 }}>Đơn vị</th>
                <th style={{ textAlign: 'right', width: 130 }}>Rate ₫/đơn vị</th>
                <th style={{ textAlign: 'right', width: 140 }}>TT VNĐ</th>
                <th style={{ textAlign: 'right', width: 130 }}>Phí (suy ra)</th>
              </tr>
            </thead>
            <tbody>
              {topupsInPeriod.length === 0 && (
                <tr><td colSpan={8} className="th-ledger-empty">Không có đợt nạp nào trong kỳ.</td></tr>
              )}
              {topupsInPeriod.map((t) => {
                const src = t.amountSource == null ? null : Number(t.amountSource);
                const dst = Number(t.amount);
                const rate = t.rateVndPerUnit == null ? null : Number(t.rateVndPerUnit);
                const ttVnd = src != null && rate != null ? src * rate : null;
                const fee = src != null ? src - dst : null;
                const feeVnd = fee != null && rate != null ? fee * rate : null;
                return (
                  <tr key={t.id}>
                    <td>{String(t.date).slice(0, 10)}</td>
                    <td>{t.accountType}</td>
                    <td style={{ textAlign: 'right' }}>{dst.toLocaleString('en-US')}</td>
                    <td style={{ textAlign: 'right' }}>{src == null ? '—' : src.toLocaleString('en-US')}</td>
                    <td>{t.currency}</td>
                    <td style={{ textAlign: 'right' }}>{rate == null ? '—' : rate.toLocaleString('en-US')}</td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtVndFull(ttVnd)}</td>
                    <td style={{ textAlign: 'right' }}>{fmtVndFull(feeVnd)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* V1/V3 · Custody ledger — sổ nhập tại chỗ, FOUNDER+ (D40 · D92b) */}
      <section className="rounded-xl border border-decorative bg-surface-panel p-4">
        <div className="text-sm font-semibold text-primary mb-2">
          Sổ nhập số dư nơi giữ (nhịp 1 · D32)
        </div>
        <div className="text-xs text-secondary mb-2" style={{ fontStyle: 'italic' }}>
          Nhập số dư cuối tháng của từng ví/agency/provider (D40 · quyền FOUNDER+ ·
          tần suất linh động). Đổi số dư cùng (kỳ × nơi giữ × đơn vị) ⇒ UPDATE dòng
          cũ, KHÔNG đẻ dòng thứ hai (@@unique). K9b sẽ SUY RA số dư từ TreasuryTransfer.
        </div>
        {hasCustodyWarnings && (
          <div className="rounded-md border border-status-bad-line bg-status-bad-bg p-2 mb-2 text-xs text-data-neg">
            {warnings.currencyRatesMissing.length > 0 && (
              <div>Chưa có rate giá vốn cho: <b>{warnings.currencyRatesMissing.join(', ')}</b> — thêm ít nhất một đợt nạp có Rate ở Fund Tầng 3.</div>
            )}
          </div>
        )}
        <CustodyLedger
          rows={snapshots}
          currencies={currencies}
          canWrite={canWriteCustody}
          defaultPeriodKey={toMonth}
          writeWorkspaceId={writeWorkspaceId}
          onChange={setSnapshots}
        />
      </section>

      {/* K9b · V6 · sổ ký quỹ 2 chân (nhịp 2 · D32) — 2 tab: NƠI GIỮ + CHUYỂN TIỀN */}
      <section className="rounded-xl border border-decorative bg-surface-panel p-4">
        <div className="text-sm font-semibold text-primary mb-2">
          Sổ ký quỹ 2 chân (nhịp 2 · D32 · K9b)
        </div>
        <div className="text-xs text-secondary mb-2" style={{ fontStyle: 'italic' }}>
          Danh mục nơi giữ tiền (D41 · MỞ) + lịch sử chuyển tiền 2-chân (D42 · phí 2 dạng).
          Số dư SUY RA (Σ vào − Σ ra), KHÔNG lưu. Nguồn tính (g) lệch tỷ giá cho phương trình 8 vế trên.
        </div>
        <div className="th-tabs" style={{ display: 'flex', gap: 8, marginBottom: 12, borderBottom: '1px solid var(--decorative)' }}>
          <button
            type="button"
            className={`th-btn-mini ${k9bTab === 'accounts' ? 'th-btn-primary' : ''}`}
            onClick={() => setK9bTab('accounts')}
            style={{ borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }}
          >
            Nơi giữ ({accounts.length})
          </button>
          <button
            type="button"
            className={`th-btn-mini ${k9bTab === 'transfers' ? 'th-btn-primary' : ''}`}
            onClick={() => setK9bTab('transfers')}
            style={{ borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }}
          >
            Chuyển tiền ({transfers.length})
          </button>
        </div>
        {k9bTab === 'accounts' ? (
          <TreasuryAccountLedger rows={accounts} canWrite={canWriteCustody} onChange={setAccounts} />
        ) : (
          <TreasuryTransferLedger rows={transfers} accounts={accounts} canWrite={canWriteCustody} onChange={setTransfers} />
        )}
        {gFxDiffPerHop && gFxDiffPerHop.length > 0 && (
          <details style={{ marginTop: 12 }}>
            <summary className="text-xs muted" style={{ cursor: 'pointer' }}>
              Chi tiết đóng góp (g) per hop trong kỳ ({gFxDiffPerHop.length} hop)
            </summary>
            <table className="th-ledger-table" style={{ marginTop: 8 }}>
              <thead>
                <tr>
                  <th>Hop</th>
                  <th style={{ textAlign: 'right' }}>Đóng góp VNĐ</th>
                  <th>Lý do</th>
                </tr>
              </thead>
              <tbody>
                {gFxDiffPerHop.map((h, i) => (
                  <tr key={i}>
                    <td>{h.fromCurrency} → {h.toCurrency}</td>
                    <td style={{ textAlign: 'right' }}>{h.contribVnd == null ? '—' : fmtVndFull(h.contribVnd)}</td>
                    <td>{h.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        )}
      </section>
    </div>
  );
}

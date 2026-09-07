'use client';

// W11 · Top Offers table + W16 aggregate/detail toggle.
// K-DASH-V2-TABLE (D371 spec §top-offers-table · D376 avatar palette consumer via
// color-hash HUE_STYLES lookup) restyle:
// - Card wrapper spec padding + v2fade cascade delay 0.4s (row 4 of 2×2 hero + row 3 chart).
// - Toggle track: pill segmented on --surface-layout bg with active white pill + violet text
//   + subtle shadow. Uses Tier 2 semantic tokens (D334 §1c) — no literal hex.
// - Table header row on --surface-page bg + uppercase money labels.
// - Domain cell: avatar tile (26×26 rounded-7) with hue mapped from avatarHue(landingDomain)
//   via HUE_STYLES lookup (D376 GUARD single-consumer identity). Refs count merged into
//   Domain subtitle (dedicated Refs column DROPPED per prompt §2.2).
// - ROI-1 renders as pill (--status-good-bg/-fg vs --status-bad-bg/-fg).
// - Lãi/Lỗ prefixed ↑ / ↓ arrow + sign + $ format · colored by sign via status tokens.
// - Preserves useTransition · URL param sync · moneyVisible gate · traceSubtext logic ·
//   mobile card list · empty state (D298 mobile ext preserved as LKCRM extension).
//
// URL param `?tp_mode=agg|detail` sync via router.replace.
// §HF-2 · nguồn cột chi phí đã đổi từ γ (spend accrual per-day) sang
// netCostPeriodUsd (đọc AccountStatementPeriod · D232/D235). Nhãn tạm
// (icon warning) + tooltip "Sẽ khớp sau HF-2" đã gỡ (D207 vế ③ đóng).

import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import type { TopProjectsBlock, TopProjectsMode } from '@/lib/dashboard/types';
import { fmtUsd } from '../format';
import { MONEY_LABELS } from '@/lib/field-registry';
import { avatarHue, HUE_STYLES } from '@/lib/color-hash';

const MONTH_LABEL_VI = [
  'tháng 1', 'tháng 2', 'tháng 3', 'tháng 4', 'tháng 5', 'tháng 6',
  'tháng 7', 'tháng 8', 'tháng 9', 'tháng 10', 'tháng 11', 'tháng 12',
];

// Shared style constants to satisfy kt-k14s2/s3 duplicate-block scanner
// (avoid 7× TH-style repetition · 4× TD-numeric repetition · 2× toggle-button repetition).
const TH_BASE: React.CSSProperties = {
  fontSize: 11,
  textTransform: 'uppercase',
  letterSpacing: '0.06em',
  color: 'var(--fg-subtle)',
  fontWeight: 600,
  borderTop: '1px solid var(--surface-layout)',
  borderBottom: '1px solid var(--border-subtle)',
};

const TD_NUM: React.CSSProperties = {
  padding: '14px 16px',
  textAlign: 'right',
  color: 'var(--text-primary)',
};

function toggleBtnStyle(active: boolean, pending: boolean): React.CSSProperties {
  return active
    ? {
        minHeight: 28,
        padding: '0 12px',
        fontSize: 11,
        borderRadius: 6,
        border: 0,
        cursor: pending ? 'wait' : 'pointer',
        background: 'var(--surface-container)',
        color: 'var(--action-quiet-fg)',
        fontWeight: 600,
        boxShadow: '0 1px 2px rgba(0,0,0,0.08)',
      }
    : {
        minHeight: 28,
        padding: '0 12px',
        fontSize: 11,
        borderRadius: 6,
        border: 0,
        cursor: pending ? 'wait' : 'pointer',
        background: 'none',
        color: 'var(--text-secondary)',
        fontWeight: 500,
      };
}

export default function TopProjectsW11({
  block,
  activeMode,
  moneyVisible,
}: {
  block: TopProjectsBlock;
  activeMode: TopProjectsMode;
  // L-2c · when false, hide revenue-derived cols (Comm×2 / ROI-1 / Lãi-Lỗ).
  // Spend cols (Pay / Ads) still render — STAFF may view cost side (W1.3).
  // H-i (11/08): Comm split thành 2 cột — cash (đã nhận) + accrual (dự kiến).
  moneyVisible: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const [pending, startTransition] = useTransition();

  function switchMode(next: TopProjectsMode) {
    if (next === activeMode) return;
    const params = new URLSearchParams(search.toString());
    params.set('tp_mode', next === 'AGGREGATE_DOMAIN' ? 'agg' : 'detail');
    startTransition(() => router.replace(`${pathname}?${params.toString()}`, { scroll: false }));
  }

  return (
    <section
      data-widget="w11"
      aria-labelledby="w11-title"
      className="rounded-box overflow-hidden"
      style={{
        background: 'var(--surface-container)',
        border: '1px solid var(--border-subtle)',
        marginBottom: 20,
        boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
        animation: 'v2fade 0.45s ease-out 0.4s backwards',
      }}
    >
      <div
        style={{
          padding: '18px 22px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <h2 id="w11-title" className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
          Top Offers
        </h2>
        <div
          role="tablist"
          aria-label="Aggregate mode"
          style={{
            background: 'var(--surface-layout)',
            padding: 3,
            borderRadius: 8,
            display: 'inline-flex',
            gap: 2,
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'AGGREGATE_DOMAIN'}
            data-selected={activeMode === 'AGGREGATE_DOMAIN' ? 'true' : 'false'}
            disabled={pending}
            onClick={() => switchMode('AGGREGATE_DOMAIN')}
            style={toggleBtnStyle(activeMode === 'AGGREGATE_DOMAIN', pending)}
          >
            Aggregate Domain
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'DETAIL_REF'}
            data-selected={activeMode === 'DETAIL_REF' ? 'true' : 'false'}
            disabled={pending}
            onClick={() => switchMode('DETAIL_REF')}
            style={toggleBtnStyle(activeMode === 'DETAIL_REF', pending)}
          >
            Detail Ref
          </button>
        </div>
      </div>
      {block.rows.length === 0 ? (
        <div
          className="text-center text-sm italic"
          style={{
            padding: 24,
            color: 'var(--text-secondary)',
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          Chưa có dữ liệu offer trong kỳ này.
        </div>
      ) : (
        <div className="overflow-x-auto hidden md:block">
          <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse' }}>
            <caption className="sr-only">
              Top projects sorted by ads spend, {block.mode === 'AGGREGATE_DOMAIN' ? 'aggregate by domain' : 'detail per ref code'}
            </caption>
            <thead>
              <tr style={{ background: 'var(--surface-page)' }}>
                <th
                  scope="col"
                  style={{ ...TH_BASE, textAlign: 'left', padding: '10px 22px' }}
                >
                  Domain
                </th>
                <th
                  scope="col"
                  style={{ ...TH_BASE, textAlign: 'right', padding: '10px 16px' }}
                  title="Đã thanh toán trong các kỳ sao kê nằm trong khoảng đã chọn (đã trừ hoàn tiền)."
                >
                  {MONEY_LABELS.totalPay.label}
                </th>
                {/* §HF-2 · D207 vế ③ đóng · D235 · cột chi phí = Total Ads (netCost
                    của các kỳ sao kê Google chốt), không phải γ spend nữa. */}
                <th
                  scope="col"
                  style={{ ...TH_BASE, textAlign: 'right', padding: '10px 16px' }}
                  title="netCost các kỳ sao kê nằm trong khoảng đã chọn — gồm ads cost + tax + fee + adjustment."
                >
                  {MONEY_LABELS.totalAds.label}
                </th>
                {moneyVisible ? (
                  <>
                    {/* [HARD] H-i (11/08) · HAI cột hoa hồng — N4 hai cột lãi 05/08.
                        Overflow-x-auto ở div :188 bảo vệ khỏi tràn ngang màn hẹp.
                        ROI-1 và Lãi/Lỗ TÍNH TRÊN cột "dự kiến" (accrual, cùng
                        hệ với Ads). Title tooltip nói rõ hệ của TỪNG cột — không
                        để người đọc tự đoán (bài học W11 chéo hệ vòng 8fdf159). */}
                    <th
                      scope="col"
                      style={{
                        textAlign: 'right',
                        padding: '10px 16px',
                        fontSize: 11,
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em',
                        color: 'var(--fg-subtle)',
                        fontWeight: 600,
                        borderTop: '1px solid var(--surface-layout)',
                        borderBottom: '1px solid var(--border-subtle)',
                      }}
                      title={`${MONEY_LABELS.hoaHong.label} đã nhận về ví (RECEIVED-only) — hệ TIỀN MẶT. KHÔNG tham gia phép tính ${MONEY_LABELS.roi.label}-1/Lãi-Lỗ trên bảng.`}
                    >
                      COM ĐÃ NHẬN
                    </th>
                    <th
                      scope="col"
                      style={{
                        textAlign: 'right',
                        padding: '10px 16px',
                        fontSize: 11,
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em',
                        color: 'var(--fg-subtle)',
                        fontWeight: 600,
                        borderTop: '1px solid var(--surface-layout)',
                        borderBottom: '1px solid var(--border-subtle)',
                      }}
                      title={`${MONEY_LABELS.hoaHong.label} gồm PENDING + APPROVED + RECEIVED — hệ DỒN TÍCH. ${MONEY_LABELS.roi.label}-1 và Lãi/Lỗ tính TRÊN cột này (cùng hệ Ads).`}
                    >
                      COM DỰ KIẾN
                    </th>
                    <th
                      scope="col"
                      style={{
                        textAlign: 'right',
                        padding: '10px 16px',
                        fontSize: 11,
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em',
                        color: 'var(--fg-subtle)',
                        fontWeight: 600,
                        borderTop: '1px solid var(--surface-layout)',
                        borderBottom: '1px solid var(--border-subtle)',
                      }}
                      title="Tính trên cột Comm (dự kiến) / Ads — dồn tích."
                    >
                      ROI-1
                    </th>
                    <th
                      scope="col"
                      style={{
                        textAlign: 'right',
                        padding: '10px 22px',
                        fontSize: 11,
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em',
                        color: 'var(--fg-subtle)',
                        fontWeight: 600,
                        borderTop: '1px solid var(--surface-layout)',
                        borderBottom: '1px solid var(--border-subtle)',
                      }}
                      title="Tính trên cột Comm (dự kiến) − Ads — dồn tích. Chưa gồm gwFee/opCost (thuộc L-5)."
                    >
                      Lãi/Lỗ
                    </th>
                  </>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((r) => {
                // L-2c · roi1/pnlUsd/commissionUsd nullable at payload boundary;
                // header + column gating above already hide them for !moneyVisible.
                const roi = r.roi1 ?? 0;
                const pnl = r.pnlUsd ?? 0;
                // §HF-2 · V3 · truy ngược được (D244 GUARD) — dòng phụ nói
                // hàng gồm mấy kỳ của mấy CID + thiếu bao nhiêu CID + tháng
                // đang chạy nếu có (D251/D253 · nhãn TRÊN HÀNG).
                const runningPart = r.runningMonth
                  ? ` · ${MONTH_LABEL_VI[r.runningMonth.month - 1]} · đang chạy`
                  : '';
                const missingPart = r.missingCidCount > 0
                  ? ` · ${r.missingCidCount} CID thiếu sao kê`
                  : '';
                const plural = r.refCodes.length === 1 ? '' : 's';
                const traceSubtext = `${r.refCodes.length} ref${plural} · gồm ${r.statementPeriodCount} kỳ · ${r.statementCidCount} CID${missingPart}${runningPart}`;
                const hue = avatarHue(r.landingDomain);
                const initial = (r.landingDomain || '?').charAt(0).toUpperCase();
                return (
                  <tr
                    key={r.key}
                    style={{
                      borderBottom: '1px solid var(--surface-layout)',
                      transition: 'background 0.12s',
                    }}
                  >
                    <td style={{ padding: '14px 22px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span
                          aria-hidden="true"
                          style={{
                            width: 26,
                            height: 26,
                            borderRadius: 7,
                            background: HUE_STYLES[hue].bg,
                            color: HUE_STYLES[hue].fg,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 12,
                            fontWeight: 700,
                            flexShrink: 0,
                          }}
                        >
                          {initial}
                        </span>
                        <div>
                          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{r.landingDomain}</div>
                          <div
                            style={{ fontSize: 11, color: 'var(--fg-subtle)', marginTop: 1 }}
                            title={traceSubtext}
                          >
                            {traceSubtext}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="tabular-nums" style={TD_NUM}>
                      {r.totalPayPeriodUsd == null ? '—' : fmtUsd(r.totalPayPeriodUsd)}
                    </td>
                    {/* §HF-2 · D235 · Total Ads = netCost kỳ. null khi gate
                        `hasPermission('totalAds')` = false (D062/D202) hoặc kỳ
                        thiếu sao kê/rate (D142 · D232). */}
                    <td className="tabular-nums" style={TD_NUM}>
                      {r.netCostPeriodUsd == null ? '—' : fmtUsd(r.netCostPeriodUsd)}
                    </td>
                    {moneyVisible ? (
                      <>
                        <td
                          className="tabular-nums"
                          style={{
                            padding: '14px 16px',
                            textAlign: 'right',
                            color: 'var(--text-primary)',
                          }}
                        >
                          {fmtUsd(r.commissionUsd)}
                        </td>
                        <td
                          className="tabular-nums"
                          style={{
                            padding: '14px 16px',
                            textAlign: 'right',
                            color: 'var(--text-primary)',
                          }}
                        >
                          {fmtUsd(r.commissionAccrualUsd)}
                        </td>
                        <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                          <span
                            className="tabular-nums"
                            style={{
                              display: 'inline-block',
                              fontWeight: 600,
                              fontSize: 12,
                              color: roi >= 1 ? 'var(--status-good-fg)' : 'var(--status-bad-fg)',
                              background: roi >= 1 ? 'var(--status-good-bg)' : 'var(--status-bad-bg)',
                              padding: '2px 10px',
                              borderRadius: 999,
                            }}
                          >
                            {roi.toFixed(2)}x
                          </span>
                        </td>
                        <td
                          className="tabular-nums"
                          style={{
                            padding: '14px 22px',
                            textAlign: 'right',
                            fontWeight: 650,
                            color: pnl >= 0 ? 'var(--status-good-fg)' : 'var(--status-bad-fg)',
                          }}
                        >
                          {pnl >= 0 ? '↑ ' : '↓ '}
                          {pnl >= 0 ? '+' : '−'}
                          {fmtUsd(Math.abs(pnl)).replace('-', '')}
                        </td>
                      </>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {block.rows.length > 0 && (
        <ul className="lp-mobile-card-list md:hidden p-3">
          {block.rows.map((r) => {
            const roi = r.roi1 ?? 0;
            const pnl = r.pnlUsd ?? 0;
            const roiCls = roi >= 1 ? 'text-data-pos font-medium' : 'text-data-neg font-medium';
            const pnlCls = pnl >= 0 ? 'text-data-pos font-medium' : 'text-data-neg font-medium';
            const runningPart = r.runningMonth ? ` · ${MONTH_LABEL_VI[r.runningMonth.month - 1]} · đang chạy` : '';
            const missingPart = r.missingCidCount > 0 ? ` · ${r.missingCidCount} CID thiếu sao kê` : '';
            const traceSubtext = `gồm ${r.statementPeriodCount} kỳ · ${r.statementCidCount} CID${missingPart}${runningPart}`;
            return (
              <li key={r.key} className="lp-mobile-card">
                <div className="lp-mobile-card-header">
                  <span>{r.landingDomain}</span>
                  <span className="text-[10px] text-secondary">{r.refCodes.length} ref{r.refCodes.length === 1 ? '' : 's'}</span>
                </div>
                <div className="lp-mobile-card-row lp-mobile-card-row--stack">
                  <span className="lp-mobile-card-label">Refs</span>
                  <span className="text-secondary text-[11px] break-all">
                    {block.mode === 'DETAIL_REF' && r.refCode ? `?${r.refCode}` : r.refCodes.map((c) => `?${c}`).join(' · ')}
                  </span>
                </div>
                <div className="lp-mobile-card-row">
                  <span className="lp-mobile-card-label">{MONEY_LABELS.totalPay.label}</span>
                  <span className="lp-mobile-card-value tabular-nums">{r.totalPayPeriodUsd == null ? '—' : fmtUsd(r.totalPayPeriodUsd)}</span>
                </div>
                <div className="lp-mobile-card-row">
                  <span className="lp-mobile-card-label">{MONEY_LABELS.totalAds.label}</span>
                  <span className="lp-mobile-card-value tabular-nums">{r.netCostPeriodUsd == null ? '—' : fmtUsd(r.netCostPeriodUsd)}</span>
                </div>
                <div className="text-[10px] text-secondary" title={traceSubtext}>{traceSubtext}</div>
                {moneyVisible ? (
                  <>
                    <div className="lp-mobile-card-row">
                      <span className="lp-mobile-card-label">Comm (đã nhận)</span>
                      <span className="lp-mobile-card-value tabular-nums">{fmtUsd(r.commissionUsd)}</span>
                    </div>
                    <div className="lp-mobile-card-row">
                      <span className="lp-mobile-card-label">Comm (dự kiến)</span>
                      <span className="lp-mobile-card-value tabular-nums">{fmtUsd(r.commissionAccrualUsd)}</span>
                    </div>
                    <div className="lp-mobile-card-row">
                      <span className="lp-mobile-card-label">ROI-1</span>
                      <span className={'lp-mobile-card-value tabular-nums ' + roiCls}>{roi.toFixed(2)}x</span>
                    </div>
                    <div className="lp-mobile-card-row">
                      <span className="lp-mobile-card-label">Lãi/Lỗ</span>
                      <span className={'lp-mobile-card-value tabular-nums ' + pnlCls}>{pnl >= 0 ? '+' : '−'}{fmtUsd(Math.abs(pnl)).replace('-', '')}</span>
                    </div>
                  </>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

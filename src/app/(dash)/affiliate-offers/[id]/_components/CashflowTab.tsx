// K-AOD-ε (2026-09-14 · D398 §Cashflow · D407 Total Deposit · D421 via history · D433 kỳ 4 refund debt)
//
// Tab: /affiliate-offers/[id]?tab=cashflow. Two cards per spec:717-822:
//   1. "Chi Phí Khác"  · 4 cols  · Expense scoped to offer   · spec:720-756
//   2. "Thống Kê Nạp Tiền" · 10 cols · CampaignTopup scoped to offer · spec:758-820
//
// Data path (§3-REV-M3.2 · measured at 3fc1b17 · Path C · writer repoint kỳ 4):
//   · Expense    → offer via existing `affiliateOfferId` legacy col (nullable).
//   · Topup      → offer via existing `affiliateOfferId` (nullable). New cols
//                  `refLinkId` / `participationId` are landed but the writer
//                  still fills only the legacy col (K-TOPUP-REFUND · K-MONEY-
//                  GRAIN kỳ 4). When `refLinkId` IS present we render the Link
//                  Ref cell + `?via=<currentViaCode>` per D421; otherwise `—`.
//   · GPM Profile lookup → separate `googleAdsAccount.findMany` on distinct
//                  CIDs, keyed by CID (+1 query · declared in ⑥ vế).
//
// Refund cells (Amount + To) stay `—` until K-TOPUP-REFUND kỳ 4 wires the
// per-topup refund payload writer. Refund Status renders `topup.status` when
// value ∈ {REFUNDED, FAILED} (D407 note); other values collapse to `—`.

import 'server-only';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { fmtDate, fmtMoney, num } from '@/lib/format';
import { MSIcon } from '@/components/shell/icons';
import { formatRefundLabel } from '@/lib/topup/refund.mjs';

// K-MONEY-HF-δ (2026-09-20 · digest 2629681893 hotfix):
// Defensive read for refund columns · prod DB may not have refundAmount/
// refundToAccountId/refundedAt yet (start:prod skipped OR ghcr image invokes
// `next start` directly · not `prisma db push`). Split refund enrichment into
// a separate $queryRaw wrapped in try/catch so the base `findMany` never fails
// even when the columns are missing on prod. Refund cells collapse to `—` in
// that case, matching pre-M5 behavior · full rendering resumes once Jason runs
// `docker exec luckycrm_web npx prisma db push --accept-data-loss` on prod.
type RefundRow = {
  id: number;
  refundAmount: string | null;
  refundToAccountId: string | null;
  refundedAt: Date | null;
};

async function fetchRefundEnrichment(topupIds: number[]): Promise<Map<number, RefundRow>> {
  const map = new Map<number, RefundRow>();
  if (topupIds.length === 0) return map;
  try {
    const rows = await prisma.$queryRaw<RefundRow[]>(
      Prisma.sql`
        SELECT id, "refundAmount"::text AS "refundAmount",
               "refundToAccountId", "refundedAt"
        FROM "CampaignTopup"
        WHERE id IN (${Prisma.join(topupIds)})
      `,
    );
    for (const row of rows) map.set(row.id, row);
  } catch (err) {
    // Column missing on prod DB → swallow · caller renders `—` (safe fallback).
    if (process.env.NODE_ENV !== 'production') {
      // eslint-disable-next-line no-console
      console.warn('[CashflowTab] refund enrichment failed:', err);
    }
  }
  return map;
}

export type CashflowTabProps = {
  offerId: number;
  workspaceIds: number[];
};

const TREASURY_HREF = '/treasury/fund';

function fmtUsdSigned(n: number, sign: '+' | '-'): string {
  const magnitude = Math.abs(n).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${sign}$${magnitude}`;
}

export async function CashflowTab({ offerId, workspaceIds }: CashflowTabProps) {
  const wsFilter = workspaceIds.length ? { workspaceId: { in: workspaceIds } } : {};

  const [expenses, topups] = await Promise.all([
    prisma.expense.findMany({
      where: { affiliateOfferId: offerId, ...wsFilter },
      select: {
        id: true,
        date: true,
        category: true,
        description: true,
        amount: true,
        amountUsd: true,
        currency: true,
      },
      orderBy: { date: 'desc' },
      take: 100,
    }),
    prisma.campaignTopup.findMany({
      where: { affiliateOfferId: offerId, ...wsFilter },
      select: {
        id: true,
        date: true,
        cid: true,
        amount: true,
        currency: true,
        note: true,
        status: true,
        // K-MONEY-HF-δ: refund fields fetched separately via $queryRaw below
        // (defensive · prod DB may not have columns yet · see fetchRefundEnrichment).
        destinationAccount: { select: { id: true, name: true, kind: true } },
        affiliateOffer: { select: { id: true, projectCode: true } },
        refLink: {
          select: {
            id: true,
            code: true,
            currentViaCode: true,
            participation: {
              select: {
                code: true,
                profile: { select: { profileCode: true, fullName: true } },
              },
            },
          },
        },
      },
      orderBy: { date: 'desc' },
      take: 100,
    }),
  ]);

  // K-MONEY-HF-δ: enrich topups with refund fields via defensive $queryRaw.
  const refundByTopupId = await fetchRefundEnrichment(topups.map((t) => t.id));

  // Distinct non-null CIDs → GPM Profile lookup (⑥ vế +1 query declared).
  const cids = Array.from(
    new Set(topups.map((t) => t.cid).filter((c): c is string => c != null && c.length > 0)),
  );
  const cidToProfileName = new Map<string, string>();
  if (cids.length) {
    const accounts = await prisma.googleAdsAccount.findMany({
      where: { cid: { in: cids } },
      select: { cid: true, primaryGpmProfile: { select: { profileName: true } } },
    });
    for (const a of accounts) {
      if (a.cid && a.primaryGpmProfile?.profileName) {
        cidToProfileName.set(a.cid, a.primaryGpmProfile.profileName);
      }
    }
  }

  return (
    <div className="aod-cashflow">
      {/* ─── Card 1 · Chi Phí Khác · spec:720-756 ─────────────────────────── */}
      <section className="aod-card aod-card--cashflow">
        <header className="aod-tab-head">
          <h2 className="aod-tab-head__title">
            Chi Phí Khác<span className="aod-tab-head__count"> · {expenses.length}</span>
          </h2>
          <div className="aod-tab-head__sub">
            Chi phí ghi nhận cho Offer · Nhập liệu ở{' '}
            <a href={TREASURY_HREF} className="aod-tab-head__sub-link">/treasury</a>
          </div>
        </header>
        <div className="aod-card__scroll-x">
          <table className="aod-table aod-table--cashflow-expense">
            <thead>
              <tr>
                <th className="aod-th">Date</th>
                <th className="aod-th">Category</th>
                <th className="aod-th">Description</th>
                <th className="aod-th aod-th--right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {expenses.length === 0 ? (
                <tr>
                  <td colSpan={4} className="aod-td aod-td--empty">
                    Chưa có chi phí ghi nhận cho offer này.
                  </td>
                </tr>
              ) : expenses.map((e) => {
                const amountUsd = num(e.amountUsd);
                const hasUsd = e.amountUsd != null && Number.isFinite(amountUsd);
                return (
                  <tr key={e.id} className="aod-row">
                    <td className="aod-td aod-td--date">{fmtDate(e.date)}</td>
                    <td className="aod-td">
                      {e.category ? (
                        <span className="aod-pill aod-pill--cat">{e.category}</span>
                      ) : (
                        <span className="aod-mute">—</span>
                      )}
                    </td>
                    <td className="aod-td">{e.description ?? '—'}</td>
                    <td className="aod-td aod-td--num aod-td--amount aod-data-neg">
                      {hasUsd ? (
                        <>↑ {fmtUsdSigned(amountUsd, '-')}</>
                      ) : (
                        fmtMoney(e.amount, e.currency)
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* ─── Card 2 · Thống Kê Nạp Tiền · spec:758-820 ────────────────────── */}
      <section className="aod-card aod-card--cashflow">
        <header className="aod-tab-head">
          <h2 className="aod-tab-head__title">
            Thống Kê Nạp Tiền<span className="aod-tab-head__count"> · {topups.length}</span>
          </h2>
          <div className="aod-tab-head__sub">
            Ghi chép nạp tiền CID cho Offer · nhập ở{' '}
            <a href={TREASURY_HREF} className="aod-tab-head__sub-link">/treasury</a>
          </div>
        </header>
        <div className="aod-card__scroll-x">
          <table className="aod-table aod-table--cashflow-topup">
            <thead>
              <tr>
                <th className="aod-th">Date</th>
                <th className="aod-th aod-th--teal">CID</th>
                <th className="aod-th aod-th--teal aod-th--group-end">GPM Profile</th>
                <th className="aod-th aod-th--violet">Profile Code</th>
                <th className="aod-th aod-th--violet aod-th--group-end">Link Ref</th>
                <th className="aod-th aod-th--sky aod-th--right aod-th--group-end">Total Deposit</th>
                <th className="aod-th aod-th--amber aod-th--right">Refund Amount</th>
                <th className="aod-th aod-th--amber">Refund To</th>
                <th className="aod-th aod-th--amber aod-th--group-end">Refund Status</th>
                <th className="aod-th">Notes</th>
              </tr>
            </thead>
            <tbody>
              {topups.length === 0 ? (
                <tr>
                  <td colSpan={10} className="aod-td aod-td--empty">
                    Chưa có topup ghi nhận cho offer này.
                  </td>
                </tr>
              ) : topups.map((t) => {
                  const gpmName = t.cid ? cidToProfileName.get(t.cid) : null;
                  const profileCode = t.refLink?.participation?.profile?.profileCode ?? null;
                  const linkCode = t.refLink?.code ?? null;
                  const viaCode = t.refLink?.currentViaCode ?? null;
                  const amountUsd = num(t.amount);
                  const isRefunded = t.status === 'REFUNDED';
                  const isFailed = t.status === 'FAILED';
                  // K-MONEY-HF-δ: refund payload sourced from defensive $queryRaw
                  // (see fetchRefundEnrichment). Missing prod columns → `—` (safe).
                  const refundRow = refundByTopupId.get(t.id);
                  const refundAmountRaw = refundRow?.refundAmount ?? null;
                  const refundAmountNative =
                    refundAmountRaw != null
                      ? fmtMoney(Number(refundAmountRaw), t.currency)
                      : null;
                  const refundToSlug = refundRow?.refundToAccountId ?? null;
                  const refundToLabel = refundToSlug ? formatRefundLabel(refundToSlug, 'vi') : null;
                  const legacyDest = isRefunded && !refundToSlug ? t.destinationAccount : null;
                  return (
                    <tr key={t.id} className="aod-row aod-row--topup">
                      <td className="aod-td aod-td--date aod-td--mono">{fmtDate(t.date)}</td>
                      <td className="aod-td aod-td--teal-bg aod-td--mono aod-td--cid">
                        {t.cid ?? '—'}
                      </td>
                      <td className="aod-td aod-td--teal-bg aod-td--group-end aod-td--gpm">
                        {gpmName ?? '—'}
                      </td>
                      <td className="aod-td aod-td--violet-tint aod-td--profilecode">
                        {profileCode ? (
                          <span className="aod-pill aod-pill--code">
                            <MSIcon name="fingerprint" size={12} />
                            {profileCode}
                          </span>
                        ) : (
                          <span className="aod-mute">—</span>
                        )}
                      </td>
                      <td className="aod-td aod-td--violet-tint aod-td--group-end aod-td--linkref">
                        {linkCode ? (
                          <span className="aod-linkref">
                            <MSIcon name="link" size={12} />
                            <span className="aod-linkref__code">{linkCode}</span>
                            {viaCode ? (
                              <span className="aod-linkref__via">?via={viaCode}</span>
                            ) : null}
                          </span>
                        ) : (
                          <span className="aod-mute">—</span>
                        )}
                      </td>
                      <td className="aod-td aod-td--sky-bg aod-td--num aod-td--group-end aod-data-pos aod-td--deposit">
                        {Number.isFinite(amountUsd) ? (
                          <>↓ {fmtUsdSigned(amountUsd, '+')}</>
                        ) : (
                          fmtMoney(t.amount, t.currency)
                        )}
                      </td>
                      <td className="aod-td aod-td--amber-bg aod-td--num aod-td--refund-amount">
                        {refundAmountNative ?? <span className="aod-mute">—</span>}
                      </td>
                      <td className="aod-td aod-td--amber-bg aod-td--refund-to">
                        {refundToLabel ? (
                          <span className="aod-pill aod-pill--refund-to" data-slug={refundToSlug}>
                            <MSIcon name="account_balance_wallet" size={13} />
                            {refundToLabel}
                          </span>
                        ) : legacyDest ? (
                          <div className="aod-refund-to">
                            <div className="aod-refund-to__name">
                              <MSIcon name="account_balance_wallet" size={13} />
                              {legacyDest.name}
                            </div>
                            <div className="aod-refund-to__meta">
                              Nơi giữ tiền: {legacyDest.kind}
                            </div>
                          </div>
                        ) : (
                          <span className="aod-mute">—</span>
                        )}
                      </td>
                      <td className="aod-td aod-td--amber-bg aod-td--group-end aod-td--refund-status">
                        {isRefunded ? (
                          <span className="aod-pill aod-pill--refunded">REFUNDED</span>
                        ) : isFailed ? (
                          <span className="aod-pill aod-pill--declined">FAILED</span>
                        ) : (
                          <span className="aod-mute">—</span>
                        )}
                      </td>
                      <td className="aod-td aod-td--notes">{t.note ?? '—'}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

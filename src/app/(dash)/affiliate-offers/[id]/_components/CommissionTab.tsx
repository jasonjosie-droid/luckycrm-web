// IA/N1b-2 (2026-08-12) · Tab 4 · Commission
//
// §4.5g (chốt 12/08 — pre-δ base): Offers rollup 2 cột (đã nhận / gồm dự kiến) +
// CommissionEntryForm. Sau K-AOD-δ (14/09 · Master 3 · D398 · D430) khối này
// mang skin spec-parity của /affiliate-offers/[id]?tab=commission (spec:624-716):
//   · Nhập Liệu Hoa Hồng · 5 field · picker link-grouped-by-participation (hint)
//   · Doanh Thu Hoa Hồng · 10 cột · group (offerId × earnedMonth × currency)
//     (§3-REV-M3.5 · Path C · target grain refLink × month = kỳ 4 K-MONEY-GRAIN)
//
// D317 R+P+A · shared formula site — `sumCommissionAccrual` below returns the
// SAME set used at /commission (loadOfferCommissionSummary.totalPending) so we
// never grow a second formula (feedback_second_copy_always_drifts).

import { prisma } from '@/lib/db';
import CommissionEntryForm from '@/components/commission/CommissionEntryForm';
import type { OfferDetailChoice } from '@/components/commission/CommissionEntryForm';
import type { Session } from '@/lib/auth';

export type CommissionTabProps = {
  offerId: number;
  offerName: string;
  canManualEntry: boolean;
  session: Session;
};

// K-AOD-δ · Doanh Thu row unit at M2 (§3-REV-M3.5). Groups by
// (affiliateOfferId × earnedMonth-key × currency).
type DoanhThuRow = {
  groupKey: string;
  offerRefCode: string | null;
  linkRefCode: string | null;
  linkViaCode: string | null;
  earnedMonthLabel: string;
  currency: string;
  payoutMethod: string | null;
  received: { amount: number; date: Date | null };
  pending: { amount: number; date: Date | null };
  approved: { amount: number; date: Date | null };
  declined: { amount: number; date: Date | null };
  total: number;
};

const STATUS_SET = new Set(['RECEIVED', 'PENDING', 'APPROVED', 'DECLINED']);

/**
 * D317 · Shared formula site — Total Commission = Σ gross where status ∈
 * {RECEIVED, PENDING, APPROVED}. Same set as loadOfferCommissionSummary
 * (CommissionClient.tsx :444-488 · pre-δ CommissionTab :36-58). D380
 * §COMMISSION-ACCRUAL.
 */
function includedInTotal(status: string): boolean {
  return status === 'RECEIVED' || status === 'PENDING' || status === 'APPROVED';
}

// CommissionEntry.earnedMonth = String? ("YYYY-MM"), entryDate = String (schema
// legacy · CommissionEntry model L1431/1460). Prefer earnedMonth; fall back to
// the first 7 chars of entryDate (which is a YYYY-MM-DD import string).
function earnedMonthKey(earnedMonth: string | null, entryDate: string | null): string {
  if (earnedMonth && /^\d{4}-\d{2}/.test(earnedMonth)) return earnedMonth.slice(0, 7);
  if (entryDate && /^\d{4}-\d{2}/.test(entryDate)) return entryDate.slice(0, 7);
  return '—';
}

function fmtMoneyForCurrency(n: number, ccy: string): string {
  const symbol = ccy === 'USD' ? '$' : '';
  const abs = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${symbol}${abs}`;
}

function fmtDate(d: Date | null): string {
  if (!d) return '';
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${day}/${m}/${y}`;
}

export async function CommissionTab({ offerId, offerName: _offerName, canManualEntry, session }: CommissionTabProps) {
  void _offerName;

  // Offer + child offer ids (Path C · legacy parentOfferId still in use at M2).
  const [thisOffer, childOffers] = await Promise.all([
    prisma.affiliateOffer.findFirst({
      where: { id: offerId },
      select: { id: true, projectCode: true, refCode: true },
    }),
    prisma.affiliateOffer.findMany({
      where: { parentOfferId: offerId },
      select: { id: true, refCode: true },
    }),
  ]);
  const affiliateOfferIds = [offerId, ...childOffers.map((c) => c.id)];
  const refCodeByOfferId = new Map<number, string | null>([
    [offerId, thisOffer?.refCode ?? thisOffer?.projectCode ?? null],
    ...childOffers.map((c) => [c.id, c.refCode] as const),
  ]);

  // Participations of THIS offer — feeds picker choices (link-grouped hint)
  // per §3-REV-M3.4. Path C · picker is display-only at M2.
  const participations = await prisma.offerProfileParticipation.findMany({
    where: { offerId },
    orderBy: [{ createdAt: 'desc' }],
    select: {
      id: true,
      code: true,
      profile: { select: { profileCode: true, owner: { select: { name: true } } } },
      refLinks: {
        where: { active: true },
        orderBy: { seq: 'asc' },
        select: { id: true, code: true, seq: true, currentViaCode: true },
      },
    },
  });

  // Build offerChoices for the CommissionEntryForm picker. At M2 the writer
  // does NOT accept refLinkId (§3-REV-M3.4) so every choice submits under the
  // same `offerId = <this offer>`; refLinkId reserved on the item shape for
  // kỳ 4 K-MONEY-GRAIN adoption.
  const offerChoices: OfferDetailChoice[] = participations.flatMap((p) => {
    const links = p.refLinks.length > 0
      ? p.refLinks
      : [{ id: -1, code: p.code, seq: 0, currentViaCode: null }];
    return links.map((lk) => ({
      offerId,
      code: lk.code,
      refCode: lk.currentViaCode,
      employeeName: p.profile?.owner?.name ?? null,
      refLinkId: lk.id > 0 ? lk.id : null,
      groupLabel: `${p.code} · ${p.profile?.profileCode ?? '—'}${p.profile?.owner?.name ? ' · ' + p.profile.owner.name : ''}`,
    }));
  });

  // Doanh Thu query — one findMany. Include refLink for Link Ref col when the
  // entry was already back-filled (§3-REV-M3.5 says `—` when refLinkId null).
  const entries = await prisma.commissionEntry.findMany({
    where: { affiliateOfferId: { in: affiliateOfferIds } },
    orderBy: [{ earnedMonth: 'desc' }, { entryDate: 'desc' }],
    select: {
      id: true,
      affiliateOfferId: true,
      earnedMonth: true,
      entryDate: true,
      status: true,
      grossAmount: true,
      currency: true,
      gatewayType: true,
      receivedAt: true,
      createdAt: true,
      refLinkId: true,
      refLink: { select: { code: true, currentViaCode: true } },
    },
    take: 5000,
  });

  // Group into DoanhThuRow[]. K-MONEY-GRAIN kỳ 4 M2 (D424 SUPERSEDES D137) —
  // grain shift from (affiliateOfferId × earnedMonthKey × currency) to
  // (refLinkId × earnedMonthKey × currency) for new-shape rows; legacy rows
  // (refLinkId null · Cách A pre-golive · D079) fall back to (offerId × ...).
  const groups = new Map<string, DoanhThuRow>();
  for (const e of entries) {
    if (!STATUS_SET.has(e.status)) continue;
    const ccy = (e.currency || 'USD').toUpperCase();
    const monthKey = earnedMonthKey(e.earnedMonth, e.entryDate);
    const grainKey = e.refLinkId != null ? `L${e.refLinkId}` : `O${e.affiliateOfferId}`;
    const key = `${grainKey}::${monthKey}::${ccy}`;
    let row = groups.get(key);
    if (!row) {
      row = {
        groupKey: key,
        offerRefCode: refCodeByOfferId.get(e.affiliateOfferId) ?? null,
        linkRefCode: e.refLink?.code ?? null,
        linkViaCode: e.refLink?.currentViaCode ?? null,
        earnedMonthLabel: monthKey,
        currency: ccy,
        payoutMethod: e.gatewayType ?? null,
        received: { amount: 0, date: null },
        pending: { amount: 0, date: null },
        approved: { amount: 0, date: null },
        declined: { amount: 0, date: null },
        total: 0,
      };
      groups.set(key, row);
    }
    // First non-null refLink seen in the group wins the label (Path C · single
    // group may span pre- and post-M2 rows).
    if (row.linkRefCode == null && e.refLink?.code) {
      row.linkRefCode = e.refLink.code;
      row.linkViaCode = e.refLink.currentViaCode ?? null;
    }
    if (row.payoutMethod == null && e.gatewayType) row.payoutMethod = e.gatewayType;
    const gross = Number(e.grossAmount);
    if (!Number.isFinite(gross)) continue;
    const dateForStatus = e.status === 'RECEIVED'
      ? (e.receivedAt ?? e.createdAt ?? null)
      : (e.createdAt ?? null);
    if (e.status === 'RECEIVED') {
      row.received.amount += gross;
      if (dateForStatus && (row.received.date == null || dateForStatus > row.received.date)) {
        row.received.date = dateForStatus;
      }
    } else if (e.status === 'PENDING') {
      row.pending.amount += gross;
      if (dateForStatus && (row.pending.date == null || dateForStatus > row.pending.date)) {
        row.pending.date = dateForStatus;
      }
    } else if (e.status === 'APPROVED') {
      row.approved.amount += gross;
      if (dateForStatus && (row.approved.date == null || dateForStatus > row.approved.date)) {
        row.approved.date = dateForStatus;
      }
    } else if (e.status === 'DECLINED') {
      row.declined.amount += gross;
      if (dateForStatus && (row.declined.date == null || dateForStatus > row.declined.date)) {
        row.declined.date = dateForStatus;
      }
    }
    if (includedInTotal(e.status)) row.total += gross;
  }
  const rows = [...groups.values()].sort((a, b) => {
    if (a.earnedMonthLabel !== b.earnedMonthLabel) return b.earnedMonthLabel.localeCompare(a.earnedMonthLabel);
    return (a.offerRefCode ?? '').localeCompare(b.offerRefCode ?? '');
  });

  // Header chip · "đang nhập: <name>". session.name may be email-shaped for
  // NULL name — feed both, form-level renders whichever is truthy.
  const enteredByName = session.name || session.email || '';

  return (
    <div className="aod-comm-wrap">
      {/* ═════════════════════════════════════════════════════════════════
          Nhập Liệu Hoa Hồng · spec:628-649 · canManualEntry gate
          ═════════════════════════════════════════════════════════════════ */}
      {canManualEntry ? (
        <section className="aod-card aod-card--comm-entry">
          <header className="aod-card__head aod-card__head--comm-entry">
            <h2 className="aod-card__title aod-card__title--with-icon">
              <span className="aod-card__title-icon" aria-hidden="true">add_circle</span>
              Nhập Liệu Hoa Hồng
            </h2>
            <span className="aod-card__spacer" />
            {enteredByName && (
              <span className="aod-entered-by" title="Người đang nhập entry">
                <span className="aod-entered-by__avatar" aria-hidden="true">
                  {enteredByName.slice(0, 1).toUpperCase()}
                </span>
                đang nhập: <b className="aod-entered-by__name">{enteredByName}</b>
              </span>
            )}
          </header>
          <div className="aod-comm-entry__body">
            <CommissionEntryForm
              variant="offer-detail-v2"
              pinnedOffer={{ offerId, offerName: _offerName }}
              offerChoices={offerChoices}
              enteredByName={enteredByName}
            />
          </div>
        </section>
      ) : (
        <section className="aod-card aod-card--muted">
          <div className="aod-card__empty">
            Nhập tay 1 dòng commission dành cho LEADER+ (theo MED-1 · 2026-08-05).
          </div>
        </section>
      )}

      {/* ═════════════════════════════════════════════════════════════════
          Doanh Thu Hoa Hồng · spec:651-714 · 10 th
          ═════════════════════════════════════════════════════════════════ */}
      <section className="aod-card aod-card--doanh-thu">
        <header className="aod-card__head">
          <h2 className="aod-card__title">Doanh Thu Hoa Hồng</h2>
        </header>
        <div className="aod-card__scroll">
          <table className="aod-table aod-table--doanh-thu">
            <thead>
              <tr>
                <th className="aod-th aod-th--violet aod-th--first">Profile Code</th>
                <th className="aod-th aod-th--violet aod-th--vsep">Link Ref</th>
                <th className="aod-th aod-th--mute">Kỳ</th>
                <th
                  className="aod-th aod-th--violet aod-th--vsep aod-th--num"
                  title="Cộng dồn các dòng đã nhận, đang chờ và đã duyệt — cùng công thức như trang tổng hợp"
                >
                  Total Commission
                </th>
                <th className="aod-th aod-th--mute">Currency</th>
                <th className="aod-th aod-th--mute" title="Phương thức thanh toán từ tài khoản affiliate — chưa hiện ở kỳ này">
                  Payout Method
                </th>
                <th className="aod-th aod-th--green aod-th--num">Received</th>
                <th className="aod-th aod-th--amber aod-th--num">Pending</th>
                <th className="aod-th aod-th--sky aod-th--num">Approved</th>
                <th className="aod-th aod-th--red aod-th--num aod-th--last">Declined</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="aod-td aod-td--empty">
                    {canManualEntry
                      ? 'Chưa có hoa hồng — nhập dòng đầu ở form trên.'
                      : 'Chưa có hoa hồng.'}
                  </td>
                </tr>
              ) : rows.map((r) => (
                <tr key={r.groupKey} className="aod-row">
                  <td className="aod-td aod-td--first aod-td--violet-tint">
                    <span className="aod-code">
                      <span className="aod-code__icon" aria-hidden="true">fingerprint</span>
                      {r.offerRefCode ?? '—'}
                    </span>
                  </td>
                  <td className="aod-td aod-td--violet-tint aod-td--vsep">
                    {r.linkRefCode ? (
                      <span className="aod-linkref">
                        <span className="aod-linkref__icon" aria-hidden="true">link</span>
                        {r.linkViaCode ? `?via=${r.linkViaCode}` : r.linkRefCode}
                      </span>
                    ) : (
                      <span className="aod-cell--empty">—</span>
                    )}
                  </td>
                  <td className="aod-td aod-td--num aod-td--period">{r.earnedMonthLabel}</td>
                  <td className="aod-td aod-td--num aod-td--total aod-td--vsep">
                    {fmtMoneyForCurrency(r.total, r.currency)}
                  </td>
                  <td className="aod-td aod-td--currency">{r.currency}</td>
                  <td className="aod-td">
                    {r.payoutMethod ?? <span className="aod-cell--empty">—</span>}
                  </td>
                  <td className="aod-td aod-td--num aod-td--received">
                    {r.received.amount > 0 ? (
                      <>
                        <div className="aod-stat__amount">{fmtMoneyForCurrency(r.received.amount, r.currency)}</div>
                        {r.received.date && <div className="aod-stat__date">{fmtDate(r.received.date)}</div>}
                      </>
                    ) : <span className="aod-cell--empty">—</span>}
                  </td>
                  <td className="aod-td aod-td--num aod-td--pending">
                    {r.pending.amount > 0 ? (
                      <>
                        <div className="aod-stat__amount">{fmtMoneyForCurrency(r.pending.amount, r.currency)}</div>
                        {r.pending.date && <div className="aod-stat__date">{fmtDate(r.pending.date)}</div>}
                      </>
                    ) : <span className="aod-cell--empty">—</span>}
                  </td>
                  <td className="aod-td aod-td--num aod-td--approved">
                    {r.approved.amount > 0 ? (
                      <>
                        <div className="aod-stat__amount">{fmtMoneyForCurrency(r.approved.amount, r.currency)}</div>
                        {r.approved.date && <div className="aod-stat__date">{fmtDate(r.approved.date)}</div>}
                      </>
                    ) : <span className="aod-cell--empty">—</span>}
                  </td>
                  <td className="aod-td aod-td--num aod-td--declined aod-td--last">
                    {r.declined.amount > 0 ? (
                      <>
                        <div className="aod-stat__amount">{fmtMoneyForCurrency(r.declined.amount, r.currency)}</div>
                        {r.declined.date && <div className="aod-stat__date">{fmtDate(r.declined.date)}</div>}
                      </>
                    ) : <span className="aod-cell--empty">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

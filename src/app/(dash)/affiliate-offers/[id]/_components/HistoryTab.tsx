// KỲ 3 NOTE (Master 5 phán 15/09 · K-APP-α Path A): This 7-col table renderer
// is behaviour-preserved per D398 §History + R-COMP-03. A newer 6-atom
// mini-timeline shape lives at `@/components/audit/AuditTimeline` for use by
// β Overview "Recent activity" + γ Detail "Lịch sử". Future-kỳ rewrite of
// this Lịch sử tab from table→timeline should consume that component with
// variant='aod'.
//
// K-AOD-ε (2026-09-14 · D398 §History · D433 parser best-effort · D045+D078 SystemAuditLog gate)
//
// Tab: /affiliate-offers/[id]?tab=history. One card per spec:825-919:
//   "Audit log" · 7 cols · rows scoped to offer / links / participations / meta.
//
// Scope (§3-REV-M3.5 · measured at 3fc1b17):
//   Rows in `prisma.auditLog` where ANY of:
//     (a) target ∈ AffiliateOffer   AND targetId = <offerId>
//     (b) target ∈ RefLink          AND targetId ∈ linkIdsOfOffer(offerId)
//     (c) target ∈ Participation    AND targetId ∈ participationIds
//     (d) metaJson text-contains `"offerId":<offerId>` — best-effort catch
// SystemAuditLog is NEVER queried (D045 · D078); SYSTEM-tier actions live in a
// separate table and must not leak to Founder-visible history.
//
// Classifier: `@/lib/audit/offer-history.mjs` (pure sidecar · D309). Every
// row runs through `classifyAuditRow` to produce the Trục chip + Action chip
// hue + Đối tượng + Thay đổi + Biến động ($) columns. Unknown / malformed
// meta collapses to `—` per D433 (writer refactor deferred to K-AUDIT-META-V2
// kỳ 4).

import 'server-only';
import { prisma } from '@/lib/db';
import { classifyAuditRow, TRUC_LABELS } from '@/lib/audit/offer-history.mjs';
import { linkIdsOfOffer } from '@/lib/offers/attribution';
import { MSIcon } from '@/components/shell/icons';

export type HistoryTabProps = {
  offerId: number;
};

// Local timestamp formatter — spec:842 uses YYYY-MM-DD HH:MM:SS mono. This is
// an EXCEPTION to X-12 "one date format" for audit rows only; SHIP §Guards
// documents the exception per RULES_COMMON §3.4.
function fmtAuditTime(d: Date | null | undefined): string {
  if (!d) return '—';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function fmtDeltaUsd(n: number): string {
  const magnitude = Math.abs(n).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${n < 0 ? '−' : '+'}$${magnitude}`;
}

// Literal className lookups so Tailwind's static extractor and the DS-24c
// template-className guard both see full literal class strings. New lane =
// add one row here.
const AVATAR_CLASS: Record<'violet' | 'cyan' | 'emerald' | 'orange' | 'rose' | 'zinc', string> = {
  violet: 'aod-actor__avatar aod-actor__avatar--violet',
  cyan: 'aod-actor__avatar aod-actor__avatar--cyan',
  emerald: 'aod-actor__avatar aod-actor__avatar--emerald',
  orange: 'aod-actor__avatar aod-actor__avatar--orange',
  rose: 'aod-actor__avatar aod-actor__avatar--rose',
  zinc: 'aod-actor__avatar aod-actor__avatar--zinc',
};
const TRUC_CLASS: Record<'zinc' | 'cyan' | 'orange' | 'violet' | 'emerald', string> = {
  zinc: 'aod-audit-truc aod-audit-truc--zinc',
  cyan: 'aod-audit-truc aod-audit-truc--cyan',
  orange: 'aod-audit-truc aod-audit-truc--orange',
  violet: 'aod-audit-truc aod-audit-truc--violet',
  emerald: 'aod-audit-truc aod-audit-truc--emerald',
};
const ACTION_CLASS: Record<'zinc' | 'cyan' | 'orange' | 'violet' | 'emerald', string> = {
  zinc: 'aod-audit-action aod-audit-action--zinc',
  cyan: 'aod-audit-action aod-audit-action--cyan',
  orange: 'aod-audit-action aod-audit-action--orange',
  violet: 'aod-audit-action aod-audit-action--violet',
  emerald: 'aod-audit-action aod-audit-action--emerald',
};
const ROW_CLASS_POS = 'aod-audit-row aod-audit-row--pos';
const ROW_CLASS_NEG = 'aod-audit-row aod-audit-row--neg';
const ROW_CLASS_PLAIN = 'aod-audit-row';
const DELTA_CLASS_POS = 'aod-td aod-td--num aod-td--audit-delta aod-data-pos';
const DELTA_CLASS_NEG = 'aod-td aod-td--num aod-td--audit-delta aod-data-neg';
const DELTA_CLASS_PLAIN = 'aod-td aod-td--num aod-td--audit-delta';

type AvatarLane = keyof typeof AVATAR_CLASS;
type TrucHue = keyof typeof TRUC_CLASS;

// Derive a stable avatar letter + lane from an actor name.
function avatarLane(name: string): { letter: string; lane: AvatarLane } {
  const letter = (name.trim()[0] || '?').toUpperCase();
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  const lanes: readonly AvatarLane[] = ['violet', 'cyan', 'emerald', 'orange', 'rose', 'zinc'];
  return { letter, lane: lanes[hash % lanes.length] };
}

export async function HistoryTab({ offerId }: HistoryTabProps) {
  const linkIds = await linkIdsOfOffer(offerId);
  const participations = await prisma.offerProfileParticipation.findMany({
    where: { offerId },
    select: { id: true },
  });
  const participationIds = participations.map((p) => p.id);

  // NEVER SystemAuditLog · D045/D078
  const logs = await prisma.auditLog.findMany({
    where: {
      OR: [
        {
          target: { in: ['AffiliateOffer', 'affiliate_offer'] },
          targetId: String(offerId),
        },
        ...(linkIds.length
          ? [{
              target: { in: ['RefLink', 'ref_link'] },
              targetId: { in: linkIds.map(String) },
            }]
          : []),
        ...(participationIds.length
          ? [{
              target: { in: ['OfferProfileParticipation', 'participation'] },
              targetId: { in: participationIds.map(String) },
            }]
          : []),
        // Best-effort metaJson catch — D433 says parser is best-effort. Writers
        // that skipped setting target still land in scope via this text match.
        { metaJson: { contains: `"offerId":${offerId}` } },
      ],
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: {
      id: true,
      createdAt: true,
      action: true,
      userId: true,
      userEmail: true,
      target: true,
      targetId: true,
      metaJson: true,
    },
  });

  const actorIds = Array.from(
    new Set(logs.map((l) => l.userId).filter((v): v is number => v != null)),
  );
  const users = actorIds.length
    ? await prisma.user.findMany({
        where: { id: { in: actorIds } },
        select: { id: true, name: true, email: true },
      })
    : [];
  const userMap = new Map(users.map((u) => [u.id, u.name || u.email || `user#${u.id}`]));

  return (
    <div className="aod-history">
      <section className="aod-card aod-card--history">
        <header className="aod-tab-head">
          <h2 className="aod-tab-head__title">
            Audit log<span className="aod-tab-head__count"> · {logs.length}</span>
          </h2>
          <div className="aod-tab-head__sub">
            Ghi chép biến động của cả 5 trục — {TRUC_LABELS.overview} · {TRUC_LABELS.profile}{' '}
            · {TRUC_LABELS.ads} · {TRUC_LABELS.commission} · {TRUC_LABELS.cashflow} · dòng
            liên quan tiền được làm nổi bật
          </div>
        </header>
        <div className="aod-card__scroll-x">
          {logs.length === 0 ? (
            <div className="aod-card__empty-note">
              Chưa có sự kiện audit nào cho offer này.
            </div>
          ) : (
            <table className="aod-table aod-table--history">
              <thead>
                <tr>
                  <th className="aod-th">Time</th>
                  <th className="aod-th">Actor</th>
                  <th className="aod-th">Trục</th>
                  <th className="aod-th">Action</th>
                  <th className="aod-th">Đối tượng</th>
                  <th className="aod-th">Thay đổi</th>
                  <th className="aod-th aod-th--right">Biến động ($)</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => {
                  const c = classifyAuditRow({
                    action: l.action,
                    metaJson: l.metaJson,
                    target: l.target,
                    targetId: l.targetId,
                  });
                  const actorName =
                    l.userId != null
                      ? userMap.get(l.userId) ?? `user#${l.userId}`
                      : l.userEmail ?? '—';
                  const avatar = avatarLane(actorName);
                  const isMoneyRow = c.deltaUsd != null;
                  const isPositiveDelta = isMoneyRow && c.deltaUsd! >= 0;
                  const rowClass = isMoneyRow
                    ? isPositiveDelta ? ROW_CLASS_POS : ROW_CLASS_NEG
                    : ROW_CLASS_PLAIN;
                  const deltaCellClass = isMoneyRow
                    ? isPositiveDelta ? DELTA_CLASS_POS : DELTA_CLASS_NEG
                    : DELTA_CLASS_PLAIN;
                  const trucHue = (c.trucHue ?? 'zinc') as TrucHue;
                  return (
                    <tr key={l.id} className={rowClass}>
                      <td className="aod-td aod-td--audit-time aod-td--mono">
                        {fmtAuditTime(l.createdAt)}
                      </td>
                      <td className="aod-td aod-td--audit-actor">
                        <span className="aod-actor">
                          <span className={AVATAR_CLASS[avatar.lane]}>
                            {avatar.letter}
                          </span>
                          <span className="aod-actor__name">{actorName}</span>
                        </span>
                      </td>
                      <td className="aod-td aod-td--audit-truc">
                        {c.trục && c.trucIcon && c.trucLabel && c.trucHue ? (
                          <span className={TRUC_CLASS[trucHue]}>
                            <MSIcon name={c.trucIcon as never} size={11} />
                            {c.trucLabel}
                          </span>
                        ) : (
                          <span className="aod-mute">—</span>
                        )}
                      </td>
                      <td className="aod-td aod-td--audit-action">
                        <span className={ACTION_CLASS[trucHue]}>
                          {l.action.toLowerCase()}
                        </span>
                      </td>
                      <td className="aod-td aod-td--audit-target">
                        {c.target ?? <span className="aod-mute">—</span>}
                      </td>
                      <td className="aod-td aod-td--audit-change">
                        {c.changeFrom == null && c.changeTo == null ? (
                          <span className="aod-mute">—</span>
                        ) : (
                          <span className="aod-audit-change">
                            <span className="aod-audit-change__from">
                              {c.changeFrom ?? '—'}
                            </span>
                            <MSIcon name="arrow_forward" size={12} />
                            <b className="aod-audit-change__to">{c.changeTo ?? '—'}</b>
                          </span>
                        )}
                      </td>
                      <td className={deltaCellClass}>
                        {isMoneyRow ? (
                          fmtDeltaUsd(c.deltaUsd!)
                        ) : (
                          <span className="aod-mute">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}

// Analytics Hub · Phase C · CellDrillDrawer (RSC).
// Renders on the right column of the Strategy Matrix page when
// URL carries ?strategy=… & ?audience=…. Data is fetched server-side
// via DATA_CONTRACT §7.9 SQL sketch (Campaign JOIN GoogleAdsAccount
// JOIN CampaignOfferMap JOIN AffiliateOffer + rollup ROI).
//
// Reveal-aware: joins GoogleAdsAccount through visibleAccountsFilter so
// STAFF never sees a CID outside their scope even if URL forged.

import Link from 'next/link';
import { prisma } from '@/lib/db';
import { visibleAccountsFilter } from '@/lib/access';
import type { Session } from '@/lib/auth';
import { MONEY_LABELS } from '@/lib/field-registry';
import { fmtUsd } from '../../analytics-hub/_components/format';
import TrackPageView from '../../analytics-hub/_components/TrackPageView';

type Props = {
  session: Session;
  strategy: string;
  audience: string;
  from: string;
  to: string;
};

type CampaignRow = {
  id: number;
  name: string;
  cid: string;
  landingDomain: string | null;
  refCode: string | null;
  adsUsd: number;
  commUsd: number;
  roi1: number | null;
};

export default async function CellDrillDrawer({ session, strategy, audience, from, to }: Props) {
  const filter = await visibleAccountsFilter(session);
  const visibleAccounts = await prisma.googleAdsAccount.findMany({
    where: filter,
    select: { id: true },
    take: 2000,
  });
  const accountIds = visibleAccounts.map((a) => a.id);
  if (accountIds.length === 0) {
    return (
      <aside className="rounded-xl border border-decorative bg-surface-panel p-4">
        <div className="text-sm font-semibold text-primary">
          {strategy} × {audience}
        </div>
        <div className="text-xs text-secondary mt-2">Không có CID nào trong scope hiện tại.</div>
      </aside>
    );
  }

  type Raw = {
    id: number;
    name: string;
    cid: string;
    landingDomain: string | null;
    refCode: string | null;
    adsUsd: string | number | null;
    commUsd: string | number | null;
    roi1: string | number | null;
  };
  const rows = await prisma.$queryRaw<Raw[]>`
    SELECT
      c.id,
      c."campaignName" AS name,
      ga.cid,
      ao."landingDomain" AS "landingDomain",
      ao."refCode" AS "refCode",
      COALESCE((
        SELECT SUM(cdm."cost")
          FROM "CampaignDailyMetric" cdm
         WHERE cdm."campaignId" = c.id
           AND cdm."date" BETWEEN ${from} AND ${to}
      ), 0) AS "adsUsd",
      COALESCE((
        SELECT SUM(dro."commissionUsd")
          FROM "DailyRollupByOffer" dro
         WHERE dro."affiliateOfferId" = com."affiliateOfferId"
           AND dro."date" BETWEEN ${from} AND ${to}
      ), 0) AS "commUsd",
      (
        SELECT AVG(dro."roi")
          FROM "DailyRollupByOffer" dro
         WHERE dro."affiliateOfferId" = com."affiliateOfferId"
           AND dro."date" BETWEEN ${from} AND ${to}
      ) AS "roi1"
    FROM "Campaign" c
    JOIN "GoogleAdsAccount" ga ON ga.id = c."accountId"
    JOIN "CampaignOfferMap" com ON com."campaignId" = c.id
    JOIN "AffiliateOffer" ao ON ao.id = com."affiliateOfferId"
    WHERE ga.id = ANY(${accountIds}::int[])
      AND ao."setupProfile" IS NOT NULL
      AND jsonb_typeof(ao."setupProfile") = 'object'
      AND ao."setupProfile"->>'bidStrategy' = ${strategy}
      AND ao."setupProfile" ? 'audience'
      AND jsonb_typeof(ao."setupProfile"->'audience') = 'array'
      AND EXISTS (
        SELECT 1 FROM jsonb_array_elements_text(ao."setupProfile"->'audience') aud
         WHERE aud = ${audience}
      )
    ORDER BY "roi1" DESC NULLS LAST
    LIMIT 50
  `;

  const campaigns: CampaignRow[] = rows.map((r) => ({
    id: r.id,
    name: r.name,
    cid: r.cid,
    landingDomain: r.landingDomain ?? null,
    refCode: r.refCode ?? null,
    adsUsd: Number(r.adsUsd ?? 0),
    commUsd: Number(r.commUsd ?? 0),
    roi1: r.roi1 == null ? null : Number(r.roi1),
  }));

  return (
    <aside className="rounded-xl border border-decorative bg-surface-panel p-4 space-y-3">
      <TrackPageView action="campaigns.strategy-matrix.cell_drill" />
      <div>
        <div className="text-xs uppercase tracking-wide text-secondary">Ô đã chọn</div>
        <div className="mt-0.5 text-sm font-semibold text-primary">
          {strategy} × {audience}
        </div>
        <div className="text-xs text-secondary mt-1">{campaigns.length} campaign trong scope</div>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-xs">
          <thead>
            <tr className="border-b border-decorative text-secondary uppercase tracking-wide">
              <th scope="col" className="text-left px-2 py-1.5">Campaign</th>
              <th scope="col" className="text-left px-2 py-1.5">CID</th>
              <th scope="col" className="text-left px-2 py-1.5">Domain / Ref</th>
              <th scope="col" className="text-right px-2 py-1.5">Ads</th>
              <th scope="col" className="text-right px-2 py-1.5">Comm</th>
              <th scope="col" className="text-right px-2 py-1.5">{MONEY_LABELS.roi.label}</th>
            </tr>
          </thead>
          <tbody>
            {campaigns.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center text-secondary py-4">
                  Không có campaign nào khớp trong scope.
                </td>
              </tr>
            ) : (
              campaigns.map((c) => (
                <tr key={c.id} className="border-b border-decorative last:border-0">
                  <td className="text-left px-2 py-1.5">
                    <span className="text-primary">{c.name}</span>
                  </td>
                  <td className="text-left px-2 py-1.5">
                    <Link
                      href={`/accounts/${c.cid}`}
                      className="text-link hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                    >
                      {c.cid}
                    </Link>
                  </td>
                  <td className="text-left px-2 py-1.5 text-secondary">
                    {c.landingDomain ?? '—'}{c.refCode ? ` · ${c.refCode}` : ''}
                  </td>
                  <td className="text-right px-2 py-1.5 tabular-nums">{fmtUsd(c.adsUsd)}</td>
                  <td className="text-right px-2 py-1.5 tabular-nums">{fmtUsd(c.commUsd)}</td>
                  <td className="text-right px-2 py-1.5 tabular-nums">
                    {c.roi1 == null ? '—' : `${c.roi1.toFixed(2)}×`}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div>
        <Link
          href="/strategy-matrix"
          className="text-xs text-secondary hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          ← Đóng ô
        </Link>
      </div>
    </aside>
  );
}

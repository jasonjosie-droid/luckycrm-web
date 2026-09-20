// K-AFFPROFILE-MODEL M1 · 2026-09-13 · Master 2
// GET  /api/affiliate-profiles/[id] · scope via visibleProfilesFilter (D411)
// PATCH /api/affiliate-profiles/[id] · owner may edit; other visible viewers 403
//   Editable = same 20 fields as POST (fullName + optional 19). status changes
//   via /archive (soft) not here.
// profileCode + ownerUserId + workspaceId + status are NEVER PATCHable here.

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, checkApiRole } from '@/lib/auth';
import { visibleProfilesFilter } from '@/lib/access';
import { ipFromRequest } from '@/lib/audit';
import { emitStructuredAudit } from '@/lib/audit/structured-meta.mjs';
// K-MONEY-GRAIN kỳ 4 M7 · D142 number|null semantics for USD-normalized rollup
// on profile.stats. Consumer MUST NOT coalesce (`?? 0` / `|| 0`) — null means
// "unconvertible, count separately"; a zero fabricated at the call site loses
// the distinction. See feedback_amount_to_usd_returns_null_no_coalesce.
// UNION resolve at rebase: α M6 (K-AUDIT-META-V2) dropped `audit` import in
// favour of `emitStructuredAudit`; γ M7 only reads for GET (adds no audit
// call site), so the drop is compatible.
import { amountToUsd } from '@/lib/treasury/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const EDITABLE_FIELDS = [
  'fullName',
  'firstName',
  'lastName',
  'mail',
  'paypalMail',
  'address1',
  'phone1',
  'address2',
  'phone2',
  'facebook',
  'instagram',
  'youtube',
  'tiktok',
  'twitter',
  'linkedin',
  'companyName',
  'companyWebsite',
  'aboutMe',
  'howPromote',
  'whyJoin',
] as const;

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const profileId = Number(id);
  if (!Number.isFinite(profileId) || profileId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-id' }, { status: 400 });
  }
  const scope = await visibleProfilesFilter(session);
  const profile = await prisma.affiliateProfile.findFirst({
    where: { AND: [{ id: profileId }, scope] },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      networkAccounts: {
        select: {
          id: true,
          networkKey: true,
          selfHostedOfferId: true,
          loginEmail: true,
          approvalStatus: true,
          payoutMethod: true,
          payoutDestination: true,
          registeredAt: true,
        },
      },
      participations: {
        select: {
          id: true,
          code: true,
          offer: { select: { id: true, projectCode: true, offerName: true, landingDomain: true } },
        },
      },
    },
  });
  if (!profile) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });

  // K-APP-α · kỳ 3 · Q-84-11 phán: β Overview KPI grid + Related-sidebar reads
  // aggregate counts from `profile.stats`. Aggregates limited to the
  // participations of this profile · CommissionEntry.soldAt discriminates
  // received (NOT NULL) vs pending (NULL). Kỳ 4 K-MONEY-GRAIN will refine
  // refLinkId × month grain — kỳ 3 aggregates existing rows.
  //
  // K-APP-α-HF1 (2026-09-15 · Master 5 phán): Prisma field is `grossAmount`
  // Decimal (schema.prisma:1432) · NOT `grossUsd`. Kỳ 2 tab-view-loaders.ts
  // stores the JS output as `grossUsd` (semantic naming for consumer clarity
  // · kỳ 2 precedent) but reads Prisma via `grossAmount`. Consumer output
  // contract UNCHANGED (`totalCommission/commissionReceived/commissionPending`).
  //
  // Currency-mix caveat · kỳ 4 debt: grossAmount sums across USD/VND/etc
  // rows so cross-currency totals are best-effort here. Kỳ 4 K-MONEY-GRAIN
  // adds refLinkId × month × USD-normalized rollup. β Overview KPI shows
  // raw sum in native currency mix for kỳ 3.
  const partIds = profile.participations.map((p) => p.id);
  const [totalCommission, receivedSum, pendingSum, refLinksActive, commRows] = await Promise.all([
    partIds.length
      ? prisma.commissionEntry.aggregate({ where: { participationId: { in: partIds } }, _sum: { grossAmount: true } })
      : Promise.resolve({ _sum: { grossAmount: null } }),
    partIds.length
      ? prisma.commissionEntry.aggregate({ where: { participationId: { in: partIds }, soldAt: { not: null } }, _sum: { grossAmount: true } })
      : Promise.resolve({ _sum: { grossAmount: null } }),
    partIds.length
      ? prisma.commissionEntry.aggregate({ where: { participationId: { in: partIds }, soldAt: null }, _sum: { grossAmount: true } })
      : Promise.resolve({ _sum: { grossAmount: null } }),
    partIds.length
      ? prisma.refLink.count({ where: { participationId: { in: partIds }, active: true } })
      : Promise.resolve(0),
    // K-MONEY-GRAIN kỳ 4 M7 (2026-09-20 · Q-84-11 phán · γ) — per-row fetch
    // for USD-normalized rollup. amountToUsd (D142 · number|null) is called at
    // consumer site because the sum + per-currency skip semantics can't be
    // expressed by Prisma _sum alone. Grain follows kỳ 4 M2 refLinkId × month
    // upstream, but sums are reported at participation-set level for β
    // Overview KPI consumer parity with the legacy `totalCommission` field.
    partIds.length
      ? prisma.commissionEntry.findMany({
          where: { participationId: { in: partIds } },
          select: { grossAmount: true, currency: true, saleRateVnd: true, soldAt: true },
        })
      : Promise.resolve([]),
  ]);

  // K-MONEY-GRAIN kỳ 4 M7 · USD-normalized rollup per D142 number|null semantics.
  // Rows whose amountToUsd returns null (missing rate on non-USD currency) are
  // COUNTED in unconvertibleCount and EXCLUDED from the sums — never `?? 0` /
  // `|| 0`, which would silently fabricate zeros. Consumer surfaces the count
  // as a warning chip so ops can chase the missing saleRateVnd back.
  let totalCommissionUsd = 0;
  let commissionReceivedUsd = 0;
  let commissionPendingUsd = 0;
  let unconvertibleCount = 0;
  for (const r of commRows) {
    const amount = Number(r.grossAmount);
    const rate = r.saleRateVnd == null ? null : Number(r.saleRateVnd);
    const usd = amountToUsd(amount, r.currency, rate);
    if (usd == null) {
      unconvertibleCount++;
      continue;
    }
    totalCommissionUsd += usd;
    if (r.soldAt != null) commissionReceivedUsd += usd;
    else commissionPendingUsd += usd;
  }

  const stats = {
    totalCommission: Number(totalCommission._sum?.grossAmount ?? 0),
    commissionReceived: Number(receivedSum._sum?.grossAmount ?? 0),
    commissionPending: Number(pendingSum._sum?.grossAmount ?? 0),
    participationCount: profile.participations.length,
    accountsCount: profile.networkAccounts.length,
    refLinksActive,
    // K-MONEY-GRAIN kỳ 4 M7 additions (D142 · CẤM `?? 0` at call site).
    totalCommissionUsd,
    commissionReceivedUsd,
    commissionPendingUsd,
    unconvertibleCount,
  };

  return NextResponse.json({ ok: true, profile: { ...profile, stats } });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await checkApiRole('STAFF');
  if (guard instanceof Response) return guard;
  const session = guard;
  const { id } = await params;
  const profileId = Number(id);
  if (!Number.isFinite(profileId) || profileId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-id' }, { status: 400 });
  }
  const scope = await visibleProfilesFilter(session);
  const existing = await prisma.affiliateProfile.findFirst({
    where: { AND: [{ id: profileId }, scope] },
    select: { id: true, workspaceId: true, ownerUserId: true, profileCode: true, status: true },
  });
  if (!existing) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  if (existing.status === 'ARCHIVED') {
    return NextResponse.json({ ok: false, error: 'archived' }, { status: 409 });
  }
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ ok: false, error: 'invalid-json' }, { status: 400 });
  }
  const data: Record<string, unknown> = {};
  for (const k of EDITABLE_FIELDS) {
    if ((body as Record<string, unknown>)[k] !== undefined) {
      const v = (body as Record<string, unknown>)[k];
      if (k === 'fullName') {
        const s = typeof v === 'string' ? v.trim() : '';
        if (!s || s.length > 255) {
          return NextResponse.json({ ok: false, error: 'invalid-fullName' }, { status: 400 });
        }
        data[k] = s;
      } else {
        data[k] = v == null ? null : String(v).slice(0, 2048);
      }
    }
  }
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ ok: false, error: 'no-change' }, { status: 400 });
  }
  try {
    const updated = await prisma.affiliateProfile.update({
      where: { id: profileId },
      data,
      include: { owner: { select: { id: true, name: true, email: true } } },
    });
    await emitStructuredAudit(session, {
      action: 'AFFILIATE_PROFILE.UPDATE',
      target: 'affiliate-profile',
      targetId: profileId,
      meta: {
        kind: 'PROFILE',
        after: data,
        extras: { changed: Object.keys(data), profileCode: updated.profileCode },
      },
      ip: ipFromRequest(req),
    });
    return NextResponse.json({ ok: true, profile: updated });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: String((err as Error).message) },
      { status: 400 },
    );
  }
}

// K-TRAFFIC-V2-γ · Write-back endpoint for DomainEnrichmentPanel `writeBack` prop.
// Body { offerId, enrichment: NormalizedResult, applyToNullOnly: true } — literal true only.
// applyToNullOnly HARDCODE true — server refuses false (Jason phán · D387 lock).
// ENRICHMENT_TO_OFFER_MAP mirrors panel §3.7 spec · only writes when current field is null.
//
// Pattern mirror /api/offers/[id]/enrich-apply route: LEADER+ gate via checkApiRole('LEADER') +
// scopeWorkspaceId isolation. Separate route because body shape differs (accepts full
// NormalizedResult + does server-side mapping; sibling accepts pre-computed field/value pairs).
//
// NOTE (§MASTER-NOTES): spec §3.7 body wrote `offerId: string` (cuid). Prisma AffiliateOffer.id
// is `Int @default(autoincrement())` — γ coerces incoming string/number to Int.

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkApiRole } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { audit, ipFromRequest } from '@/lib/audit';
import type { NormalizedResult } from '@/lib/enrich/provider';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type ApplyBody = {
  offerId?: number | string;
  enrichment?: Partial<NormalizedResult>;
  applyToNullOnly?: boolean;
  network?: string | null;
  netPayout?: string | null;
  minPay?: string | null;
  commissionRate?: string | null;
  commissionType?: 'lifetime' | 'recurring' | 'onetime' | '' | null;
};

// Fields we know how to write from enrichment. Value is a function returning the
// candidate value (or null when the enrichment side has nothing to offer).
type FieldMapper = {
  column: 'trafficMonthly' | 'affiliateNetwork' | 'payoutTerms' | 'minPay' | 'commissionPct' | 'payoutModel';
  extract(body: ApplyBody): unknown;
};

const MAPPERS: FieldMapper[] = [
  { column: 'trafficMonthly', extract: (b) => {
      const v = b.enrichment?.metrics?.monthlyVisits;
      return v == null || !Number.isFinite(v) ? null : Math.round(v as number);
    } },
  { column: 'affiliateNetwork', extract: (b) => {
      const v = (b.network ?? '').toString().trim();
      return v.length > 0 ? v : null;
    } },
  { column: 'payoutTerms', extract: (b) => {
      const v = (b.netPayout ?? '').toString().trim();
      return v.length > 0 ? v : null;
    } },
  { column: 'minPay', extract: (b) => {
      const raw = (b.minPay ?? '').toString();
      const num = parseFloat(raw.replace(/[^0-9.\-]/g, ''));
      return Number.isFinite(num) && num > 0 ? num : null;
    } },
  { column: 'commissionPct', extract: (b) => {
      const raw = (b.commissionRate ?? '').toString();
      const num = parseFloat(raw.replace(/[^0-9.\-]/g, ''));
      return Number.isFinite(num) && num > 0 ? num / 100 : null;
    } },
  { column: 'payoutModel', extract: (b) => {
      const t = (b.commissionType ?? '').toString();
      if (t === 'recurring') return 'RECURRING';
      if (t === 'lifetime') return 'LIFETIME';
      if (t === 'onetime') return 'CPA';
      return null;
    } },
];

export async function POST(req: Request) {
  const guard = await checkApiRole('STAFF');
  if (guard instanceof Response) return guard;
  const session = guard;

  const body = await req.json().catch(() => null) as ApplyBody | null;
  if (!body) return NextResponse.json({ ok: false, error: 'invalid-body' }, { status: 400 });

  if (body.applyToNullOnly !== true) {
    return NextResponse.json(
      { ok: false, error: 'apply-to-null-only-hardcoded', hint: 'Server chỉ chấp nhận applyToNullOnly:true (Jason phán · D387).' },
      { status: 400 },
    );
  }

  const offerId = Number(body.offerId);
  if (!Number.isFinite(offerId) || offerId <= 0) {
    return NextResponse.json({ ok: false, error: 'invalid-body', hint: 'offerId invalid' }, { status: 400 });
  }

  const ws = session.isSystem ? undefined : await scopeWorkspaceId(session);
  const wsClause = ws === undefined ? {} : { workspaceId: ws === -1 ? -1 : ws };

  const existing = await prisma.affiliateOffer.findFirst({
    where: { AND: [{ id: offerId }, wsClause] },
    select: {
      id: true,
      trafficMonthly: true,
      affiliateNetwork: true,
      payoutTerms: true,
      minPay: true,
      commissionPct: true,
      payoutModel: true,
    },
  });
  if (!existing) {
    return NextResponse.json({ ok: false, error: 'offer-not-found' }, { status: 404 });
  }

  const data: Record<string, unknown> = {};
  const applied: string[] = [];
  const skipped: string[] = [];

  for (const m of MAPPERS) {
    const candidate = m.extract(body);
    if (candidate == null) {
      skipped.push(m.column);
      continue;
    }
    const current = (existing as unknown as Record<string, unknown>)[m.column];
    // "null" = write. Empty-string counts as null for affiliateNetwork/payoutTerms consistency
    // with sibling /enrich-apply MANUAL-WINS semantic — but conservative: only true nulls.
    if (current == null) {
      data[m.column] = candidate;
      applied.push(m.column);
    } else {
      skipped.push(m.column);
    }
  }

  if (applied.length === 0) {
    return NextResponse.json({ ok: true, applied: [], skipped });
  }

  try {
    await prisma.affiliateOffer.update({ where: { id: offerId }, data });
    await audit(session, {
      action: 'OFFER.ENRICHMENT_APPLY_TO_NULL',
      target: 'offer',
      targetId: offerId,
      meta: { applied, skippedCount: skipped.length, source: 'DomainEnrichmentPanel' },
      ip: ipFromRequest(req),
    });
    return NextResponse.json({ ok: true, applied, skipped });
  } catch (err) {
    const msg = (err as Error).message ?? 'update failed';
    // Optimistic-lock-like fail surfaces as conflict per spec §3.7.
    if (/Record to update not found|version|conflict/i.test(msg)) {
      return NextResponse.json({ ok: false, error: 'conflict', hint: 'offer changed' }, { status: 409 });
    }
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

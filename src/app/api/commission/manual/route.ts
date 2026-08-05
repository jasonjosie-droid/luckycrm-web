import { NextResponse } from 'next/server';
import { checkApiRole } from '@/lib/auth';
import { writeWorkspaceId } from '@/lib/ws-scope';
import { prisma } from '@/lib/db';
import { createHash } from 'crypto';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// POST /api/commission/manual
// L-4 v9 (2026-08-05) · One-off commission entry from the UI form.
// Body JSON:
//   { offerName, network?, grossAmount, currency, matchedCid?, notes?,
//     earnedMonth, receivedAt, status }
// status ∈ { PENDING | APPROVED | DECLINED | RECEIVED }
// earnedMonth = "YYYY-MM" (required)
// receivedAt  = "YYYY-MM-DD" (required — used both as entryDate and receivedAt)
//
// Design choice: manual rows have importSource='MANUAL' + importBatchId built
// from (workspace, offer, month, hash of amount + cid + user timestamp) so
// double-submits from the UI stay idempotent within a small window but
// legitimate multiple rows on the same day still land as separate entries
// (hash includes a fresh Date.now-derived salt bucketed per second).

const VALID_STATUSES = new Set(['PENDING', 'APPROVED', 'DECLINED', 'RECEIVED']);

type ManualBody = {
  offerName?: string;
  network?: string | null;
  grossAmount?: number;
  currency?: string;
  matchedCid?: string | null;
  notes?: string | null;
  earnedMonth?: string;
  receivedAt?: string;
  status?: string;
};

export async function POST(req: Request) {
  const s = await checkApiRole('MEDIA_BUYER');
  if (s instanceof Response) return s;

  const body = (await req.json().catch(() => null)) as ManualBody | null;
  if (!body) return NextResponse.json({ ok: false, error: 'invalid-json' }, { status: 400 });

  const offerName = String(body.offerName || '').trim();
  const network = body.network ? String(body.network).trim() : null;
  const grossAmount = Number(body.grossAmount);
  const currency = String(body.currency || 'USD').trim().toUpperCase().slice(0, 3);
  const matchedCid = body.matchedCid ? String(body.matchedCid).trim() : null;
  const notes = body.notes ? String(body.notes).trim() : null;
  const earnedMonth = String(body.earnedMonth || '').trim();
  const receivedAt = String(body.receivedAt || '').trim();
  const status = String(body.status || 'RECEIVED').trim().toUpperCase();

  if (!offerName) return NextResponse.json({ ok: false, error: 'missing-offerName' }, { status: 400 });
  if (!Number.isFinite(grossAmount) || grossAmount === 0) {
    return NextResponse.json({ ok: false, error: 'invalid-grossAmount' }, { status: 400 });
  }
  if (!/^[A-Z]{3}$/.test(currency)) {
    return NextResponse.json({ ok: false, error: 'invalid-currency' }, { status: 400 });
  }
  if (!/^\d{4}-\d{2}$/.test(earnedMonth)) {
    return NextResponse.json({ ok: false, error: 'earnedMonth must be YYYY-MM' }, { status: 400 });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(receivedAt)) {
    return NextResponse.json({ ok: false, error: 'receivedAt must be YYYY-MM-DD' }, { status: 400 });
  }
  if (!VALID_STATUSES.has(status)) {
    return NextResponse.json({ ok: false, error: `invalid-status (allowed: ${[...VALID_STATUSES].join('|')})` }, { status: 400 });
  }
  // Sanity guard — earnedMonth cannot be in the future beyond receivedAt.
  // A commission received 20/08 for kỳ 09/2026 = data-entry error caught at form.
  if (earnedMonth > receivedAt.slice(0, 7)) {
    return NextResponse.json({
      ok: false,
      error: `earnedMonth (${earnedMonth}) later than receivedAt (${receivedAt}) — data entry check?`,
    }, { status: 400 });
  }

  const workspaceId = await writeWorkspaceId(s);

  // Find-or-create offer by (workspaceId, offerName).
  let offer = await prisma.affiliateOffer.findFirst({
    where: { workspaceId, offerName },
  });
  if (!offer) {
    offer = await prisma.affiliateOffer.create({
      data: {
        workspaceId,
        offerName,
        affiliateNetwork: network,
        landingDomain: '',
        refCode: null,
        defaultCurrency: currency,
        payoutModel: 'CPA',
        status: 'ACTIVE',
      },
    });
  }

  // Batch id + row hash — allows same-second dedup but not aggressive.
  const bucketSec = Math.floor(Date.now() / 1000);
  const batchId = `MANUAL-${bucketSec}`;
  const dedupKey = createHash('sha256')
    .update(`${batchId}|${offer.id}|${receivedAt}|${grossAmount}|${matchedCid || ''}|${earnedMonth}`)
    .digest('hex').slice(0, 16);
  const rowKey = `${batchId}-${dedupKey}`;

  try {
    const created = await prisma.commissionEntry.create({
      data: {
        workspaceId,
        affiliateOfferId: offer.id,
        entryDate: receivedAt,
        grossAmount,
        currency,
        matchedCid,
        importSource: 'MANUAL',
        importBatchId: rowKey,
        notes,
        earnedMonth,
        receivedAt: new Date(receivedAt),
        status,
        // Explicit user input — never a backfill.
        backfilled: false,
      },
    });
    return NextResponse.json({ ok: true, entryId: created.id });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: String((err as Error).message) },
      { status: 500 },
    );
  }
}

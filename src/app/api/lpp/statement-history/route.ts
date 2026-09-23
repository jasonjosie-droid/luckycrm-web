import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { resolveLppToken, touchLppTokenTelemetry } from '@/lib/lpp-auth';
import { ipFromHeaders, rateLimitCheck } from '@/lib/rate-limit';
import { normalizeCid } from '@/lib/cid';
import { fetchWiseRate } from '@/lib/util/wise-currency';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// L-4 V10 (2026-08-05) · Statement-history endpoint for the ext's manual scan.
// Ext side: src/actions/statement-history.js → this route → AccountStatementPeriod.
//
// Contract:
//   POST /api/lpp/statement-history
//   Auth: LPP_TOKEN Bearer (MANDATORY · untokened/invalid → 401 · D459/D464).
//   Body:
//     { envelopeVersion, source, deviceId, extensionVersion, collectedAt,
//       items: [{ cid, year, month, billingAccounting: {…}, transactions: [] }] }
//
// Invariants:
//   - Only writes AccountStatementPeriod (never touches GoogleAdsAccount period cols).
//   - SKIPS rows where existing period has closedAt != null (N3 close-book, F-6).
//   - Requires GoogleAdsAccount row for the cid — no auto-create here (that's
//     /sync's job). If CID missing → skip + log.
//   - CID collision guard: if account belongs to a different workspace than the
//     authenticated token → skip + log (mirrors sync-upsert P2.D pattern).
//   - Freezes convRateUsd via Wise at write time (N5) using the account's currency.

type BillingAccounting = {
  startingBalance?: unknown;
  spendTotal?: unknown;
  adjustmentTotal?: unknown;
  feesTotal?: unknown;
  paymentsTotal?: unknown;
  endingBalance?: unknown;
  // money/B2 (2026-08-06 · CANON §2c/§4c · B15/B13) — additive nullable.
  otherCost?: unknown;
  paymentsGross?: unknown;
  paymentsRefunded?: unknown;
};

type Item = {
  cid?: string;
  year?: number;
  month?: number;
  billingAccounting?: BillingAccounting | null;
  transactions?: unknown[] | null;
};

type Body = {
  envelopeVersion?: number;
  source?: string;
  deviceId?: string;
  extensionVersion?: string;
  collectedAt?: string;
  items?: Item[];
};

function num(v: unknown): number | null {
  if (v == null) return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

// docs/BILLING_CANON.md §3 · payments arrive negative from Google RPC (root[17]).
// Mirror sync-upsert.ts::normalizePaymentsSign — keep the invariant table-wide.
function normalizePaymentsSign(v: number | null): number | null {
  return v == null ? null : Math.abs(v);
}

export async function OPTIONS() { return new NextResponse(null, { status: 204 }); }

export async function POST(req: Request) {
  const ipKey = ipFromHeaders(req);
  // Same rate limit envelope as /sync — 300 batch/5min per IP is plenty for
  // manual scans (20-50 CID × 6 months = ~300 items in a single POST anyway).
  const rl = rateLimitCheck(`lpp-history|${ipKey}`, { limit: 60, windowMs: 5 * 60 * 1000 });
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: 'rate-limited', resetInSec: Math.ceil(rl.resetIn / 1000) }, { status: 429 });
  }

  const startedAt = Date.now();
  let body: Body;
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: 'invalid-json' }, { status: 400 }); }
  if (!body?.items || !Array.isArray(body.items)) {
    return NextResponse.json({ ok: false, error: 'no-items' }, { status: 400 });
  }

  const lpp = await resolveLppToken(req);
  // D459/D464 (Block 2a · de-stealth): untokened/invalid LPP write → 401. No more
  // silent SYSTEM_ROOT "opaque" fallback.
  if (!lpp.authenticated) {
    return NextResponse.json({ ok: false, error: 'unauthorized', reason: lpp.reason }, { status: 401 });
  }
  const opaque = false;
  const workspaceId = lpp.workspaceId;
  const userIdTag: number = lpp.userId;
  const sourceTag = 'lpp-history-v1';
  touchLppTokenTelemetry(lpp.tokenId, ipKey);

  const deviceId = body.deviceId || `lpp:${workspaceId}:${userIdTag}`;

  let written = 0;
  let skippedLocked = 0;
  let skippedNoAccount = 0;
  let skippedCollision = 0;
  let skippedInvalid = 0;
  const errors: string[] = [];

  // Cache Wise rates per currency for this batch (~ms cache in the fetcher too).
  const rateCache = new Map<string, { rate: number | null; at: Date | null }>();
  async function getRate(currency: string | null): Promise<{ rate: number | null; at: Date | null }> {
    if (!currency) return { rate: null, at: null };
    const up = currency.toUpperCase();
    if (up === 'USD') return { rate: 1, at: new Date() };
    const hit = rateCache.get(up);
    if (hit) return hit;
    const r = await fetchWiseRate(up, 'USD');
    const value = 'value' in r && r.value > 0 ? r.value : null;
    const entry = { rate: value, at: value != null ? new Date() : null };
    rateCache.set(up, entry);
    return entry;
  }

  for (const item of body.items) {
    const cid = normalizeCid(item.cid || '');
    const year = num(item.year);
    const month = num(item.month);
    if (!cid || year == null || month == null || month < 1 || month > 12) {
      skippedInvalid++;
      errors.push(`invalid item: cid=${item.cid} y=${item.year} m=${item.month}`);
      continue;
    }
    const y = Math.trunc(year);
    const m = Math.trunc(month);

    const account = await prisma.googleAdsAccount.findUnique({
      where: { cid },
      select: { id: true, workspaceId: true, currency: true },
    });
    if (!account) {
      skippedNoAccount++;
      continue;
    }
    // Collision guard: authenticated write into another workspace's CID → skip
    // (opaque syncs still go through — same policy as /sync).
    if (!opaque && lpp.authenticated && account.workspaceId !== workspaceId) {
      skippedCollision++;
      await prisma.syncLog.create({
        data: {
          source: 'lpp-history-collision',
          deviceId: `attempted-ws-${workspaceId}→owned-ws-${account.workspaceId}`,
          cid,
          status: 'warning',
          errorMessage: `Statement-history for CID ${cid} rejected — CID owned by ws ${account.workspaceId}, sync from ws ${workspaceId}.`,
          recordsReceived: 0,
        },
      }).catch(() => {});
      continue;
    }

    // N3 · Skip locked period.
    const existing = await prisma.accountStatementPeriod.findUnique({
      where: { cid_year_month: { cid, year: y, month: m } },
      select: { id: true, closedAt: true },
    });
    if (existing?.closedAt != null) {
      skippedLocked++;
      continue;
    }

    const ba = item.billingAccounting || {};
    const spendTotal      = num(ba.spendTotal);
    const startingBalance = num(ba.startingBalance);
    const adjustmentTotal = num(ba.adjustmentTotal);
    const feesTotal       = num(ba.feesTotal);
    const paymentsTotal   = normalizePaymentsSign(num(ba.paymentsTotal));
    const endingBalance   = num(ba.endingBalance);
    // money/B2 (2026-08-06). otherCost KHÔNG đổi dấu (chi phí dương).
    // gross/refunded trị-tuyệt-đối ở parser + normalize để phòng ext bản khác.
    const otherCost        = num(ba.otherCost);
    const paymentsGross    = normalizePaymentsSign(num(ba.paymentsGross));
    const paymentsRefunded = normalizePaymentsSign(num(ba.paymentsRefunded));

    // N5 · Freeze rate at write time based on account currency. Uses Wise
    // cache (10min in-mem) so a 300-item batch does ~1 call per currency.
    const { rate, at: rateAt } = await getRate(account.currency);
    const spendTotalUsd = spendTotal != null && rate != null
      ? Number((spendTotal * rate).toFixed(6))
      : null;

    // Serialize transactions as JSON, cap at 100 (parity with sync-upsert).
    let transactionsJson: unknown = null;
    if (Array.isArray(item.transactions)) {
      transactionsJson = item.transactions.slice(0, 100);
    }

    try {
      await prisma.accountStatementPeriod.upsert({
        where: { cid_year_month: { cid, year: y, month: m } },
        update: {
          accountId: account.id,
          workspaceId: account.workspaceId,
          startingBalance, spendTotal, adjustmentTotal, feesTotal, paymentsTotal, endingBalance,
          otherCost, paymentsGross, paymentsRefunded,
          convRateUsd: rate, convRateAt: rateAt, spendTotalUsd,
          transactions: transactionsJson === null ? undefined : (transactionsJson as object),
          lastSyncAt: new Date(),
        },
        create: {
          accountId: account.id,
          workspaceId: account.workspaceId,
          cid, year: y, month: m,
          startingBalance, spendTotal, adjustmentTotal, feesTotal, paymentsTotal, endingBalance,
          otherCost, paymentsGross, paymentsRefunded,
          convRateUsd: rate, convRateAt: rateAt, spendTotalUsd,
          transactions: transactionsJson === null ? undefined : (transactionsJson as object),
          lastSyncAt: new Date(),
        },
      });
      written++;

      // CANON §4c B13 · INV-B: |gross − refunded| === |paymentsTotal| (±0.01).
      // Ext bản cũ không gửi gross/refunded → cả hai null → skip verify.
      if (paymentsGross != null && paymentsRefunded != null && paymentsTotal != null) {
        const lhs = paymentsGross - paymentsRefunded;
        const rhs = Math.abs(paymentsTotal);
        if (Math.abs(lhs - rhs) > 0.01) {
          await prisma.syncLog.create({
            data: {
              source: 'money-b2-inv-b',
              deviceId: `cid-${cid}-period-${y}-${m}`,
              cid,
              status: 'warning',
              errorMessage: `INV-B lệch (backfill) tại (${cid},${y}-${m}): gross=${paymentsGross} refunded=${paymentsRefunded} → ${lhs} ≠ |paymentsTotal|=${rhs}.`,
              recordsReceived: 0,
            },
          }).catch(() => {});
        }
      }
    } catch (err) {
      errors.push(`upsert ${cid} ${y}-${m}: ${String((err as Error).message).slice(0, 120)}`);
    }
  }

  await prisma.syncLog.create({
    data: {
      cid: null,
      deviceId,
      source: sourceTag,
      endpoint: '/api/lpp/statement-history',
      status: errors.length > 0 ? 'partial' : 'success',
      recordsReceived: body.items.length,
      durationMs: Date.now() - startedAt,
      errorMessage: errors.length > 0 ? errors.slice(0, 5).join(' · ') : null,
    },
  }).catch(() => {});

  return NextResponse.json({
    ok: true,
    durationMs: Date.now() - startedAt,
    workspaceId,
    opaque,
    counts: {
      itemsReceived: body.items.length,
      written,
      skippedLocked,
      skippedNoAccount,
      skippedCollision,
      skippedInvalid,
      errors: errors.length,
    },
    errors: errors.slice(0, 20),
  });
}

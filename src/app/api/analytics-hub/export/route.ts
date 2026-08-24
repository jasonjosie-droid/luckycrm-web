// Analytics Hub · Phase B · POST /api/analytics-hub/export
// D17 · XLSX per tab · FIX-P4 rate limit 10/hour/user+IP · FIX-F4 cap 10000
// FIX-G1 role-based column mask · FIX-P5 audit action `analytics-hub.export.<tab>`.
//
// Handler is thin: parse + auth + rate-limit + fetch rows per tab + mask + XLSX buffer.
// Delegate the heavy lifting to per-tab query helpers so shape matches list body.

import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { evaluateWsRole } from '@/lib/rbac-gate';
import { recordProbe } from '@/lib/access-alert';
import { prisma } from '@/lib/db';
import { rateLimitCheck, ipFromHeaders } from '@/lib/rate-limit';
import { visibleAccountsFilter, visibleCidList } from '@/lib/access';
import { resolveEffectiveWorkspaceId } from '@/lib/effective-workspace-lookup';
// Timeframe v2 · Phase C — `parsed.tf` là TimeframeInput; dùng thẳng cho
// cả 2 case (commission + expense). resolveTimeframe(tf) tự map custom
// range → range.from/to (ISO string) ăn thẳng vào Prisma gte/lte.
import { resolveTimeframe } from '@/lib/dashboard/timeframe';
import { parseDeepLink, type TabSlug } from '@/lib/analytics/deep-link-schema';
import {
  EXPORT_RATE_LIMIT, EXPORT_ROW_HARD_CAP,
  generateXlsx, roleClassFromDb,
} from '@/lib/analytics/xlsx-export';

// D215 · HF-BONUS-SURFACE · 'budget-ring' đã xoá khỏi TabSlug.
const TAB_SLUGS: readonly TabSlug[] = [
  'commission', 'net-profit', 'total-pay', 'total-ads',
  'expense', 'top-projects',
];

function isTabSlug(v: unknown): v is TabSlug {
  return typeof v === 'string' && (TAB_SLUGS as readonly string[]).includes(v);
}

// L-2 · non-LEADER GET/HEAD/etc probe → opaque 404 (P-D pattern) + audit.
// Without this, Next returns 405 with `Allow: POST` which leaks route existence.
async function memberOpaque404(session: Awaited<ReturnType<typeof getSession>>): Promise<NextResponse> {
  if (session) {
    // K6-α V5 · 1 nguồn evaluateWsRole (D92a) — bỏ inline isSystem||hasAtLeast pattern (RULE-3).
    const { allowed: isLeaderOrAbove } = await evaluateWsRole(session, 'LEADER');
    if (!isLeaderOrAbove) {
      await recordProbe(session, { kind: 'RESTRICTED_ROUTE', target: '/api/analytics-hub/export' }).catch(() => {});
    }
  }
  return new NextResponse(JSON.stringify({ ok: false, error: 'not-found' }), {
    status: 404, headers: { 'Content-Type': 'application/json' },
  });
}

export async function GET() {
  const session = await getSession();
  return memberOpaque404(session);
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, error: 'unauth' }, { status: 401 });

  // L-2 gate · bulk export of revenue/profit data → blanket LEADER+ (vá tạm · L-3 refines).
  // Non-LEADER → opaque 404 (P-D) + recordProbe. Matches page-level gate.
  // K6-α V5 · 1 nguồn evaluateWsRole (D92a) — bỏ inline isSystem||hasAtLeast pattern (RULE-3).
  // wsRole vẫn cần cho roleClassFromDb (mask columns), evaluateWsRole trả nó luôn.
  const { allowed: isLeaderOrAbove, wsRole } = await evaluateWsRole(session, 'LEADER');
  if (!isLeaderOrAbove) {
    await recordProbe(session, { kind: 'RESTRICTED_ROUTE', target: '/api/analytics-hub/export' }).catch(() => {});
    return new NextResponse(JSON.stringify({ ok: false, error: 'not-found' }), {
      status: 404, headers: { 'Content-Type': 'application/json' },
    });
  }

  const ip = ipFromHeaders(req);
  const rl = rateLimitCheck(
    `ah-export|${session.sub}|${ip}`,
    { windowMs: EXPORT_RATE_LIMIT.windowMs, limit: EXPORT_RATE_LIMIT.limit },
  );
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: 'rate_limit' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil(rl.resetIn / 1000)) } },
    );
  }

  let body: { tab?: unknown; filters?: Record<string, string> };
  try { body = await req.json() as { tab?: unknown; filters?: Record<string, string> }; }
  catch { return NextResponse.json({ ok: false, error: 'bad_json' }, { status: 400 }); }

  const tab = body.tab;
  if (!isTabSlug(tab)) return NextResponse.json({ ok: false, error: 'bad_tab' }, { status: 400 });

  const sp = new URLSearchParams();
  const filters = body.filters ?? {};
  for (const [k, v] of Object.entries(filters)) if (typeof v === 'string') sp.set(k, v);

  const roleClass = roleClassFromDb(wsRole ?? '', !!session.isSystem);

  let rows: Record<string, unknown>[] = [];
  try {
    rows = await fetchRowsForTab(tab, session, sp);
  } catch (e) {
    return NextResponse.json({ ok: false, error: 'fetch_failed', message: String((e as Error).message ?? e) }, { status: 500 });
  }

  if (rows.length > EXPORT_ROW_HARD_CAP) {
    return NextResponse.json(
      { ok: false, error: 'too_many_rows', hint: 'narrow filter', cap: EXPORT_ROW_HARD_CAP },
      { status: 400 },
    );
  }

  const buf = generateXlsx(rows, tab, roleClass);

  await prisma.auditLog.create({
    data: {
      userId: session.sub,
      userEmail: session.email,
      action: `analytics-hub.export.${tab}`,
      metaJson: JSON.stringify({ tab, filters, rows: rows.length, role: wsRole ?? '', roleClass }),
      ipAddress: ip,
    },
  }).catch(() => { /* audit silent-fail */ });

  const buffer = Uint8Array.from(buf);
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'content-disposition': `attachment; filename="analytics-hub-${tab}-${Date.now()}.xlsx"`,
    },
  });
}

async function fetchRowsForTab(
  tab: TabSlug,
  session: Awaited<ReturnType<typeof getSession>>,
  sp: URLSearchParams,
): Promise<Record<string, unknown>[]> {
  if (!session) throw new Error('session_missing');

  const filter = await visibleAccountsFilter(session);
  const visibleCids = await visibleCidList(session);
  // HF-WS-SOURCE (D110b): nguồn duy nhất, lọc system-root cho non-SYSTEM.
  const activeWs = session.isSystem ? null : (await resolveEffectiveWorkspaceId(session)).wsId;

  switch (tab) {
    case 'commission': {
      const parsed = parseDeepLink('commission', sp);
      const tf = parsed.tf; // TimeframeInput (preset | custom)
      const range = resolveTimeframe(tf);
      const rows = await prisma.commissionEntry.findMany({
        where: {
          entryDate: { gte: range.from, lte: range.to },
          ...(visibleCids ? { OR: [{ matchedCid: { in: visibleCids } }, { matchedCid: null }] } : {}),
          ...(parsed.gateway ? { gatewayType: parsed.gateway } : {}),
          ...(parsed.cid ? { matchedCid: parsed.cid } : {}),
          ...((parsed.refCode || parsed.domain) ? {
            offer: {
              ...(parsed.refCode ? { refCode: parsed.refCode } : {}),
              ...(parsed.domain ? { landingDomain: parsed.domain } : {}),
            },
          } : {}),
        },
        select: {
          entryDate: true, gatewayType: true,
          grossAmount: true, currency: true, matchedCid: true,
          offer: { select: { offerName: true, refCode: true, landingDomain: true, affiliateNetwork: true } },
        },
        orderBy: { entryDate: 'desc' },
        take: EXPORT_ROW_HARD_CAP,
      });
      return rows.map((r) => ({
        entryDate: r.entryDate,
        gateway: r.gatewayType ?? '',
        grossAmount: r.grossAmount == null ? '' : Number(r.grossAmount),
        currency: r.currency,
        cid: r.matchedCid ?? '',
        offerName: r.offer?.offerName ?? '',
        refCode: r.offer?.refCode ?? '',
        landingDomain: r.offer?.landingDomain ?? '',
        affiliateNetwork: r.offer?.affiliateNetwork ?? '',
      }));
    }

    case 'total-pay':
    case 'total-ads': {
      const rows = await prisma.googleAdsAccount.findMany({
        where: filter,
        select: {
          cid: true, currency: true,
          paymentsTotalUsd: true, spendTotalUsd: true,
          balanceAmount: true, balanceAmountUsd: true,
          taxAmountUsd: true, feeAmountUsd: true,
          hiddenLimitAmount: true, paymentMethodLast4: true,
          loginEmail: { select: { loginEmail: true } },
          lastPaymentDate: true,
        },
        take: EXPORT_ROW_HARD_CAP,
      });
      return rows.map((r) => ({
        cid: r.cid,
        currency: r.currency ?? '',
        paymentsTotalUsd: r.paymentsTotalUsd == null ? '' : Number(r.paymentsTotalUsd),
        spendTotalUsd: r.spendTotalUsd == null ? '' : Number(r.spendTotalUsd),
        balanceAmount: r.balanceAmount == null ? '' : Number(r.balanceAmount),
        balanceAmountUsd: r.balanceAmountUsd == null ? '' : Number(r.balanceAmountUsd),
        taxAmountUsd: r.taxAmountUsd == null ? '' : Number(r.taxAmountUsd),
        feeAmountUsd: r.feeAmountUsd == null ? '' : Number(r.feeAmountUsd),
        lastPaymentDate: r.lastPaymentDate ?? '',
        loginEmail: r.loginEmail?.loginEmail ?? '',
        paymentMethodLast4: r.paymentMethodLast4 ?? '',
        hiddenLimitAmount: r.hiddenLimitAmount == null ? '' : Number(r.hiddenLimitAmount),
      }));
    }

    case 'expense': {
      const parsed = parseDeepLink('expense', sp);
      const tf = parsed.tf; // TimeframeInput (preset | custom)
      const range = resolveTimeframe(tf);
      const rows = await prisma.expense.findMany({
        where: {
          date: { gte: range.from, lte: range.to },
          ...(activeWs ? { workspaceId: activeWs } : {}),
          ...(parsed.category ? { category: parsed.category } : {}),
        },
        select: {
          date: true, category: true, description: true,
          amount: true, currency: true, amountUsd: true, paidBy: true, note: true,
        },
        orderBy: { amountUsd: 'desc' },
        take: EXPORT_ROW_HARD_CAP,
      });
      return rows.map((r) => ({
        date: r.date,
        category: r.category,
        description: r.description,
        amount: Number(r.amount),
        currency: r.currency,
        amountUsd: r.amountUsd == null ? '' : Number(r.amountUsd),
        paidBy: r.paidBy,
        note: r.note ?? '',
      }));
    }

    case 'top-projects':
    case 'net-profit':
    default: {
      // These tabs mostly show payload aggregates; export snapshots the current
      // scope's per-CID account list as a proxy so users at least get a sheet
      // reflecting their reveal scope.
      const rows = await prisma.googleAdsAccount.findMany({
        where: filter,
        select: {
          cid: true, currency: true,
          spendTotalUsd: true, paymentsTotalUsd: true,
          balanceAmountUsd: true,
        },
        take: EXPORT_ROW_HARD_CAP,
      });
      return rows.map((r) => ({
        cid: r.cid,
        currency: r.currency ?? '',
        spendTotalUsd: r.spendTotalUsd == null ? '' : Number(r.spendTotalUsd),
        paymentsTotalUsd: r.paymentsTotalUsd == null ? '' : Number(r.paymentsTotalUsd),
        balanceAmountUsd: r.balanceAmountUsd == null ? '' : Number(r.balanceAmountUsd),
      }));
    }
  }
}

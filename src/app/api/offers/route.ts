import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasWsRole } from '@/lib/auth';
import { writeWorkspaceId, scopeWorkspaceId } from '@/lib/ws-scope';
import { audit, ipFromRequest } from '@/lib/audit';
import { normalizeDomain } from '@/lib/domain-normalize.mjs';
import { maskOfferForMember } from '@/lib/offers/mask';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// IA/N1a (2026-08-12) — API dự án AffiliateOffer.
//
// GET  /api/offers?tab=research|running|blacklist|all&q=<projectCode|domain>
//      forPicker=1 → dạng gọn cho combobox (V1b: commission/manual nuôi picker)
// POST /api/offers  — create offer (chỉ landingDomain bắt buộc; offerName mặc định = domain)
//
// RBAC-3 default (PLAN-IA §6.2 · chờ Jason chốt): FOUNDER/LEADER cho POST;
// MEMBER GET được nhưng mask cột tiền server-side (maskOfferForMember).

// ─── SHARED ──────────────────────────────────────────────────────────────

function selectFieldsFull() {
  return {
    id: true,
    workspaceId: true,
    offerName: true,
    landingDomain: true,
    refCode: true,
    parentOfferId: true,
    projectCode: true,
    niche: true,
    stage: true,
    regStatus: true,
    status: true,
    trafficMonthly: true,
    commissionPct: true,
    minPay: true,
    payoutAmount: true,
    payoutPct: true,
    payoutTerms: true,
    payoutModel: true,
    affiliateNetwork: true,
    defaultCurrency: true,
    tc1Nqc: true,
    tc2Trend: true,
    tc3Lifetime: true,
    tc4Enterprise: true,
    assignedEmployeeId: true,
    createdById: true,
    searchedAt: true,
    notes: true,
    createdAt: true,
    updatedAt: true,
    _count: { select: { assignedAccounts: true, childOffers: true, commissions: true } },
  } as const;
}

// ─── GET · list ─────────────────────────────────────────────────────────

export async function GET(req: Request) {
  const session = await requireSession();
  const { searchParams } = new URL(req.url);
  const tab = (searchParams.get('tab') || 'all').toLowerCase();
  const q = (searchParams.get('q') || '').trim();
  const forPicker = searchParams.get('forPicker') === '1';

  // Workspace scope: SYSTEM sees active-ws (tạm đơn giản; view-mode=all bổ sung sau).
  // Non-SYSTEM: scopeWorkspaceId + fallback -1 (block) nếu không có active ws.
  const ws = session.isSystem ? undefined : await scopeWorkspaceId(session);
  const wsClause: Record<string, unknown> = ws === undefined
    ? {}
    : { workspaceId: ws === -1 ? -1 : ws };

  // Base filter: hàng CHA (parentOfferId IS NULL) — hàng con là ref, không hiện ở list dự án.
  const parentOnly = { parentOfferId: null };

  // Tab conditions per PLAN-IA §4.1 (SQL đo được).
  // 🟥 3 tab vòng đời lọc `landingDomain <> ''` để loại rác GoAffPro + rác từ
  // commission-import/manual (đang là 2 đường ghi sống). Tab `all` HIỆN chúng
  // + set cờ `hasEmptyDomain: true` để N1b gắn badge (§4.5g).
  const emptyDomainExcluded = { landingDomain: { not: '' } };
  let tabClause: Record<string, unknown> = {};
  if (tab === 'research') {
    // Chưa lên camp: status=ACTIVE + 0 CID gán qua offer HOẶC con của offer
    tabClause = {
      AND: [
        emptyDomainExcluded,
        { status: 'ACTIVE' },
        {
          assignedAccounts: { none: {} },
          childOffers: { none: { assignedAccounts: { some: {} } } },
        },
      ],
    };
  } else if (tab === 'running') {
    // ≥1 CID gán qua offer hoặc offer con
    tabClause = {
      AND: [
        emptyDomainExcluded,
        {
          OR: [
            { assignedAccounts: { some: {} } },
            { childOffers: { some: { assignedAccounts: { some: {} } } } },
          ],
        },
      ],
    };
  } else if (tab === 'blacklist') {
    // N4a sẽ thêm status='BLACKLISTED'. Hiện chưa có value đó ⇒ 0 rows (đúng).
    tabClause = { AND: [emptyDomainExcluded, { status: 'BLACKLISTED' }] };
  }
  // 'all' hoặc unknown ⇒ không lọc thêm (bao gồm landingDomain='').

  const qClause = q
    ? {
        OR: [
          { projectCode: { contains: q } },
          { landingDomain: { contains: q.toLowerCase() } },
          { offerName: { contains: q } },
        ],
      }
    : {};

  const where = {
    AND: [wsClause, parentOnly, tabClause, qClause].filter((c) => Object.keys(c).length > 0),
  };

  // Picker mode: gọn 3 field, không mask (mọi vai trò cần chọn offer khi nhập commission).
  if (forPicker) {
    const items = await prisma.affiliateOffer.findMany({
      where,
      select: { id: true, offerName: true, landingDomain: true },
      orderBy: { offerName: 'asc' },
      take: 500,
    });
    return NextResponse.json({ ok: true, items });
  }

  const rows = await prisma.affiliateOffer.findMany({
    where,
    select: selectFieldsFull(),
    orderBy: { updatedAt: 'desc' },
    take: 500,
  });

  // Mask MEMBER (server-side) — showMoney = true khi FOUNDER/LEADER trở lên.
  const showMoney = await hasWsRole(session, 'LEADER');
  const items = rows.map((r) => ({
    ...maskOfferForMember(r, showMoney),
    // Cờ 'hasEmptyDomain' — client UI (N1b) gắn badge "thiếu domain" ở tab 'all'.
    hasEmptyDomain: r.landingDomain === '',
  }));

  return NextResponse.json({ ok: true, tab, count: items.length, items });
}

// ─── POST · create ──────────────────────────────────────────────────────

export async function POST(req: Request) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'LEADER')) {
    return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ ok: false, error: 'invalid-json' }, { status: 400 });
  }
  const rawDomain = (body as { landingDomain?: unknown }).landingDomain;
  const rawName = (body as { offerName?: unknown }).offerName;

  const landingDomain = normalizeDomain(rawDomain);
  if (!landingDomain) {
    return NextResponse.json({ ok: false, error: 'missing-landingDomain' }, { status: 400 });
  }
  const offerName = typeof rawName === 'string' && rawName.trim().length > 0
    ? rawName.trim().slice(0, 255)
    : landingDomain;

  const workspaceId = await writeWorkspaceId(session);

  try {
    const created = await prisma.affiliateOffer.create({
      data: {
        workspaceId,
        offerName,
        landingDomain,
        refCode: null,
        parentOfferId: null,
        status: 'ACTIVE',
        payoutModel: 'CPA',
        defaultCurrency: 'USD',
        searchedAt: new Date(),
        createdById: session.sub,
      },
      select: selectFieldsFull(),
    });
    await audit(session, {
      action: 'OFFER.CREATE',
      target: 'offer',
      targetId: created.id,
      meta: { landingDomain, offerName },
      ip: ipFromRequest(req),
    });
    return NextResponse.json({ ok: true, offer: created }, { status: 201 });
  } catch (err) {
    // 🟥 P2002 detection — partial unique KHÔNG khai trong schema.prisma
    // (Prisma không hỗ trợ partial/expression unique). Prisma ném
    // PrismaClientKnownRequestError với code='P2002' nhưng meta.target CÓ THỂ RỖNG.
    // ⇒ Bắt bất kỳ P2002 nào TRONG lúc create → tra hàng cha trùng theo
    //    (workspaceId, LOWER(landingDomain)) → trả 409 kèm tên người đã tạo trước
    //    (D7 UX yêu cầu).
    const isP2002 = err instanceof Error
      && 'code' in err && (err as { code?: unknown }).code === 'P2002';
    if (isP2002) {
      const existing = await prisma.affiliateOffer.findFirst({
        where: {
          workspaceId,
          landingDomain,
          parentOfferId: null,
        },
        select: {
          id: true,
          offerName: true,
          createdById: true,
          createdAt: true,
        },
      });
      let priorName = 'không xác định';
      if (existing?.createdById) {
        const creator = await prisma.user.findUnique({
          where: { id: existing.createdById },
          select: { name: true, email: true },
        });
        priorName = creator?.name || creator?.email || `user#${existing.createdById}`;
      }
      const priorDate = existing?.createdAt
        ? existing.createdAt.toISOString().slice(0, 10)
        : '—';
      return NextResponse.json(
        {
          ok: false,
          error: 'duplicate-domain',
          message: `Dự án đã có — ${existing?.offerName ?? landingDomain} · người nhập ${priorName} ngày ${priorDate}`,
          existingId: existing?.id ?? null,
        },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { ok: false, error: String((err as Error).message) },
      { status: 500 },
    );
  }
}

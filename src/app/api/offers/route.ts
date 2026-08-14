import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasWsRole } from '@/lib/auth';
import { writeWorkspaceId } from '@/lib/ws-scope';
import { audit, ipFromRequest } from '@/lib/audit';
import { normalizeDomain } from '@/lib/domain-normalize.mjs';
import { listOffers, type OfferTab, OFFER_SELECT_FULL } from '@/lib/offers/list';
import { scopeWorkspaceId } from '@/lib/ws-scope';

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

// ─── GET · list ─────────────────────────────────────────────────────────
//
// 🟥 Logic list đã tách sang `src/lib/offers/list.ts` (IA/N1b-1) để RSC
// `/affiliate-offers/page.tsx` gọi trực tiếp cùng nguồn — luật mẹ second-copy.
// KT/K2b (2026-08-14) — đổi tên route sang /affiliate-offers (D64).

export async function GET(req: Request) {
  const session = await requireSession();
  const { searchParams } = new URL(req.url);
  const tab = (searchParams.get('tab') || 'all').toLowerCase() as OfferTab;
  const q = (searchParams.get('q') || '').trim();
  const forPicker = searchParams.get('forPicker') === '1';

  // Picker mode: gọn 3 field cho combobox (không mask — mọi vai trò cần chọn
  // offer khi nhập commission). Không chia sẻ logic với listOffers vì shape
  // khác + không cần 4 tab.
  if (forPicker) {
    const ws = session.isSystem ? undefined : await scopeWorkspaceId(session);
    const wsClause: Record<string, unknown> = ws === undefined
      ? {}
      : { workspaceId: ws === -1 ? -1 : ws };
    const items = await prisma.affiliateOffer.findMany({
      where: { AND: [wsClause, { parentOfferId: null }] },
      select: { id: true, offerName: true, landingDomain: true },
      orderBy: { offerName: 'asc' },
      take: 500,
    });
    return NextResponse.json({ ok: true, items });
  }

  const { items } = await listOffers(session, { tab, q });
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
      select: OFFER_SELECT_FULL,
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

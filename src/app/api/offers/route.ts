import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasWsRole } from '@/lib/auth';
import { writeWorkspaceId } from '@/lib/ws-scope';
import { audit, ipFromRequest } from '@/lib/audit';
import { normalizeDomain } from '@/lib/domain-normalize.mjs';
import { listOffers, type OfferTab, OFFER_SELECT_FULL } from '@/lib/offers/list';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { validateProjectCode } from '@/lib/offers/project-code-rules.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// IA/N1a (2026-08-12) — API dự án AffiliateOffer.
// KT/K7d (2026-08-17 · D112) — POST nhận thêm `projectCode` (optional) validate
// qua hàm thuần `project-code-rules.mjs` (RULE-3, chung với V3 code-check).
//
// GET  /api/offers?tab=research|running|blacklist|all&q=<projectCode|domain>
//      forPicker=1 → dạng gọn cho combobox (V1b: commission/manual nuôi picker)
// POST /api/offers  — create offer (landingDomain bắt buộc; offerName mặc định
//      = domain; projectCode optional — nếu có phải qua 3 luật D112)
//
// RBAC-3 default (PLAN-IA §6.2 · chờ Jason chốt): FOUNDER/LEADER cho POST;
// STAFF GET được nhưng mask cột tiền server-side (maskOfferForMember).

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
  const rawCode = (body as { projectCode?: unknown }).projectCode;

  const landingDomain = normalizeDomain(rawDomain);
  if (!landingDomain) {
    return NextResponse.json({ ok: false, error: 'missing-landingDomain' }, { status: 400 });
  }
  const offerName = typeof rawName === 'string' && rawName.trim().length > 0
    ? rawName.trim().slice(0, 255)
    : landingDomain;

  const workspaceId = await writeWorkspaceId(session);

  // K7d · V5 (2026-08-17 · D112): projectCode optional; nếu có, validate qua
  // HÀM THUẦN project-code-rules.mjs (RULE-3 · dùng chung với V3 code-check).
  // Bỏ trống ⇒ tạo với projectCode=null (như hành vi cũ). Có mà lệch luật ⇒
  // 400 (format) hoặc 409 (duplicate/family_hijack) trước khi động vào DB.
  const rawCodeStr = typeof rawCode === 'string' ? rawCode.trim() : '';
  let normalizedCode: string | null = null;
  if (rawCodeStr.length > 0) {
    const existingRows = await prisma.affiliateOffer.findMany({
      where: { workspaceId, projectCode: { not: null } },
      select: { projectCode: true, offerName: true, id: true },
    });
    const existingCodes: string[] = [];
    for (const r of existingRows) {
      if (typeof r.projectCode === 'string' && r.projectCode.length > 0) {
        existingCodes.push(r.projectCode);
      }
    }
    const v = validateProjectCode(rawCodeStr, { existingCodes });
    if (!v.ok) {
      let conflictName: string | undefined;
      if ('conflict' in v && v.conflict) {
        const upper = v.conflict.toUpperCase();
        const conflictOffer = existingRows.find(
          (r) => (r.projectCode ?? '').toUpperCase() === upper,
        );
        conflictName = conflictOffer?.offerName;
      }
      return NextResponse.json(
        {
          ok: false,
          error: v.reason === 'format' ? 'invalid-projectCode' : 'duplicate-projectCode',
          reason: v.reason,
          conflict: 'conflict' in v ? v.conflict : undefined,
          conflictName,
        },
        { status: v.reason === 'format' ? 400 : 409 },
      );
    }
    normalizedCode = rawCodeStr.toUpperCase();
  }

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
        projectCode: normalizedCode,
      },
      select: OFFER_SELECT_FULL,
    });
    await audit(session, {
      action: 'OFFER.CREATE',
      target: 'offer',
      targetId: created.id,
      meta: { landingDomain, offerName, projectCode: normalizedCode },
      ip: ipFromRequest(req),
    });
    return NextResponse.json({ ok: true, offer: created }, { status: 201 });
  } catch (err) {
    // 🟥 P2002 detection — cả partial unique landingDomain (cockpit_a_project_schema)
    // lẫn partial unique projectCode (K7e · 20260817010000). Cả 2 đều là raw SQL
    // (Prisma không hỗ trợ partial/expression unique) — `meta.target` là tên index
    // hoặc CÓ THỂ RỖNG.
    //
    // Chiến lược phân biệt:
    //   1. Nếu client có gửi projectCode → tra UPPER match trong workspace trước;
    //      trúng ⇒ 409 duplicate-projectCode.
    //   2. Còn lại là landingDomain (partial unique cũ) ⇒ 409 duplicate-domain.
    // (Không dựa vào `meta.target` vì Prisma raw partial unique không đảm bảo
    //  trả tên index — chỉ dùng làm hint khi có.)
    const isP2002 = err instanceof Error
      && 'code' in err && (err as { code?: unknown }).code === 'P2002';
    if (isP2002) {
      // Nhánh (1): trùng projectCode (chỉ tra khi client gửi code)
      if (normalizedCode) {
        const codeConflict = await prisma.affiliateOffer.findFirst({
          where: {
            workspaceId,
            projectCode: { equals: normalizedCode, mode: 'insensitive' },
          },
          select: { id: true, offerName: true, projectCode: true },
        });
        if (codeConflict) {
          return NextResponse.json(
            {
              ok: false,
              error: 'duplicate-projectCode',
              reason: 'duplicate',
              conflict: codeConflict.projectCode,
              conflictName: codeConflict.offerName,
              existingId: codeConflict.id,
            },
            { status: 409 },
          );
        }
      }
      // Nhánh (2): trùng landingDomain (hành vi cũ)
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

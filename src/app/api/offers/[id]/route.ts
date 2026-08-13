import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasWsRole } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { visibleEmployeesFilter } from '@/lib/access';
import { audit, ipFromRequest } from '@/lib/audit';
import {
  isOfferStatus,
  BLACKLIST_REASON_MIN_LEN,
  BLACKLIST_REASON_MAX_LEN,
} from '@/lib/offers/constants';
import { dispatchAlertTelegram } from '@/lib/telegram';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// IA/N1a (2026-08-12) — PATCH metadata offer (nhóm "tay thuần" PLAN-IA §4.2)
// + assignedEmployeeId (validate visible per api/accounts/[cid]:17-27 pattern)
// + status (validate ∈ OFFER_STATUSES).
//
// 🟥 `projectCode` SET-ONCE (PLAN-IA §4.5): chỉ ghi khi cột đang NULL. Đã có
// giá trị ⇒ 409 (người dùng không được đổi mã sau khi tạo).
// 🟥 KHÔNG PATCH: refCode, parentOfferId, landingDomain, workspaceId — các
// field ràng buộc unique/relationship, sửa cần luồng riêng.

const EDITABLE_TAY_THUAN = [
  'offerName',
  'niche',
  'stage',
  'regStatus',
  'tc1Nqc',
  'tc2Trend',
  'tc3Lifetime',
  'tc4Enterprise',
  'notes',
  'payoutTerms',
  'payoutModel',
  'affiliateNetwork',
  'defaultCurrency',
] as const;

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'LEADER')) {
    return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  }
  const { id } = await params;
  const offerId = Number(id);
  if (!Number.isFinite(offerId) || offerId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-id' }, { status: 400 });
  }

  // Visibility: offer phải thuộc workspace hiện tại (SYSTEM bypass).
  const ws = session.isSystem ? undefined : await scopeWorkspaceId(session);
  const wsClause = ws === undefined
    ? {}
    : { workspaceId: ws === -1 ? -1 : ws };
  const existing = await prisma.affiliateOffer.findFirst({
    where: { AND: [{ id: offerId }, wsClause] },
    select: {
      id: true,
      workspaceId: true,
      projectCode: true,
      offerName: true,
      landingDomain: true,
      status: true,
      notes: true,
    },
  });
  if (!existing) {
    return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ ok: false, error: 'invalid-json' }, { status: 400 });
  }
  const data: Record<string, unknown> = {};

  for (const k of EDITABLE_TAY_THUAN) {
    if ((body as Record<string, unknown>)[k] !== undefined) {
      data[k] = (body as Record<string, unknown>)[k];
    }
  }

  // 🟥 projectCode SET-ONCE — chỉ ghi khi existing.projectCode == null.
  if ((body as { projectCode?: unknown }).projectCode !== undefined) {
    const raw = (body as { projectCode?: unknown }).projectCode;
    const val = raw == null ? null : String(raw).trim().slice(0, 8);
    if (existing.projectCode != null && val !== existing.projectCode) {
      return NextResponse.json(
        { ok: false, error: 'project-code-locked', message: 'Mã dự án cố định sau khi tạo' },
        { status: 409 },
      );
    }
    if (existing.projectCode == null) data.projectCode = val;
  }

  // assignedEmployeeId — pattern api/accounts/[cid]:17-27 (visible-in-ws).
  if ((body as { assignedEmployeeId?: unknown }).assignedEmployeeId !== undefined) {
    const raw = (body as { assignedEmployeeId?: unknown }).assignedEmployeeId;
    if (raw === null) {
      data.assignedEmployeeId = null;
    } else {
      const empFilter = await visibleEmployeesFilter(session);
      const emp = await prisma.employee.findFirst({
        where: { AND: [{ id: Number(raw) }, empFilter] },
        select: { id: true },
      });
      if (!emp) {
        return NextResponse.json(
          { ok: false, error: 'employee-not-visible' },
          { status: 400 },
        );
      }
      data.assignedEmployeeId = emp.id;
    }
  }

  // status — validate ∈ OFFER_STATUSES. IA/N4a: 'BLACKLISTED' yêu cầu `reason`
  // (min 3 · max 200 ký tự). Reason ghép vào `notes` có timestamp — không cột
  // mới (spec §6 V1). Un-blacklist KHÔNG yêu cầu reason.
  let blacklistTransition: { reason: string } | null = null;
  if ((body as { status?: unknown }).status !== undefined) {
    const raw = (body as { status?: unknown }).status;
    if (!isOfferStatus(raw)) {
      return NextResponse.json(
        { ok: false, error: 'invalid-status' },
        { status: 400 },
      );
    }
    const goingToBlacklist = raw === 'BLACKLISTED' && existing.status !== 'BLACKLISTED';
    if (goingToBlacklist) {
      const rawReason = (body as { reason?: unknown }).reason;
      const reason = typeof rawReason === 'string' ? rawReason.trim() : '';
      if (reason.length < BLACKLIST_REASON_MIN_LEN || reason.length > BLACKLIST_REASON_MAX_LEN) {
        return NextResponse.json(
          { ok: false, error: 'blacklist-reason-required', message: `Cần lý do ${BLACKLIST_REASON_MIN_LEN}-${BLACKLIST_REASON_MAX_LEN} ký tự` },
          { status: 400 },
        );
      }
      blacklistTransition = { reason };
      // Ghép reason vào notes có timestamp — pattern append, KHÔNG đè.
      const stamp = new Date().toISOString().slice(0, 10);
      const line = `[${stamp}] BLACKLIST: ${reason}`;
      data.notes = existing.notes ? `${existing.notes}\n${line}` : line;
    }
    data.status = raw;
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ ok: false, error: 'no-change' }, { status: 400 });
  }

  try {
    const updated = await prisma.affiliateOffer.update({
      where: { id: offerId },
      data,
    });
    await audit(session, {
      action: 'OFFER.UPDATE',
      target: 'offer',
      targetId: updated.id,
      meta: { changed: Object.keys(data), ...(blacklistTransition ? { blacklistReason: blacklistTransition.reason } : {}) },
      ip: ipFromRequest(req),
    });

    // IA/N4a V4 · Alert khi chuyển sang BLACKLISTED — kênh business DEFAULT
    // (KHÔNG SECURITY: kênh SECURITY dành cho tripwire access probe, xem
    // memory project_access_tripwire_shipped). Không throw nếu Telegram fail.
    if (blacklistTransition) {
      dispatchAlertTelegram({
        type: 'OFFER.BLACKLISTED',
        severity: 'HIGH',
        title: `Offer blacklisted [workspace #${existing.workspaceId}]`,
        message: `${existing.offerName || `#${existing.id}`}${existing.landingDomain ? ` · ${existing.landingDomain}` : ''}\nLý do: ${blacklistTransition.reason}`,
      }).catch(() => { /* Telegram failure không chặn PATCH — audit đã ghi */ });
    }

    return NextResponse.json({ ok: true, offer: updated });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: String((err as Error).message) },
      { status: 400 },
    );
  }
}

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
import { Encryptor } from '@/lib/context-library/encryptor';
import { parentKindOf } from '@/lib/taxonomy/catalog-rules.mjs';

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

// K7b (2026-08-17): tc1..tc4 bỏ (D79) — tiêu chí động qua bảng nối
// AffiliateOfferCriterion (V3, đường ghi riêng, KHÔNG qua PATCH này).
// Thêm 12 cột mới của K7b V1+V4. `regPasswordEnc` KHÔNG nằm trong danh sách
// này — có đường ghi riêng ở V4 (encrypt server-side qua Encryptor + gác FOUNDER+).
const EDITABLE_TAY_THUAN = [
  'offerName',
  'niche',
  'stage',
  'regStatus',
  'notes',
  'payoutTerms',
  'payoutModel',
  'affiliateNetwork',
  'defaultCurrency',
  // K7b V1 · 6 cột hồ sơ
  'startedAt',
  'stoppedAt',
  'ppcStatus',
  'nicheMajor',
  'supportEmail',
  'rating',
  // K7b V4 · 5 cột tài khoản (mật khẩu ở đường ghi riêng)
  'regEmail',
  'kycName',
  'walletType',
  'walletAddress',
  'registeredAt',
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
      const raw = (body as Record<string, unknown>)[k];
      // Chuẩn hoá date-only string → Date cho các cột DateTime? (Prisma yêu cầu Date object).
      if ((k === 'startedAt' || k === 'stoppedAt' || k === 'registeredAt') && typeof raw === 'string' && raw.length > 0) {
        data[k] = new Date(raw);
      } else if (k === 'rating' && typeof raw === 'string' && raw !== '') {
        data[k] = Number(raw);
      } else {
        data[k] = raw;
      }
    }
  }

  // 🟥 V2 · IMPORT parentKindOf từ catalog-rules.mjs (RULE-3 · cấm khai lại luật cha-con).
  // Đổi `niche` mà nhánh không khớp `nicheMajor` ⇒ TỪ CHỐI (giữ nhất quán 2 bậc ở TẦNG GHI).
  // Đổi `nicheMajor` mà `niche` cũ không thuộc nhánh mới ⇒ tự trống `niche`.
  const nichePatch = data.niche !== undefined;
  const nicheMajorPatch = data.nicheMajor !== undefined;
  if (nichePatch || nicheMajorPatch) {
    if (parentKindOf('NICHE_MINOR') !== 'NICHE_MAJOR') {
      // Luật cha đổi ⇒ vỡ giả định code này. Không bao giờ xảy ra nhưng fail-fast.
      return NextResponse.json({ ok: false, error: 'parent-kind-drift' }, { status: 500 });
    }
    // Đầy đủ đọc từ existing (Prisma select ở đầu handler không có 2 cột này).
    const existingBranches = await prisma.affiliateOffer.findUnique({
      where: { id: offerId },
      select: { nicheMajor: true, niche: true },
    });
    const nextNicheMajor = nicheMajorPatch ? (data.nicheMajor as string | null) : existingBranches?.nicheMajor ?? null;
    const nextNiche = nichePatch ? (data.niche as string | null) : existingBranches?.niche ?? null;
    if (nextNiche != null && nextNiche !== '') {
      if (nextNicheMajor == null) {
        return NextResponse.json({ ok: false, error: 'niche-without-major', message: 'Không thể đặt Ngách nhỏ khi Ngách lớn trống' }, { status: 400 });
      }
      // Kiểm nextNiche thuộc nextNicheMajor
      const tx = await prisma.taxonomy.findFirst({
        where: { kind: 'NICHE_MINOR', value: nextNiche, parentValue: nextNicheMajor, active: true, workspaceId: null },
        select: { id: true },
      });
      if (!tx) {
        return NextResponse.json({ ok: false, error: 'niche-not-in-branch', message: `Ngách nhỏ '${nextNiche}' không thuộc nhánh '${nextNicheMajor}'` }, { status: 400 });
      }
    }
    // Đổi nicheMajor mà quên trống niche cũ ⇒ tự trống ở server (giữ nhất quán).
    if (nicheMajorPatch && !nichePatch && existingBranches?.niche) {
      const stillValid = nextNicheMajor
        ? await prisma.taxonomy.findFirst({
            where: { kind: 'NICHE_MINOR', value: existingBranches.niche, parentValue: nextNicheMajor, active: true, workspaceId: null },
            select: { id: true },
          })
        : null;
      if (!stillValid) data.niche = null;
    }
  }

  // 🟥 V4 · MẬT KHẨU AFFILIATE (D51 · D104 · L21) — encrypt SERVER, KHÔNG log bản rõ.
  // `regPassword` không nằm trong EDITABLE_TAY_THUAN vì cần transform. Empty string ⇒
  // rõ ý "xoá mật khẩu" nhưng để tránh tai nạn, YÊU CẦU LEADER truyền chuỗi có nội dung
  // (xoá dùng đường riêng nếu cần sau này).
  if ((body as { regPassword?: unknown }).regPassword !== undefined) {
    const raw = (body as { regPassword?: unknown }).regPassword;
    if (typeof raw !== 'string' || raw.length === 0) {
      return NextResponse.json({ ok: false, error: 'invalid-password' }, { status: 400 });
    }
    try {
      // Encryptor tự throw khi thiếu LP_AI_KEY_ENC_SECRET (bài học L21).
      data.regPasswordEnc = Encryptor.encrypt('aes-256-gcm', raw);
    } catch (err) {
      return NextResponse.json(
        { ok: false, error: 'encrypt-failed', message: String((err as Error).message) },
        { status: 500 },
      );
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

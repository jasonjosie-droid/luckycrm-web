import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasWsRole } from '@/lib/auth';
import { visibleAccountsFilter, visibleEmployeesFilter } from '@/lib/access';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { audit, ipFromRequest } from '@/lib/audit';
import { computeAccountStatus } from '@/lib/cid';

export const runtime = 'nodejs';

// IA/N0 (2026-08-12): assign-project action removed with the Project model.
// K5b · V0 (D127a·c · 17/08): thêm `assign-account-type` — FOUNDER+ chỉ định
// Loại TK (Invoice · Ngưỡng · Thường · MCC · …) cho từng CID để rateOfMonth
// khoá đúng nhóm giá vốn. Giá trị đọc từ Taxonomy(ACCOUNT_TYPE) MỞ, cấm hằng.
const ACTIONS = ['assign-employee', 'set-note', 'recompute-status', 'delete', 'assign-account-type'] as const;
type Action = typeof ACTIONS[number];

export async function POST(req: Request) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'STAFF')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const { cids, action, value } = body as { cids?: string[]; action?: Action; value?: unknown };
  if (!Array.isArray(cids) || cids.length === 0) return NextResponse.json({ ok: false, error: 'no-cids' }, { status: 400 });
  if (!action || !ACTIONS.includes(action)) return NextResponse.json({ ok: false, error: 'bad-action' }, { status: 400 });
  if (action === 'delete' && !await hasWsRole(session, 'LEADER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  // K5b · V0 · Gán Loại TK định nghĩa lại cách quy đổi tiền của cả tháng
  // (khoá gộp giá vốn · rate.ts:65+) ⇒ cùng bậc D40/D85. Gác Ở MÁY CHỦ (M3b).
  if (action === 'assign-account-type' && !await hasWsRole(session, 'FOUNDER')) {
    return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  }

  const baseWhere = await visibleAccountsFilter(session);
  const visibleCids = await prisma.googleAdsAccount.findMany({
    where: { AND: [baseWhere, { cid: { in: cids } }] },
    select: { id: true, cid: true },
  });
  const allowedCids = visibleCids.map((a) => a.cid);
  const skipped = cids.filter((c) => !allowedCids.includes(c));
  if (allowedCids.length === 0) return NextResponse.json({ ok: false, error: 'no-visible-cids', skipped }, { status: 403 });

  let affected = 0;
  if (action === 'assign-employee') {
    const assignedEmployeeId = value === null ? null : Number(value);
    // audit-wave-1 F-10: verify target employee belongs to caller's workspace.
    if (assignedEmployeeId !== null) {
      const empFilter = await visibleEmployeesFilter(session);
      const emp = await prisma.employee.findFirst({ where: { AND: [{ id: assignedEmployeeId }, empFilter] }, select: { id: true } });
      if (!emp) return NextResponse.json({ ok: false, error: 'employee-not-visible' }, { status: 400 });
    }
    affected = (await prisma.googleAdsAccount.updateMany({ where: { cid: { in: allowedCids } }, data: { assignedEmployeeId } })).count;
  } else if (action === 'set-note') {
    const note = value == null ? null : String(value);
    affected = (await prisma.googleAdsAccount.updateMany({ where: { cid: { in: allowedCids } }, data: { note } })).count;
  } else if (action === 'recompute-status') {
    // FIX-C2 (2026-08-06 · post-review khối C): dùng CHUNG computeAccountStatus
    // với sync-upsert. Trước đây có bản chép tay ở đây — B2 chỉ thêm CANCELLED
    // vào 2 bản, C9 chỉ sửa cid.ts ⇒ bản chép tay THIẾU nhánh DEACTIVE ⇒ bấm
    // "Recompute status" trên 35 DEACTIVE prod vẫn ra 'OK'. Duplicate logic
    // KHÔNG được để tồn tại — mỗi lần CANON đổi thì có 1 nhánh bị bỏ sót.
    const accounts = await prisma.googleAdsAccount.findMany({
      where: { cid: { in: allowedCids } },
      select: {
        id: true, status: true, paymentStatus: true,
        billingRemainingDays: true, lastSyncAt: true,
      },
    });
    for (const a of accounts) {
      const computed = computeAccountStatus(a);
      await prisma.googleAdsAccount.update({ where: { id: a.id }, data: { computedStatus: computed } });
      affected++;
    }
  } else if (action === 'delete') {
    affected = (await prisma.googleAdsAccount.deleteMany({ where: { cid: { in: allowedCids } } })).count;
  } else if (action === 'assign-account-type') {
    // K5b · V0 · Validate qua Taxonomy MỞ (D90). value=null ⇒ bỏ gán. Value chuỗi
    // phải tồn tại + active trong (workspaceId GLOBAL) HOẶC (workspaceId của caller).
    // CẤM hằng union — sai giá trị ⇒ 400, cấm silent-accept.
    const nextType = value === null ? null : (typeof value === 'string' ? value.trim() : '');
    if (nextType === '') return NextResponse.json({ ok: false, error: 'bad-account-type' }, { status: 400 });
    if (nextType != null) {
      const ws = await scopeWorkspaceId(session);
      const tax = await prisma.taxonomy.findFirst({
        where: {
          kind: 'ACCOUNT_TYPE',
          value: nextType,
          active: true,
          OR: [{ workspaceId: null }, ...(ws != null ? [{ workspaceId: ws }] : [])],
        },
        select: { id: true },
      });
      if (!tax) return NextResponse.json({ ok: false, error: 'account-type-not-in-taxonomy' }, { status: 400 });
    }
    affected = (await prisma.googleAdsAccount.updateMany({
      where: { cid: { in: allowedCids } },
      data: { accountType: nextType },
    })).count;
  }

  await audit(session, { action: 'ACCOUNT.BULK_' + action.toUpperCase().replace(/-/g, '_'), meta: { count: affected, action, value, skipped: skipped.length }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, affected, skipped });
}

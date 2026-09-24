import { NextResponse } from 'next/server';
import { checkApiRole } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { prisma } from '@/lib/db';
import { audit, ipFromRequest } from '@/lib/audit';
import { emitActivity } from '@/lib/activity/emit'; // K3a-ACT-CORE · D308 (2026-08-29)

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// POST /api/commission/edit-sale
// K3b V7b · D91 · Cửa SỬA riêng cho dòng đã bán.
//
// Body JSON:
//   { entryId: number, soldAt: 'YYYY-MM-DD', saleRateVnd: number, confirmRate: number }
//
// Ma sát nhiều bước (V7c ở UI + double-check server):
//   - Server yêu cầu `confirmRate === saleRateVnd` (client bắt gõ lại tỷ giá mới,
//     KHÔNG phải bấm OK lần hai).
//   - Đường sửa RIÊNG, per-dòng (không dùng chung bulk-sell).
//   - FOUNDER+ ở máy chủ (D85).
//
// Điều kiện:
//   - Dòng phải `soldAt != null` — nếu chưa bán, dùng /api/commission/bulk-sell.
//     (Ngăn nhầm "sửa" thành "bán lần đầu" ở đường có ma sát cao — bán lần đầu
//     có UI riêng gọn hơn.)
//
// V7d · Audit trong CÙNG $transaction — sửa được mà mất dấu là tệ hơn không cho sửa.
// action='COMMISSION.SALE.EDIT', target='CommissionEntry', targetId=entryId,
// meta={ oldSaleRateVnd, newSaleRateVnd, oldSoldAt, newSoldAt }.
//
// Block 3 (D466): the former D61 landmine here — `audit()` routing this
// COMMISSION.SALE.EDIT trail to the hidden SystemAuditLog when the session was
// elevated — is gone. audit() now writes the single `AuditLog`, so the edit trail
// is FOUNDER-visible like every other audit row.
export async function POST(req: Request) {
  const s = await checkApiRole('FOUNDER');
  if (s instanceof Response) return s;

  const body = await req.json().catch(() => null) as {
    entryId?: number;
    soldAt?: string;
    saleRateVnd?: number;
    confirmRate?: number;
  } | null;
  if (!body) return NextResponse.json({ ok: false, error: 'invalid-json' }, { status: 400 });

  const entryId = Number(body.entryId);
  if (!Number.isInteger(entryId) || entryId <= 0) {
    return NextResponse.json({ ok: false, error: 'invalid-entryId' }, { status: 400 });
  }
  const soldAt = String(body.soldAt || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(soldAt)) {
    return NextResponse.json({ ok: false, error: 'soldAt must be YYYY-MM-DD' }, { status: 400 });
  }
  const newRate = Number(body.saleRateVnd);
  if (!Number.isFinite(newRate) || newRate <= 0) {
    return NextResponse.json({ ok: false, error: 'invalid-saleRateVnd (positive number)' }, { status: 400 });
  }
  // V7c · Ma sát: server đòi confirmRate KHỚP saleRateVnd (client phải gõ lại, không OK-lần-hai).
  const confirmRate = Number(body.confirmRate);
  if (!Number.isFinite(confirmRate) || confirmRate !== newRate) {
    return NextResponse.json({
      ok: false,
      error: 'confirmRate-mismatch (V7c · phải gõ lại tỷ giá mới đúng bằng saleRateVnd)',
    }, { status: 400 });
  }

  const wsId = await scopeWorkspaceId(s);
  const wsWhere = wsId === undefined ? {} : { workspaceId: wsId };

  const row = await prisma.commissionEntry.findFirst({
    where: { id: entryId, ...wsWhere },
    select: { id: true, soldAt: true, saleRateVnd: true, currencyId: true, workspaceId: true },
  });
  if (!row) {
    return NextResponse.json({ ok: false, error: 'entry-not-visible' }, { status: 403 });
  }
  if (row.soldAt == null || row.saleRateVnd == null) {
    return NextResponse.json({
      ok: false,
      error: 'entry-not-sold-yet (dùng /api/commission/bulk-sell để bán lần đầu · D91)',
    }, { status: 400 });
  }

  const oldRate = Number(row.saleRateVnd);
  const oldSoldAt = row.soldAt as Date;
  const newSoldAt = new Date(soldAt);
  // Không sửa gì thật ⇒ 200 no-op (không audit spam).
  if (oldRate === newRate && oldSoldAt.getTime() === newSoldAt.getTime()) {
    return NextResponse.json({ ok: true, noop: true });
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.commissionEntry.update({
        where: { id: entryId },
        data: {
          saleRateVnd: newRate,
          soldAt: newSoldAt,
        },
      });
      await audit(
        s,
        {
          action: 'COMMISSION.SALE.EDIT',
          target: 'CommissionEntry',
          targetId: entryId,
          meta: {
            oldSaleRateVnd: oldRate,
            newSaleRateVnd: newRate,
            oldSoldAt: oldSoldAt.toISOString(),
            newSoldAt: newSoldAt.toISOString(),
            currencyId: row.currencyId,
            workspaceId: row.workspaceId,
          },
          ip: ipFromRequest(req),
        },
        tx,
      );
    });
    // K3a-ACT-CORE · D308 — actorUserId từ session.sub (D308 GUARD b) · ws từ
    // row.workspaceId (đã visible-scope pass ở findFirst trên · không từ payload).
    // CommissionEntry.workspaceId là Int? nullable — skip emit khi null (row cũ
    // legacy chưa tag ws). RULE-2 cấm ghi ActivityEvent thiếu ws.
    if (row.workspaceId != null) {
      try {
        await emitActivity(s, {
          workspaceId: row.workspaceId,
          kind: 'COMMISSION_ENTRY_EDIT',
          targetKind: 'commission',
          targetRef: String(entryId),
          payload: { oldSaleRateVnd: oldRate, newSaleRateVnd: newRate },
        });
      } catch { /* non-fatal */ }
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({
      ok: false,
      error: String((err as Error).message),
    }, { status: 500 });
  }
}

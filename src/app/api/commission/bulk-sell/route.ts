import { NextResponse } from 'next/server';
import { checkApiRole } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// POST /api/commission/bulk-sell
// K3b V3 · Tick N dòng CÙNG MỘT ĐƠN VỊ → điền một lượt ngày bán + tỷ giá.
//
// Body JSON:
//   { entryIds: number[], soldAt: 'YYYY-MM-DD', saleRateVnd: number }
//
// Quyền: FOUNDER+ (D85 · gác ở MÁY CHỦ qua checkApiRole; `rbac-gate` là page-level).
//   Cao hơn hàng xóm cùng trang (nhập hoa hồng tay = LEADER+, /api/commission/manual):
//   nhập hoa hồng là ghi số lượng · đặt tỷ giá bán là định giá doanh thu VNĐ chảy
//   thẳng vào chia lãi (D38 · D72).
//
// 🟥 Ràng buộc E9 · Ở MÁY CHỦ (không chỉ ở giao diện):
//   Mỗi lần tick chỉ nhận các dòng CÙNG MỘT `currencyId`. Gom USD với EUR vào một
//   tỷ giá là bịa ra một giá chưa từng tồn tại — sheet không hề trộn (SHEET §3 khối A).
//
// D79 (chưa golive): dòng có `currencyId=NULL` legacy (nhập trước K3b) — TỪ CHỐI,
// yêu cầu Jason gán đơn vị trước qua flow nhập lại (nếu cần).
//
// $transaction: `updateMany` một phát; hoặc từng dòng nếu cần audit chi tiết.
// Chọn updateMany vì cùng một saleRateVnd + soldAt cho cả lô.
export async function POST(req: Request) {
  const s = await checkApiRole('FOUNDER');
  if (s instanceof Response) return s;

  const body = await req.json().catch(() => null) as {
    entryIds?: number[];
    soldAt?: string;
    saleRateVnd?: number;
  } | null;
  if (!body) return NextResponse.json({ ok: false, error: 'invalid-json' }, { status: 400 });

  const entryIds = Array.isArray(body.entryIds)
    ? body.entryIds.filter((x) => Number.isInteger(x) && x > 0)
    : [];
  if (entryIds.length === 0) {
    return NextResponse.json({ ok: false, error: 'no-entryIds' }, { status: 400 });
  }
  const soldAt = String(body.soldAt || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(soldAt)) {
    return NextResponse.json({ ok: false, error: 'soldAt must be YYYY-MM-DD' }, { status: 400 });
  }
  const saleRateVnd = Number(body.saleRateVnd);
  if (!Number.isFinite(saleRateVnd) || saleRateVnd <= 0) {
    return NextResponse.json({ ok: false, error: 'invalid-saleRateVnd (positive number)' }, { status: 400 });
  }

  const wsId = await scopeWorkspaceId(s);
  const wsWhere = wsId === undefined ? {} : { workspaceId: wsId };

  // Load entries — scope workspace (RULE-2), select currencyId để kiểm E9.
  const rows = await prisma.commissionEntry.findMany({
    where: { id: { in: entryIds }, ...wsWhere },
    select: { id: true, currencyId: true, soldAt: true },
  });

  if (rows.length === 0) {
    return NextResponse.json({ ok: false, error: 'no-visible-entries' }, { status: 404 });
  }
  if (rows.length !== entryIds.length) {
    const foundIds = new Set(rows.map((r) => r.id));
    const missing = entryIds.filter((id) => !foundIds.has(id));
    return NextResponse.json({
      ok: false,
      error: 'some-entries-not-visible',
      missing,
    }, { status: 403 });
  }

  // E9 · Chặn ở máy chủ — cùng một currencyId, không trộn USD với EUR.
  const uniqueCurrencyIds = new Set(rows.map((r) => r.currencyId));
  if (uniqueCurrencyIds.has(null)) {
    return NextResponse.json({
      ok: false,
      error: 'entries-without-currencyId (dòng legacy chưa gán đơn vị — nhập lại trước khi bán · D79)',
    }, { status: 400 });
  }
  if (uniqueCurrencyIds.size > 1) {
    return NextResponse.json({
      ok: false,
      error: `mixed-currencies (E9 · một lần bán CHỈ nhận dòng cùng một đơn vị — thấy ${uniqueCurrencyIds.size})`,
    }, { status: 400 });
  }

  // V7a · D91 · ĐÃ BÁN = KHOÁ · bulk-sell TỪ CHỐI dòng `soldAt != null`.
  // Không ghi đè lặng lẽ (hành vi cũ ở K3b V3 trước D91). Sửa dòng đã bán = /api/commission/edit-sale
  // (V7b · per-dòng · FOUNDER+ · ma sát nhiều bước · audit dấu vết).
  const alreadySold = rows.filter((r) => r.soldAt != null).map((r) => r.id);
  if (alreadySold.length > 0) {
    return NextResponse.json({
      ok: false,
      error: 'already-sold (D91 · dòng đã bán = khoá · dùng /api/commission/edit-sale để sửa từng dòng)',
      alreadySoldIds: alreadySold,
    }, { status: 409 });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.commissionEntry.updateMany({
        where: { id: { in: entryIds }, ...wsWhere },
        data: {
          saleRateVnd,
          soldAt: new Date(soldAt),
        },
      });
      return updated.count;
    });
    return NextResponse.json({
      ok: true,
      updated: result,
    });
  } catch (err) {
    return NextResponse.json({
      ok: false,
      error: String((err as Error).message),
    }, { status: 500 });
  }
}

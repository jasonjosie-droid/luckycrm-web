// K7a-v2 · V4 · API CRUD `Taxonomy` — cưỡng chế toàn vẹn ở CỬA GHI (D99 vế 1 · D100c).
//
// Ba cửa POST/PATCH/DELETE cùng gọi hàm quyết định thuần từ `@/lib/taxonomy/catalog-rules.mjs`.
// Route đếm refCount/childCount rồi truyền số vào; hàm quyết định 0 I/O.
//
// K3a-v2 · V-FIX-1 (baseline): GET STAFF+, ghi FOUNDER+ (D89 · khuôn `/api/admin/currencies`).
// K7a-v2 mở rộng: parentValue toàn vẹn 2 bậc · cascade rename cha · soft-delete khi có tham chiếu.

import { NextResponse } from 'next/server';
import { requireSession, hasWsRole } from '@/lib/auth';
import { scopeWorkspaceId, writeWorkspaceId } from '@/lib/ws-scope';
import { prisma } from '@/lib/db';
import {
  parentKindOf,
  refConfigOf,
  childKindsOf,
  byValueCascadeOf,
  decideCreate,
  decideRenameValue,
  decideDelete,
} from '@/lib/taxonomy/catalog-rules.mjs';

export const runtime = 'nodejs';

const KIND_MAX = 32;

function needKind(url: URL): string | null {
  const k = (url.searchParams.get('kind') || '').trim();
  if (!k || k.length > KIND_MAX) return null;
  return k;
}

// Đếm số bản ghi ngoài Taxonomy trỏ tới (kind, value|id).
// Trả về 2 số:
//   - byValueCount: cột trỏ BẰNG CHUỖI value → đổi tên value làm PHÁ tham chiếu
//   - byIdCount   : cột trỏ BẰNG FK id      → đổi tên value KHÔNG phá, nhưng xoá VẪN phá
async function countReferences(kind: string, id: number, value: string):
  Promise<{ byValueCount: number; byIdCount: number; totalCount: number }> {
  const refs = refConfigOf(kind);
  let byValueCount = 0;
  let byIdCount = 0;
  for (const r of refs) {
    // Prisma model truy cập theo tên camelCase; guard type qua bracket lookup.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const model = (prisma as any)[r.model];
    if (!model || typeof model.count !== 'function') continue;
    const where = r.byValue ? { [r.column]: value } : { [r.column]: id };
    const n = await model.count({ where });
    if (r.byValue) byValueCount += n;
    else byIdCount += n;
  }
  return { byValueCount, byIdCount, totalCount: byValueCount + byIdCount };
}

export async function GET(req: Request) {
  const session = await requireSession();
  if (!(await hasWsRole(session, 'STAFF'))) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const url = new URL(req.url);
  const kind = needKind(url);
  if (!kind) return NextResponse.json({ ok: false, error: 'kind required (?kind=ACCOUNT_TYPE)' }, { status: 400 });
  const ws = await scopeWorkspaceId(session);
  const rows = await prisma.taxonomy.findMany({
    where: {
      kind,
      OR: [{ workspaceId: null }, ...(ws != null ? [{ workspaceId: ws }] : [])],
    },
    orderBy: [{ order: 'asc' }, { value: 'asc' }],
  });
  return NextResponse.json({ ok: true, rows });
}

export async function POST(req: Request) {
  const session = await requireSession();
  if (!(await hasWsRole(session, 'FOUNDER'))) {
    return NextResponse.json({ ok: false, error: 'FOUNDER+ required (D89)' }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const kind = String(body?.kind ?? '').trim();
  const value = String(body?.value ?? '').trim();
  if (!kind || !value) return NextResponse.json({ ok: false, error: 'kind + value required' }, { status: 400 });
  if (kind.length > KIND_MAX) return NextResponse.json({ ok: false, error: 'kind too long (max 32)' }, { status: 400 });
  const parentValue = body?.parentValue != null && String(body.parentValue).trim() !== ''
    ? String(body.parentValue).trim()
    : null;
  const order = body?.order != null ? Number(body.order) : 100;
  if (!Number.isFinite(order)) return NextResponse.json({ ok: false, error: 'order must be a number' }, { status: 400 });
  const globalFlag = body?.global === true;
  const ws = globalFlag ? null : (await writeWorkspaceId(session)) ?? null;

  // Toàn vẹn 2 bậc: kiểm cha tồn tại + active nếu kind có cha.
  const parentKind = parentKindOf(kind);
  let parentExists = true;
  let parentActive = true;
  if (parentKind && parentValue) {
    const parent = await prisma.taxonomy.findFirst({
      where: {
        kind: parentKind,
        value: parentValue,
        // Cha có thể ở global (workspaceId=NULL) hoặc cùng workspace.
        OR: [{ workspaceId: null }, ...(ws != null ? [{ workspaceId: ws }] : [])],
      },
    });
    parentExists = !!parent;
    parentActive = !!parent?.active;
  }

  const decision = decideCreate({ kind, parentValue, parentExists, parentActive });
  if (!decision.ok) {
    return NextResponse.json({ ok: false, error: decision.reason, hint: decision.hint }, { status: 400 });
  }

  try {
    const created = await prisma.taxonomy.create({
      data: { kind, value, parentValue, order, active: body?.active !== false, workspaceId: ws },
    });
    return NextResponse.json({ ok: true, row: created });
  } catch (e: unknown) {
    if (e && typeof e === 'object' && 'code' in e && (e as { code: string }).code === 'P2002') {
      return NextResponse.json({ ok: false, error: `Taxonomy ${kind}:"${value}" đã tồn tại trong phạm vi này` }, { status: 409 });
    }
    return NextResponse.json({ ok: false, error: 'create failed' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const session = await requireSession();
  if (!(await hasWsRole(session, 'FOUNDER'))) {
    return NextResponse.json({ ok: false, error: 'FOUNDER+ required (D89)' }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const id = Number(body?.id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ ok: false, error: 'id required' }, { status: 400 });

  // kind + workspaceId là IDENTITY — cấm đổi.
  const row = await prisma.taxonomy.findUnique({ where: { id } });
  if (!row) return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });

  const newValue = body?.value != null ? String(body.value).trim() : row.value;
  const changed = newValue !== row.value;

  // Đếm refCount (byValue) + childCount (Taxonomy con dùng value hiện tại làm parentValue).
  const { byValueCount } = changed ? await countReferences(row.kind, row.id, row.value) : { byValueCount: 0 };
  // Xem row này có phải cha của kind con nào không (đọc từ nguồn thuần).
  const childKinds = childKindsOf(row.kind);
  const childCount = childKinds.length === 0
    ? 0
    : await prisma.taxonomy.count({
        where: {
          kind: { in: childKinds },
          parentValue: row.value,
          // Con cùng workspace hoặc global (khớp phạm vi cha).
          OR: [{ workspaceId: null }, ...(row.workspaceId != null ? [{ workspaceId: row.workspaceId }] : [])],
        },
      });

  const decision = decideRenameValue({
    kind: row.kind,
    isParent: childKinds.length > 0,
    refCount: byValueCount,
    childCount,
    changed,
  });
  if (!decision.ok) {
    return NextResponse.json(
      { ok: false, error: decision.reason, hint: decision.hint, referencedBy: decision.referencedBy },
      { status: 409 },
    );
  }

  // Chuẩn bị data update — kind + workspaceId khoá cứng ở đây (identity).
  const data: Record<string, unknown> = {};
  if (changed) data.value = newValue;
  if (body?.parentValue !== undefined) {
    data.parentValue = body.parentValue == null || String(body.parentValue).trim() === ''
      ? null
      : String(body.parentValue).trim();
  }
  if (body?.order != null) data.order = Number(body.order);
  if (body?.active != null) data.active = Boolean(body.active);

  // K5a · D125a · Cascade trong CÙNG `$transaction` — nửa chừng = mồ côi.
  // Hai vế độc lập, đọc từ decision (không đoán ở route — RULE-3):
  //   · cascadeChild   → Taxonomy con dùng value cũ làm parentValue.
  //   · cascadeByValue → cột value trên model ngoài (VD Expense.category),
  //                      OPT-IN từng entry ở REFERENCED_BY.
  //
  // Ràng buộc ③ (D125a): cascade byValue PHẢI đúng phạm vi workspace.
  //   - Cha (row) là workspace-scoped (row.workspaceId != null)
  //       ⇒ chỉ cập nhật dòng CÙNG workspaceId đó.
  //   - Cha là GLOBAL (row.workspaceId == null)
  //       ⇒ cập nhật MỌI workspace TRỪ workspace có override local cùng value
  //         (dòng của workspace đó thuộc override, không thuộc global).
  const cascadeByValueRef = decision.ok && decision.cascadeByValue && changed
    ? byValueCascadeOf(row.kind)
    : null;

  let byValueUpdatedCount = 0;
  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.taxonomy.update({ where: { id }, data });
    if (decision.ok && decision.cascadeChild && changed) {
      await tx.taxonomy.updateMany({
        where: {
          kind: { in: childKinds },
          parentValue: row.value,
          OR: [{ workspaceId: null }, ...(row.workspaceId != null ? [{ workspaceId: row.workspaceId }] : [])],
        },
        data: { parentValue: newValue },
      });
    }
    if (cascadeByValueRef) {
      const { model, column } = cascadeByValueRef;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const modelClient = (tx as any)[model];
      if (!modelClient || typeof modelClient.updateMany !== 'function') {
        throw new Error(`cascade byValue: model '${model}' không tồn tại trên prisma`);
      }
      // Phạm vi workspace theo scope của cha (ràng buộc ③).
      let whereClause: Record<string, unknown>;
      if (row.workspaceId != null) {
        whereClause = { workspaceId: row.workspaceId, [column]: row.value };
      } else {
        // GLOBAL — tìm workspace override để LOẠI TRỪ (dòng của họ thuộc value nội bộ).
        const overriding = await tx.taxonomy.findMany({
          where: { kind: row.kind, value: row.value, workspaceId: { not: null } },
          select: { workspaceId: true },
        });
        const excludeWs = overriding.map((o) => o.workspaceId).filter((v): v is number => v != null);
        whereClause = {
          [column]: row.value,
          ...(excludeWs.length ? { NOT: { workspaceId: { in: excludeWs } } } : {}),
        };
      }
      const res = await modelClient.updateMany({ where: whereClause, data: { [column]: newValue } });
      byValueUpdatedCount = typeof res?.count === 'number' ? res.count : 0;
    }
    return u;
  });

  const cascadedChild = decision.ok && decision.cascadeChild === true;
  return NextResponse.json({
    ok: true,
    row: updated,
    // Backward compat: cờ `cascaded` giữ nghĩa "đã cascade con Taxonomy" (KindPanel đọc).
    cascaded: cascadedChild,
    childrenUpdated: cascadedChild ? childCount : 0,
    // K5a · D125a · thông tin cascade byValue (KindPanel có thể tận dụng).
    cascadedByValue: cascadeByValueRef != null,
    byValueUpdatedCount,
  });
}

export async function DELETE(req: Request) {
  const session = await requireSession();
  if (!(await hasWsRole(session, 'FOUNDER'))) {
    return NextResponse.json({ ok: false, error: 'FOUNDER+ required (D89)' }, { status: 403 });
  }
  const url = new URL(req.url);
  const id = Number(url.searchParams.get('id'));
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ ok: false, error: 'id required' }, { status: 400 });
  const row = await prisma.taxonomy.findUnique({ where: { id } });
  if (!row) return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });

  const { totalCount } = await countReferences(row.kind, row.id, row.value);
  const childKinds = childKindsOf(row.kind);
  const childCount = childKinds.length === 0
    ? 0
    : await prisma.taxonomy.count({
        where: {
          kind: { in: childKinds },
          parentValue: row.value,
          OR: [{ workspaceId: null }, ...(row.workspaceId != null ? [{ workspaceId: row.workspaceId }] : [])],
        },
      });

  const decision = decideDelete({ refCount: totalCount, childCount });
  // decision.ok là true trong ca decideDelete — narrow rồi mới đọc softDelete.
  if (decision.ok && decision.softDelete) {
    const updated = await prisma.taxonomy.update({ where: { id }, data: { active: false } });
    return NextResponse.json({
      ok: true,
      row: updated,
      softDeleted: true,
      referencedBy: totalCount,
      childCount,
    });
  }
  await prisma.taxonomy.delete({ where: { id } });
  return NextResponse.json({ ok: true, hardDeleted: true });
}

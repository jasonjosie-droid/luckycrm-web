// K3a-v2 · V-FIX-1 · API CRUD `Taxonomy` — FOUNDER+ (D89 · khuôn màn `/api/admin/currencies`).
// Query bằng `?kind=ACCOUNT_TYPE` (M5 · K3a chỉ dùng 1 kind, K7a mở rộng nốt 21 cột sheet Database).
// Scope: rows chia hai họ — GLOBAL (workspaceId=NULL) + PER-WS. Read cho MEMBER+, write FOUNDER+.
// Partial unique (migration SQL raw): trùng (kind, value) trong CÙNG phạm vi ⇒ 409.

import { NextResponse } from 'next/server';
import { requireSession, hasWsRole } from '@/lib/auth';
import { scopeWorkspaceId, writeWorkspaceId } from '@/lib/ws-scope';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';

const KIND_MAX = 32;

function needKind(url: URL): string | null {
  const k = (url.searchParams.get('kind') || '').trim();
  if (!k || k.length > KIND_MAX) return null;
  return k;
}

export async function GET(req: Request) {
  const session = await requireSession();
  if (!(await hasWsRole(session, 'MEMBER'))) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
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
  const parentValue = body?.parentValue != null ? String(body.parentValue).trim() : null;
  const order = body?.order != null ? Number(body.order) : 100;
  if (!Number.isFinite(order)) return NextResponse.json({ ok: false, error: 'order must be a number' }, { status: 400 });
  // scope: nếu `global=true` → workspaceId=null (áp mọi workspace); ngược lại per-ws của người ghi.
  const globalFlag = body?.global === true;
  const ws = globalFlag ? null : (await writeWorkspaceId(session)) ?? null;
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
  const data: Record<string, unknown> = {};
  if (body?.value != null) data.value = String(body.value).trim();
  if (body?.parentValue !== undefined) data.parentValue = body.parentValue == null ? null : String(body.parentValue).trim();
  if (body?.order != null) data.order = Number(body.order);
  if (body?.active != null) data.active = Boolean(body.active);
  // kind + workspaceId là identity — không cho đổi
  const updated = await prisma.taxonomy.update({ where: { id }, data });
  return NextResponse.json({ ok: true, row: updated });
}

export async function DELETE(req: Request) {
  const session = await requireSession();
  if (!(await hasWsRole(session, 'FOUNDER'))) {
    return NextResponse.json({ ok: false, error: 'FOUNDER+ required (D89)' }, { status: 403 });
  }
  const url = new URL(req.url);
  const id = Number(url.searchParams.get('id'));
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ ok: false, error: 'id required' }, { status: 400 });
  // Kiểm dòng có đang được tham chiếu bởi CampaignTopup.accountType (chỉ kind='ACCOUNT_TYPE') —
  // nếu có ⇒ soft-delete (active=false). Các kind khác hiện chưa có FK, cho phép hard-delete.
  const row = await prisma.taxonomy.findUnique({ where: { id } });
  if (!row) return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });
  if (row.kind === 'ACCOUNT_TYPE') {
    const inUse = await prisma.campaignTopup.count({ where: { accountType: row.value } });
    if (inUse > 0) {
      const updated = await prisma.taxonomy.update({ where: { id }, data: { active: false } });
      return NextResponse.json({ ok: true, row: updated, softDeleted: true, referencedBy: inUse });
    }
  }
  await prisma.taxonomy.delete({ where: { id } });
  return NextResponse.json({ ok: true, hardDeleted: true });
}

// K3a-v2 · V1 · API quản lý Currency — FOUNDER+ (D89).
// Currency dùng chung mọi workspace (ngoại lệ RULE-2 · D89) → không scope theo workspace.
// Xoá = soft-delete (active=false) nếu có topup tham chiếu; hard-delete nếu chưa dùng.

import { NextResponse } from 'next/server';
import { requireSession, hasWsRole } from '@/lib/auth';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';

export async function GET() {
  const session = await requireSession();
  if (!(await hasWsRole(session, 'MEMBER'))) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  // Read: mọi member đọc được (dropdown chọn đơn vị khi tạo topup)
  const rows = await prisma.currency.findMany({ orderBy: [{ order: 'asc' }, { code: 'asc' }] });
  return NextResponse.json({ ok: true, rows });
}

export async function POST(req: Request) {
  const session = await requireSession();
  if (!(await hasWsRole(session, 'FOUNDER'))) {
    return NextResponse.json({ ok: false, error: 'FOUNDER+ required (D89)' }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const code = String(body?.code ?? '').trim().toUpperCase();
  const name = String(body?.name ?? '').trim();
  if (!code || !name) return NextResponse.json({ ok: false, error: 'code + name required' }, { status: 400 });
  if (code.length > 16) return NextResponse.json({ ok: false, error: 'code too long (max 16)' }, { status: 400 });
  const decimals = body?.decimals != null ? Number(body.decimals) : 2;
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 12) {
    return NextResponse.json({ ok: false, error: 'decimals must be integer 0..12' }, { status: 400 });
  }
  const order = body?.order != null ? Number(body.order) : 100;
  if (!Number.isFinite(order)) return NextResponse.json({ ok: false, error: 'order must be a number' }, { status: 400 });
  try {
    const created = await prisma.currency.create({
      data: { code, name, decimals, order, active: body?.active !== false },
    });
    return NextResponse.json({ ok: true, row: created });
  } catch (e: unknown) {
    if (e && typeof e === 'object' && 'code' in e && (e as { code: string }).code === 'P2002') {
      return NextResponse.json({ ok: false, error: `Currency code "${code}" already exists` }, { status: 409 });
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
  if (body?.name != null) data.name = String(body.name);
  if (body?.decimals != null) {
    const d = Number(body.decimals);
    if (!Number.isInteger(d) || d < 0 || d > 12) return NextResponse.json({ ok: false, error: 'decimals must be integer 0..12' }, { status: 400 });
    data.decimals = d;
  }
  if (body?.order != null) data.order = Number(body.order);
  if (body?.active != null) data.active = Boolean(body.active);
  // code là identity — không cho đổi (tránh vỡ FK của topup cũ)
  const updated = await prisma.currency.update({ where: { id }, data });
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
  const inUse = await prisma.campaignTopup.count({ where: { currencyId: id } });
  if (inUse > 0) {
    // Soft-delete — giữ FK nguyên vẹn, khoá không hiện trong dropdown
    const updated = await prisma.currency.update({ where: { id }, data: { active: false } });
    return NextResponse.json({ ok: true, row: updated, softDeleted: true, referencedBy: inUse });
  }
  await prisma.currency.delete({ where: { id } });
  return NextResponse.json({ ok: true, hardDeleted: true });
}

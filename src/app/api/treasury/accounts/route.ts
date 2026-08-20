// K9b · SỔ KÝ QUỸ 2 CHÂN · API `/api/treasury/accounts` (D32 · D40 · D41 · D58 · §K.2)
//
// GET  — checkApiRole('LEADER') — liệt kê TreasuryAccount của active workspace.
// POST — checkApiRole('FOUNDER') — tạo mới (kind + name + note).
//
// D41 · `kind` là danh sách MỞ — TEXT tự do (KHÔNG CHECK constraint, KHÔNG whitelist Set).
// Gợi ý UI: FUND_VND · WALLET_USDT · EWALLET · VCC_PROVIDER · AGENCY · GADS · OTHER.
// D58 · khớp Loại Tiền = nơi giữ (PIPO+PO = EWALLET · BIN = VCC_PROVIDER · USDT = WALLET_USDT).

import { NextResponse } from 'next/server';
import { checkApiRole } from '@/lib/auth';
import { scopeWorkspaceId, writeWorkspaceId } from '@/lib/ws-scope';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';

const KIND_MAX = 32;
const NAME_MAX = 120;

export async function GET() {
  const gate = await checkApiRole('LEADER');
  if (gate instanceof Response) return gate;

  const ws = await scopeWorkspaceId(gate);
  const rows = await prisma.treasuryAccount.findMany({
    where: {
      // RULE-2 · scopeWorkspaceId trả -1 fail-safe ⇒ auto-0-row.
      ...(ws !== undefined ? { workspaceId: ws } : {}),
    },
    orderBy: [{ active: 'desc' }, { kind: 'asc' }, { name: 'asc' }],
  });
  return NextResponse.json({ ok: true, rows });
}

export async function POST(req: Request) {
  const gate = await checkApiRole('FOUNDER');
  if (gate instanceof Response) return gate;

  const body = await req.json().catch(() => ({}));
  const kind = String(body?.kind ?? '').trim().slice(0, KIND_MAX);
  const name = String(body?.name ?? '').trim().slice(0, NAME_MAX);
  if (!kind) return NextResponse.json({ ok: false, error: 'kind required' }, { status: 400 });
  if (!name) return NextResponse.json({ ok: false, error: 'name required' }, { status: 400 });

  const note = body?.note != null ? String(body.note).slice(0, 500) : null;
  const active = body?.active === false ? false : true;

  const workspaceId = await writeWorkspaceId(gate);
  if (workspaceId == null) {
    return NextResponse.json({ ok: false, error: 'workspace resolution failed' }, { status: 400 });
  }

  try {
    const row = await prisma.treasuryAccount.create({
      data: { workspaceId, kind, name, active, note },
    });
    return NextResponse.json({ ok: true, row });
  } catch (e: unknown) {
    // @@unique([workspaceId, kind, name]) — trùng ⇒ P2002.
    if (typeof e === 'object' && e !== null && 'code' in e && (e as { code?: string }).code === 'P2002') {
      return NextResponse.json({ ok: false, error: 'account with same kind + name already exists' }, { status: 409 });
    }
    throw e;
  }
}

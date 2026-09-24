// K9a · DELETE `/api/treasury/custody/[id]` (D40 · khuôn `fund/[id]/route.ts`)
//
// FOUNDER+ (khuôn `requireCustodyWrite` · cùng bậc POST). Kiểm workspace của
// dòng khớp workspace đang ghi — SYSTEM đi thẳng.

import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { requireCustodyWrite } from '@/lib/rbac-gate';
import { writeWorkspaceId } from '@/lib/ws-scope';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  // K6-α V2 · require* trả Response trực tiếp (§2.3).
  const guard = await requireCustodyWrite(session);
  if (guard instanceof Response) return guard;

  const { id: rawId } = await ctx.params;
  const id = Number(rawId);
  if (!Number.isFinite(id)) return NextResponse.json({ ok: false, error: 'invalid id' }, { status: 400 });

  const row = await prisma.custodyBalanceSnapshot.findUnique({ where: { id }, select: { workspaceId: true } });
  if (!row) return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });

  // Ownership (D464 · HF-1): EVERY session — elevated included — must match the
  // current write workspace; cross-tenant stays an opaque 404 (D465).
  const workspaceId = await writeWorkspaceId(session);
  if (workspaceId == null || row.workspaceId !== workspaceId) {
    return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });
  }

  await prisma.custodyBalanceSnapshot.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}

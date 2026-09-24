// K4b · D115b · DELETE FundContribution — nhập kiểu sổ (V5).
//
// Xoá tại chỗ (in-row confirm ở client · D92 cấm confirm() trình duyệt).
// Quyền LEADER+ (cùng bậc POST · D92 sàn ghi quỹ = LEADER); ownership workspace.
// KHÔNG PATCH ở khối này — inline edit deferred (K4b confess).
//
// Kiểu khớp `/api/treasury/profit-split/[id]/route.ts` (K4 · cùng dự án).

import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { requireTreasuryWrite } from '@/lib/rbac-gate';
import { writeWorkspaceId } from '@/lib/ws-scope';
import { fundRepo } from '@/lib/treasury';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  // K6-α V2 · require* trả Response trực tiếp (§2.3).
  const guard = await requireTreasuryWrite(session);
  if (guard instanceof Response) return guard;

  const { id: rawId } = await ctx.params;
  const id = Number(rawId);
  if (!Number.isFinite(id)) return NextResponse.json({ ok: false, error: 'invalid id' }, { status: 400 });

  const row = await fundRepo.findById(id);
  if (!row) return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });

  // Ownership (D464 · HF-1): EVERY session — elevated included — must match the
  // current write workspace; cross-tenant stays an opaque 404 (D465).
  const workspaceId = await writeWorkspaceId(session);
  if (workspaceId == null || row.workspaceId !== workspaceId) {
    return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });
  }

  await prisma.fundContribution.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}

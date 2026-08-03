import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasWsRole } from '@/lib/auth';
import { isCidVisible } from '@/lib/access';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MANAGER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  // H6 fix: DELETE was cross-tenant IDOR — any MANAGER could delete another
  // workspace's AiInsight by guessing the int id. Load first, verify the CID
  // is visible to the caller (matches the read path in /api/ai/insights).
  // Phase 3 will add AiInsight.workspaceId + auto-scope for full coverage;
  // this closes the immediate destructive vector on the current schema.
  const insight = await prisma.aiInsight.findUnique({ where: { id: Number(id) }, select: { cid: true } });
  if (!insight) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  if (insight.cid && !(await isCidVisible(session, insight.cid))) {
    return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  }
  await prisma.aiInsight.delete({ where: { id: Number(id) } });
  await audit(session, { action: 'AI.DELETE', target: 'aiInsight', targetId: id, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}

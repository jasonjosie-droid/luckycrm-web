import { NextResponse } from 'next/server';
import { checkApiRole } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { prisma } from '@/lib/db';
import { suggestEnrichment } from '@/lib/offers/enrich';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// IA/N1a (2026-08-12) — GET /api/offers/[id]/enrich → suggestion preview
// (KHÔNG ghi). Client dùng diff preview UI, sau đó POST enrich-apply với
// list field muốn chấp nhận. MANUAL-WINS gate lặp lại server-side ở apply.

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  // Chỉ LEADER+ thấy suggestion (RBAC-3 default) — STAFF không apply được nên
  // xem cũng vô nghĩa.
  const guard = await checkApiRole('LEADER');
  if (guard instanceof Response) return guard;
  const session = guard;
  const { id } = await params;
  const offerId = Number(id);
  if (!Number.isFinite(offerId) || offerId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-id' }, { status: 400 });
  }
  // Visibility: offer thuộc workspace hiện tại.
  const ws = session.isSystem ? undefined : await scopeWorkspaceId(session);
  const wsClause = ws === undefined
    ? {}
    : { workspaceId: ws === -1 ? -1 : ws };
  const check = await prisma.affiliateOffer.findFirst({
    where: { AND: [{ id: offerId }, wsClause] },
    select: { id: true },
  });
  if (!check) {
    return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  }

  const preview = await suggestEnrichment(offerId);
  return NextResponse.json({ ok: true, ...preview });
}

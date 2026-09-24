import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, checkApiRoleForWorkspace } from '@/lib/auth';
import { checkFounderPowerApiForWorkspace } from '@/lib/founder-powers-server';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  // K14z-γ-1b · D168 · giữ requireSession upfront vì owner path chỉ cần authn
  // (STAFF-owner không có active ws role vẫn revoke được self-token — audit-batch F-A4).
  // Non-owner path chuyển membership lookup thủ công → checkApiRoleForWorkspace
  // (token.workspaceId từ DB lookup, không phải URL param — semantics ws-scope
  // giữ nguyên vì token neo workspaceId là source of truth).
  const session = await requireSession();
  const { id } = await params;
  const tokenId = Number(id);
  const token = await prisma.lppToken.findUnique({ where: { id: tokenId } });
  if (!token) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });

  // Owner of token can revoke self-token unconditionally. Everyone else — elevated
  // included (D464 · HF-1) — needs LEADER+ in the TOKEN's workspace + the power.
  const isOwner = token.userId === session.sub;
  if (!isOwner) {
    // audit-batch-1 F-A4: cross-user revoke requires FOUNDER/LEADER role AND
    // lpp_token.rotate_others FounderPower (was: role only).
    const gate = await checkApiRoleForWorkspace(token.workspaceId, 'LEADER');
    if (gate instanceof Response) return gate;
    // HF-2 (GLOSSARY §3 grant scope PER-WORKSPACE): the power is read in the TOKEN's
    // workspace, not the caller's active one.
    const powerGate = await checkFounderPowerApiForWorkspace('lpp_token.rotate_others', token.workspaceId);
    if (powerGate instanceof Response) return powerGate;
  }

  await prisma.lppToken.update({ where: { id: tokenId }, data: { revokedAt: new Date() } });
  await audit(session, { action: 'LPP_TOKEN.REVOKE', target: 'workspace', targetId: token.workspaceId, meta: { tokenId, tokenPrefix: token.tokenPrefix }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}

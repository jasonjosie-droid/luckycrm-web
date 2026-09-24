import { prisma } from './db';
import { extractBearerToken, hashLppToken } from './lpp-token';

// P1e.2 (2026-08-03): Shared LppToken resolver used by /api/lpp/* endpoints.
// Returns either { authenticated: true, ... } or { authenticated: false, reason }.
// Endpoints handle authentication requirement themselves — some (sync) allow opaque
// fallback, others (ack, stream, 2fa-code) reject unauthenticated calls.

export type LppTokenResolved =
  | { authenticated: true; userId: number; workspaceId: number; tokenId: number }
  | { authenticated: false; reason: 'no-token' | 'invalid-token' | 'revoked-token' };

export async function resolveLppToken(req: Request): Promise<LppTokenResolved> {
  const plain = extractBearerToken(req);
  if (!plain) return { authenticated: false, reason: 'no-token' };
  const tokenHash = hashLppToken(plain);
  const token = await prisma.lppToken.findUnique({ where: { tokenHash } });
  if (!token) return { authenticated: false, reason: 'invalid-token' };
  if (token.revokedAt) return { authenticated: false, reason: 'revoked-token' };
  const m = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: token.userId, workspaceId: token.workspaceId } },
  });
  if (!m) return { authenticated: false, reason: 'invalid-token' };
  return { authenticated: true, userId: token.userId, workspaceId: token.workspaceId, tokenId: token.id };
}

// D464 (Block 2a): `getSystemRootWorkspaceId` REMOVED — no code resolves the
// system-root workspace any more (cross-tenant scoping + the untokened-write dump
// target are gone). Block 5 (D469) then deleted the hidden system-root workspace
// itself and the workspace-visibility filter, so no hidden slug remains.

export function touchLppTokenTelemetry(tokenId: number, ip: string) {
  return prisma.lppToken.update({
    where: { id: tokenId },
    data: { lastUsedAt: new Date(), ipLastSeen: ip, usageCount: { increment: 1 } },
  }).catch(() => {});
}

import { cache } from 'react';
import { prisma } from './db';
import { extractBearerToken, hashLppToken, SYSTEM_ROOT_SLUG } from './lpp-token';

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

// PERF-01β · V1 · Không args ⇒ React cache() dedupe hoàn hảo trong 1 request.
// fetch-data.ts dashboard orchestrator gọi khi isSystem+viewMode='all'; nhiều
// RSC render trong cùng request chia sẻ 1 lần workspace.findUnique.
export const getSystemRootWorkspaceId = cache(async (): Promise<number> => {
  const root = await prisma.workspace.findUnique({ where: { slug: SYSTEM_ROOT_SLUG }, select: { id: true } });
  if (!root) throw new Error('SYSTEM_ROOT workspace not seeded');
  return root.id;
});

export function touchLppTokenTelemetry(tokenId: number, ip: string) {
  return prisma.lppToken.update({
    where: { id: tokenId },
    data: { lastUsedAt: new Date(), ipLastSeen: ip, usageCount: { increment: 1 } },
  }).catch(() => {});
}

import { NextResponse } from 'next/server';
import { prisma } from './db';
import { findKeyByToken, hasScope, touchKey, type Scope } from './api-keys';
import { ipFromHeaders } from './rate-limit';

// P2.D (2026-08-03): API auth context now carries workspace scope + MASTERMIND flag.
// Keys created by MASTERMIND users inherit isMastermind → bypass workspace scope
// in downstream filters. Regular keys scoped to their workspaceId.
export type ApiAuthContext = {
  keyId: number;
  scopes: string[];
  workspaceId: number;
  isMastermind: boolean;
};

export async function requireApiKey(req: Request, required: Scope): Promise<ApiAuthContext | Response> {
  const auth = req.headers.get('authorization');
  const token = auth?.replace(/^Bearer\s+/i, '').trim();
  if (!token) return NextResponse.json({ ok: false, error: 'missing-authorization-bearer' }, { status: 401 });
  const key = await findKeyByToken(token);
  if (!key) return NextResponse.json({ ok: false, error: 'invalid-api-key' }, { status: 401 });
  if (key.status !== 'ACTIVE') return NextResponse.json({ ok: false, error: 'key-revoked' }, { status: 401 });
  if (key.expiresAt && key.expiresAt.getTime() < Date.now()) return NextResponse.json({ ok: false, error: 'key-expired' }, { status: 401 });
  if (!hasScope(key.scopes, required)) return NextResponse.json({ ok: false, error: 'insufficient-scope', required }, { status: 403 });
  touchKey(key.id, ipFromHeaders(req)).catch(() => {});

  // P2.D: resolve workspaceId + isMastermind from ApiKey + creator User.
  const keyMeta = await prisma.apiKey.findUnique({
    where: { id: key.id },
    select: { workspaceId: true, createdBy: true },
  });
  if (!keyMeta) return NextResponse.json({ ok: false, error: 'key-metadata-missing' }, { status: 500 });
  let isMastermind = false;
  if (keyMeta.createdBy) {
    const creator = await prisma.user.findUnique({ where: { id: keyMeta.createdBy }, select: { isMastermind: true } });
    isMastermind = !!creator?.isMastermind;
  }
  return { keyId: key.id, scopes: key.scopes, workspaceId: keyMeta.workspaceId, isMastermind };
}

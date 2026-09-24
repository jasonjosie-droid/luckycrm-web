import { NextResponse } from 'next/server';
import { prisma } from './db';
import { findKeyByToken, hasScope, touchKey, type Scope } from './api-keys';
import { ipFromHeaders } from './rate-limit';

// P2.D (2026-08-03): API auth context carries workspace scope. Every key is
// scoped to its own workspaceId — a v1 key reads and writes only its workspace,
// never across a tenant boundary (D464).
export type ApiAuthContext = {
  keyId: number;
  scopes: string[];
  workspaceId: number;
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

  // P2.D: resolve workspaceId from ApiKey. Every key is workspace-scoped.
  const keyMeta = await prisma.apiKey.findUnique({
    where: { id: key.id },
    select: { workspaceId: true },
  });
  if (!keyMeta) return NextResponse.json({ ok: false, error: 'key-metadata-missing' }, { status: 500 });
  return { keyId: key.id, scopes: key.scopes, workspaceId: keyMeta.workspaceId };
}

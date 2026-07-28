import { NextResponse } from 'next/server';
import { findKeyByToken, hasScope, touchKey, type Scope } from './api-keys';
import { ipFromHeaders } from './rate-limit';

export type ApiAuthContext = { keyId: number; scopes: string[] };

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
  return { keyId: key.id, scopes: key.scopes };
}

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';
import { generateApiKey, SCOPES } from '@/lib/api-keys';

export const runtime = 'nodejs';

export async function GET() {
  await requireRole('ADMIN');
  const keys = await prisma.apiKey.findMany({
    orderBy: { createdAt: 'desc' },
    select: { id: true, name: true, prefix: true, scopes: true, status: true, lastUsedAt: true, lastUsedIp: true, expiresAt: true, createdAt: true },
  });
  return NextResponse.json({ ok: true, items: keys });
}

export async function POST(req: Request) {
  const session = await requireRole('ADMIN');
  const body = await req.json().catch(() => ({}));
  const { name, scopes, expiresInDays } = body || {};
  if (!name) return NextResponse.json({ ok: false, error: 'name-required' }, { status: 400 });
  const scopeList: string[] = Array.isArray(scopes) && scopes.length > 0 ? scopes.filter((s: string) => (SCOPES as readonly string[]).includes(s)) : ['*'];
  const { full, prefix, hash } = generateApiKey();
  const expiresAt = expiresInDays ? new Date(Date.now() + Number(expiresInDays) * 86400_000) : null;
  const created = await prisma.apiKey.create({
    data: { name, prefix, hash, scopes: JSON.stringify(scopeList), createdBy: session.sub, expiresAt },
  });
  await audit(session, { action: 'API_KEY.CREATE', target: 'api-key', targetId: created.id, meta: { name, scopes: scopeList }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, id: created.id, prefix, key: full, message: 'Lưu key này ngay — hệ thống KHÔNG lưu plaintext và không hiện lại.' });
}

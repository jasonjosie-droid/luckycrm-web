import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkApiRole } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';
import { generateApiKey, SCOPES } from '@/lib/api-keys';
import { scopeWorkspaceId, writeWorkspaceId } from '@/lib/ws-scope';
import { checkFounderPowerApi } from '@/lib/founder-powers-server';

export const runtime = 'nodejs';

export async function GET() {
  // D472 (HF-1): API gate → 401 no session / 403 wrong role (was the page redirect helper).
  const gate = await checkApiRole('FOUNDER');
  if (gate instanceof Response) return gate;
  const session = gate;
  // audit-batch-1 F-A1: apikey.manage FounderPower gate for non-SYSTEM.
  if (!session.isElevated) {
    const gate = await checkFounderPowerApi('apikey.manage');
    if (gate instanceof Response) return gate;
  }
  // go-live-3f X4: ApiKey.workspaceId NOT NULL (P2.D). Scope by active ws.
  const ws = await scopeWorkspaceId(session);
  const keys = await prisma.apiKey.findMany({
    where: { workspaceId: ws },
    orderBy: { createdAt: 'desc' },
    select: { id: true, name: true, prefix: true, scopes: true, status: true, lastUsedAt: true, lastUsedIp: true, expiresAt: true, createdAt: true },
  });
  return NextResponse.json({ ok: true, items: keys });
}

export async function POST(req: Request) {
  // D472 (HF-1): API gate → 401 no session / 403 wrong role (was the page redirect helper).
  const gate = await checkApiRole('FOUNDER');
  if (gate instanceof Response) return gate;
  const session = gate;
  // audit-batch-1 F-A1: apikey.manage FounderPower gate for non-SYSTEM.
  if (!session.isElevated) {
    const gate = await checkFounderPowerApi('apikey.manage');
    if (gate instanceof Response) return gate;
  }
  const body = await req.json().catch(() => ({}));
  const { name, scopes, expiresInDays } = body || {};
  if (!name) return NextResponse.json({ ok: false, error: 'name-required' }, { status: 400 });
  const scopeList: string[] = Array.isArray(scopes) && scopes.length > 0 ? scopes.filter((s: string) => (SCOPES as readonly string[]).includes(s)) : ['*'];
  const { full, prefix, hash } = generateApiKey();
  const expiresAt = expiresInDays ? new Date(Date.now() + Number(expiresInDays) * 86400_000) : null;
  // go-live-3f X4: ApiKey.workspaceId NOT NULL (P2.D). Missing tag = Prisma crash.
  const workspaceId = await writeWorkspaceId(session);
  const created = await prisma.apiKey.create({
    data: { name, prefix, hash, scopes: JSON.stringify(scopeList), createdBy: session.sub, expiresAt, workspaceId },
  });
  await audit(session, { action: 'API_KEY.CREATE', target: 'api-key', targetId: created.id, meta: { name, scopes: scopeList }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, id: created.id, prefix, key: full, message: 'Lưu key này ngay — hệ thống KHÔNG lưu plaintext và không hiện lại.' });
}

import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import ApiKeysClient from './ApiKeysClient';

export const dynamic = 'force-dynamic';

export default async function ApiKeysPage() {
  const session = await requireRole('FOUNDER');
  // P-B.3 fix: explicit workspace filter (no ALS dependency). Was fully unscoped.
  const ws = await scopeWorkspaceId(session);
  const keys = await prisma.apiKey.findMany({
    where: ws === undefined ? {} : { workspaceId: ws },
    orderBy: { createdAt: 'desc' },
    select: { id: true, name: true, prefix: true, scopes: true, status: true, lastUsedAt: true, lastUsedIp: true, expiresAt: true, createdAt: true },
  });
  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">API Keys</h1>
      <p className="muted text-sm mb-6">Cấp token cho integration ngoài truy cập <code>/api/v1/*</code>. Gồm 8 scope: <code>accounts:read</code>, <code>accounts:write</code>, <code>campaigns:read</code>, <code>alerts:read</code>, <code>alerts:write</code>, <code>notifications:read</code>, <code>webhooks:manage</code>, <code>*</code>.</p>
      <ApiKeysClient initial={keys} />
    </div>
  );
}

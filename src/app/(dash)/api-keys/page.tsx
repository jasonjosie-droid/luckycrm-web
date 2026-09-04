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
      <h1 className="text-2xl font-strong mb-1">API Keys</h1>
      <p className="muted text-sm mb-6 max-w-[65ch]">Cấp token cho tích hợp bên ngoài truy cập public API.</p>
      <ApiKeysClient initial={keys} />
    </div>
  );
}

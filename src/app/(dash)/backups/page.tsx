import { requireMastermind, hasWsRole } from '@/lib/auth';
import { detectDbKind, listBackups, BACKUPS_DIR } from '@/lib/backup';
import BackupsClient from './BackupsClient';

export const dynamic = 'force-dynamic';

export default async function BackupsPage() {
  const session = await requireMastermind('/backups'); // system-identity only
  const items = await listBackups();
  const { kind, hint } = detectDbKind();
  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Database backups</h1>
      <p className="muted text-sm mb-4">
        Backup files từ Docker sidecar (Phase 18) + manual trigger. Path: <code>{BACKUPS_DIR}</code> · DB kind: <code>{kind}</code>
        {hint && kind !== 'unknown' && <> · <code className="text-xs">{hint.slice(0, 60)}</code></>}
      </p>
      <BackupsClient
        initial={items.map((f) => ({ ...f }))}
        dbKind={kind}
        canManage={(await hasWsRole(session, 'FOUNDER'))}
      />
    </div>
  );
}

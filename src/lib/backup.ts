import { promises as fs, createReadStream, statSync } from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { log } from './logger';

export const BACKUPS_DIR = process.env.BACKUPS_DIR || path.resolve(process.cwd(), 'backups');

export type BackupFile = {
  name: string;
  size: number;
  createdAt: string;
  path: string;
  kind: 'auto' | 'manual' | 'unknown';
};

export type DbKind = 'postgres' | 'sqlite' | 'unknown';

export function detectDbKind(): { kind: DbKind; hint: string } {
  const url = process.env.DATABASE_URL || '';
  if (url.startsWith('postgres://') || url.startsWith('postgresql://')) return { kind: 'postgres', hint: url.replace(/:[^:@]+@/, ':***@') };
  if (url.startsWith('file:')) return { kind: 'sqlite', hint: url };
  return { kind: 'unknown', hint: url || '(DATABASE_URL not set)' };
}

async function ensureDir() {
  try { await fs.mkdir(BACKUPS_DIR, { recursive: true }); } catch {}
}

export async function listBackups(): Promise<BackupFile[]> {
  await ensureDir();
  const entries = await fs.readdir(BACKUPS_DIR).catch(() => [] as string[]);
  const files: BackupFile[] = [];
  for (const name of entries) {
    if (!/\.(sql\.gz|db|db\.gz)$/i.test(name)) continue;
    const full = path.join(BACKUPS_DIR, name);
    try {
      const s = statSync(full);
      files.push({
        name,
        size: s.size,
        createdAt: s.mtime.toISOString(),
        path: full,
        kind: /manual/i.test(name) ? 'manual' : /lucky-crm-\d{8}/.test(name) ? 'auto' : 'unknown',
      });
    } catch {}
  }
  files.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return files;
}

export async function deleteBackup(name: string): Promise<{ ok: boolean; error?: string }> {
  if (!/^[a-z0-9._-]+$/i.test(name)) return { ok: false, error: 'invalid-filename' };
  const full = path.join(BACKUPS_DIR, name);
  const resolved = path.resolve(full);
  if (!resolved.startsWith(path.resolve(BACKUPS_DIR))) return { ok: false, error: 'path-traversal' };
  try {
    await fs.unlink(resolved);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String((err as Error).message) };
  }
}

export function backupStream(name: string): NodeJS.ReadableStream | null {
  if (!/^[a-z0-9._-]+$/i.test(name)) return null;
  const full = path.join(BACKUPS_DIR, name);
  const resolved = path.resolve(full);
  if (!resolved.startsWith(path.resolve(BACKUPS_DIR))) return null;
  try {
    statSync(resolved);
    return createReadStream(resolved);
  } catch { return null; }
}

export async function triggerBackup(reason: 'manual' | 'auto' = 'manual'): Promise<{ ok: boolean; file?: string; error?: string; kind: DbKind }> {
  await ensureDir();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const { kind } = detectDbKind();

  if (kind === 'sqlite') {
    const src = (process.env.DATABASE_URL || '').replace(/^file:/, '');
    if (!src) return { ok: false, error: 'sqlite-path-missing', kind };
    const srcResolved = path.isAbsolute(src) ? src : path.resolve(process.cwd(), src);
    const dest = path.join(BACKUPS_DIR, `lucky-crm-${reason}-${stamp}.db`);
    try {
      await fs.copyFile(srcResolved, dest);
      return { ok: true, file: path.basename(dest), kind };
    } catch (err) {
      return { ok: false, error: `sqlite-copy: ${String((err as Error).message)}`, kind };
    }
  }

  if (kind === 'postgres') {
    const dest = path.join(BACKUPS_DIR, `lucky-crm-${reason}-${stamp}.sql.gz`);
    return await new Promise<{ ok: boolean; file?: string; error?: string; kind: DbKind }>((resolve) => {
      const child = spawn('sh', ['-c', `pg_dump "${process.env.DATABASE_URL}" | gzip > "${dest}"`], {
        stdio: ['ignore', 'ignore', 'pipe'],
      });
      let stderr = '';
      child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
      child.on('error', (err) => resolve({ ok: false, error: `spawn: ${err.message}`, kind }));
      child.on('close', (code) => {
        if (code === 0) resolve({ ok: true, file: path.basename(dest), kind });
        else resolve({ ok: false, error: `pg_dump exit ${code}: ${stderr.slice(0, 300)}`, kind });
      });
    });
  }

  return { ok: false, error: 'unknown-db-kind', kind };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB';
  return (bytes / 1024 / 1024 / 1024).toFixed(2) + ' GB';
}

export function restoreCommandHint(name: string): { command: string; note: string } {
  const { kind } = detectDbKind();
  if (kind === 'sqlite') {
    return {
      command: `# Stop dev server first, then:\ncp "${path.join(BACKUPS_DIR, name)}" "$(echo $DATABASE_URL | sed 's/^file://')"`,
      note: 'SQLite restore = overwrite dev.db file. Data hiện tại sẽ mất hoàn toàn.',
    };
  }
  if (kind === 'postgres') {
    return {
      command: `# Trong docker compose:\ndocker compose exec -T db sh -c 'psql -U $POSTGRES_USER -d postgres -c "DROP DATABASE $POSTGRES_DB" && psql -U $POSTGRES_USER -d postgres -c "CREATE DATABASE $POSTGRES_DB"'\ndocker compose exec -T db sh -c 'gunzip < /backups/${name} | psql -U $POSTGRES_USER -d $POSTGRES_DB'`,
      note: 'Postgres restore = DROP + CREATE database + psql load. Downtime ~30s tuỳ size. Backup lại DB hiện tại trước khi restore!',
    };
  }
  return { command: '(unsupported DB kind)', note: 'DATABASE_URL không nhận diện được kind (sqlite/postgres).' };
}

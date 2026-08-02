import { NextResponse } from 'next/server';
import { checkMastermindApi } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';
import { listBackups, triggerBackup, detectDbKind } from '@/lib/backup';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function GET() {
  const _g = await checkMastermindApi(); if (_g instanceof Response) return _g;
  const { kind, hint } = detectDbKind();
  const items = await listBackups();
  return NextResponse.json({ ok: true, dbKind: kind, dbHint: hint, items });
}

export async function POST(req: Request) {
  const _g = await checkMastermindApi(); if (_g instanceof Response) return _g; const session = _g;
  const result = await triggerBackup('manual');
  await audit(session, {
    action: 'BACKUP.CREATE',
    target: 'backup',
    targetId: result.file || 'failed',
    meta: { ok: result.ok, error: result.error, kind: result.kind },
    ip: ipFromRequest(req),
  });
  if (!result.ok) return NextResponse.json(result, { status: 500 });
  return NextResponse.json(result);
}

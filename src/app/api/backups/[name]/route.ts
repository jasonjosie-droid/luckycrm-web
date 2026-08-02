import { NextResponse } from 'next/server';
import { checkMastermindApi } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';
import { backupStream, deleteBackup } from '@/lib/backup';
import { Readable } from 'stream';

export const runtime = 'nodejs';

export async function GET(req: Request, { params }: { params: Promise<{ name: string }> }) {
  const _g = await checkMastermindApi(); if (_g instanceof Response) return _g; const session = _g;
  const { name } = await params;
  const stream = backupStream(name);
  if (!stream) return NextResponse.json({ ok: false, error: 'not-found-or-invalid' }, { status: 404 });
  await audit(session, { action: 'BACKUP.DOWNLOAD', target: 'backup', targetId: name, ip: ipFromRequest(req) });
  const webStream = Readable.toWeb(stream as Readable) as unknown as ReadableStream;
  const isGz = name.endsWith('.gz');
  return new Response(webStream, {
    headers: {
      'Content-Type': isGz ? 'application/gzip' : 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ name: string }> }) {
  const _g = await checkMastermindApi(); if (_g instanceof Response) return _g; const session = _g;
  const { name } = await params;
  const result = await deleteBackup(name);
  await audit(session, { action: 'BACKUP.DELETE', target: 'backup', targetId: name, meta: result, ip: ipFromRequest(req) });
  if (!result.ok) return NextResponse.json(result, { status: 400 });
  return NextResponse.json({ ok: true });
}

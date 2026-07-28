import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { restoreCommandHint } from '@/lib/backup';

export const runtime = 'nodejs';

export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  await requireRole('OWNER');
  const { name } = await params;
  return NextResponse.json({ ok: true, ...restoreCommandHint(name) });
}

import { NextResponse } from 'next/server';
import { checkMastermindApi } from '@/lib/auth';
import { restoreCommandHint } from '@/lib/backup';

export const runtime = 'nodejs';

export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const _g = await checkMastermindApi(); if (_g instanceof Response) return _g;
  const { name } = await params;
  return NextResponse.json({ ok: true, ...restoreCommandHint(name) });
}

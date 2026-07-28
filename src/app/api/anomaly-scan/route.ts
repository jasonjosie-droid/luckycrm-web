import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { runAnomalyScan } from '@/lib/anomaly';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function POST() {
  await requireRole('MANAGER');
  const result = await runAnomalyScan();
  return NextResponse.json({ ok: true, ...result });
}

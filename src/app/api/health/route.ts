import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkMastermindApi } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  // System-identity only (leaks version/uptime/env presence). External monitoring
  // uses /api/v1/health (API-key auth) instead.
  const gate = await checkMastermindApi();
  if (gate instanceof Response) return gate;
  const startedAt = Date.now();
  let dbOk = false;
  let dbLatencyMs: number | null = null;
  let dbError: string | null = null;

  try {
    const t0 = Date.now();
    await prisma.$queryRawUnsafe('SELECT 1');
    dbLatencyMs = Date.now() - t0;
    dbOk = true;
  } catch (err) {
    dbError = String((err as Error).message || err);
  }

  const status = dbOk ? 200 : 503;
  return NextResponse.json(
    {
      ok: dbOk,
      version: process.env.npm_package_version || '0.1.0',
      uptimeSec: Math.round(process.uptime()),
      durationMs: Date.now() - startedAt,
      db: { ok: dbOk, latencyMs: dbLatencyMs, error: dbError },
      providers: {
        anthropic: Boolean(process.env.ANTHROPIC_API_KEY),
        gemini: Boolean(process.env.GEMINI_API_KEY),
        telegram: Boolean(process.env.TELEGRAM_BOT_TOKEN),
      },
      now: new Date().toISOString(),
    },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

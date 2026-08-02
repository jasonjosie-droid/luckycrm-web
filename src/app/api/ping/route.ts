import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

// Unauthenticated liveness probe for the deploy healthcheck + load balancers.
// Deliberately minimal — only { ok } + a DB round-trip, NO version/uptime/env
// (those live in /api/health, which is system-identity only). Safe to expose.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  let dbOk = false;
  try {
    await prisma.$queryRawUnsafe('SELECT 1');
    dbOk = true;
  } catch {
    dbOk = false;
  }
  return NextResponse.json({ ok: dbOk }, { status: dbOk ? 200 : 503, headers: { 'Cache-Control': 'no-store' } });
}

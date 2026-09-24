// GET /api/storage-stats — Postgres pg_stat table row + size (FOUNDER only).
// Storage manager P9.C — thay thế IndexedDB pattern trong extension.

import { NextResponse } from 'next/server';
import { getSession , hasWsRole } from '@/lib/auth';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type TableStat = { tableName: string; rowEstimate: number; sizeBytes: number; sizeHuman: string };

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  // D470 (HF-1): rank gate by REAL membership role — no isElevated override.
  if (!(await hasWsRole(session, 'FOUNDER'))) {
    return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  }

  const rows = await prisma.$queryRaw<Array<{ table_name: string; row_est: bigint; size_bytes: bigint; size_human: string }>>`
    SELECT
      c.relname AS table_name,
      c.reltuples::bigint AS row_est,
      pg_total_relation_size(c.oid) AS size_bytes,
      pg_size_pretty(pg_total_relation_size(c.oid)) AS size_human
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relkind = 'r' AND n.nspname = 'public'
    ORDER BY pg_total_relation_size(c.oid) DESC
  `;

  const stats: TableStat[] = rows.map((r) => ({
    tableName: r.table_name,
    rowEstimate: Number(r.row_est),
    sizeBytes: Number(r.size_bytes),
    sizeHuman: r.size_human,
  }));

  const totalBytes = stats.reduce((sum, s) => sum + s.sizeBytes, 0);
  return NextResponse.json({ ok: true, totalBytes, tables: stats });
}

import { NextResponse } from 'next/server';
import { rollupRecent, rollupRange } from '@/lib/rollup';
import { runAsSystem } from '@/lib/ws-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// R2 (2026-08-10) · Cron/manual trigger cho rollup pipeline.
//
// Mặc định: 7 ngày gần nhất (cùng hành vi cron cũ, không đổi).
// Nới: nhận ?from=YYYY-MM-DD&to=YYYY-MM-DD hoặc ?days=N để backfill khoảng
// ngày cụ thể — ví dụ mắt 3 [[project-rollup-pipeline-broken]] mất 29/07→02/08
// vì cửa sổ 7 ngày không phủ tới. Advisory lock GIỮ NGUYÊN qua rollupRange.
// Validate chặt: format YYYY-MM-DD, from ≤ to, khoảng ≤ 90 ngày (chống lạm dụng
// backfill vô hạn treo lock lâu).

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RANGE_DAYS = 90;
const DEFAULT_DAYS = 7;

type ParsedInput =
  | { kind: 'recent'; days: number }
  | { kind: 'range'; from: string; to: string }
  | { kind: 'error'; error: string };

function parseInput(req: Request): ParsedInput {
  const url = new URL(req.url);
  const from = url.searchParams.get('from');
  const to = url.searchParams.get('to');
  const daysRaw = url.searchParams.get('days');

  if (from != null || to != null) {
    if (from == null || to == null) return { kind: 'error', error: 'from-and-to-both-required' };
    if (!YMD_RE.test(from) || !YMD_RE.test(to)) return { kind: 'error', error: 'ymd-format-required (YYYY-MM-DD)' };
    if (from > to) return { kind: 'error', error: 'from-must-be-le-to' };
    // Đo bằng day-count để chặn khoảng vô lý (từ "1900-01-01" chẳng hạn).
    const diffMs = new Date(to + 'T00:00:00Z').getTime() - new Date(from + 'T00:00:00Z').getTime();
    const diffDays = Math.round(diffMs / 86400000) + 1; // inclusive
    if (diffDays > MAX_RANGE_DAYS) return { kind: 'error', error: `range-exceeds-max (${diffDays} > ${MAX_RANGE_DAYS})` };
    return { kind: 'range', from, to };
  }

  if (daysRaw != null) {
    const days = Number.parseInt(daysRaw, 10);
    if (!Number.isFinite(days) || days < 1) return { kind: 'error', error: 'days-must-be-positive-int' };
    if (days > MAX_RANGE_DAYS) return { kind: 'error', error: `days-exceeds-max (${days} > ${MAX_RANGE_DAYS})` };
    return { kind: 'recent', days };
  }

  return { kind: 'recent', days: DEFAULT_DAYS };
}

async function runRollup(input: ParsedInput) {
  if (input.kind === 'recent') return rollupRecent(input.days);
  if (input.kind === 'range') return rollupRange(input.from, input.to);
  throw new Error(`invalid input kind: ${(input as { kind: string }).kind}`);
}

// POST /api/cron/rollup
// Called by scheduler with Bearer CRON_TOKEN. Rebuilds last 7 days rollup by
// default; accepts ?from=&to= or ?days=N for manual backfill.
export async function POST(req: Request) {
  const token = process.env.CRON_TOKEN || '';
  if (!token) return NextResponse.json({ ok: false, error: 'cron-not-configured' }, { status: 500 });
  const auth = req.headers.get('authorization') || '';
  if (auth !== `Bearer ${token}`) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });

  const input = parseInput(req);
  if (input.kind === 'error') return NextResponse.json({ ok: false, error: input.error }, { status: 400 });

  try {
    const startMs = Date.now();
    // P-B.5: rollup buckets every workspace by design → explicit system scope.
    const result = await runAsSystem(() => runRollup(input));
    // Dashboard v1 Phase A: advisory-lock skip is not an error — surface as ok w/ flag.
    return NextResponse.json({
      ok: true,
      input,
      durationMs: Date.now() - startMs,
      ...result,
    });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}

// GET — manual trigger for admin (auth via session). Same input shape as POST.
export async function GET(req: Request) {
  const { checkApiRole } = await import('@/lib/auth');
  const s = await checkApiRole('FOUNDER');
  if (s instanceof Response) return s;

  const input = parseInput(req);
  if (input.kind === 'error') return NextResponse.json({ ok: false, error: input.error }, { status: 400 });

  try {
    const startMs = Date.now();
    // P-B.5: rollup buckets every workspace by design → explicit system scope.
    const result = await runAsSystem(() => runRollup(input));
    return NextResponse.json({ ok: true, input, durationMs: Date.now() - startMs, ...result });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}

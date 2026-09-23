// PANDORA · daily STALE_DRAFT drift check.
// Cron: chạy 1 lần/ngày. Đếm PandoraDraft > 7 ngày CHƯA COMMIT + PENDING drafts,
// trả về counts. Không chặn CI (Jason O1).
//
// K-WHITEWASH Block 1 (D459): trước đây cron đẩy 1 Telegram tới kênh SECURITY
// riêng (owner-only) — kênh đó bị gỡ cùng tripwire. Endpoint vẫn trả drift counts
// (queryable); dev tiếp nhận có thể tự nối lại nhắc-drift qua một kênh chuẩn.
//
// Auth: Bearer CRON_TOKEN (giống các cron khác). External scheduler chạy:
//   curl -fsS -H "Authorization: Bearer $CRON_TOKEN" \
//        https://aff.luckycrm.net/api/cron/pandora-drift

import { NextResponse } from 'next/server';
import { listAllDrafts, computeDraftDrift } from '@/lib/pandora/drafts';
import { readAtlas } from '@/lib/pandora/atlas';

export const runtime = 'nodejs';
export const maxDuration = 60;

async function tick(): Promise<{ stale: number; pending: number }> {
  const atlas = readAtlas();
  const drafts = await listAllDrafts();
  const drift = computeDraftDrift(drafts, atlas.cards);
  const stales = drift.filter((d) => d.type === 'STALE_DRAFT');
  const pendings = drift.filter((d) => d.type === 'PENDING_DRAFT');
  return { stale: stales.length, pending: pendings.length };
}

async function handle(req: Request) {
  const token = process.env.CRON_TOKEN;
  const got = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
  if (!token || got !== token) {
    return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  }
  const out = await tick();
  return NextResponse.json({ ok: true, ...out });
}

// FIX-3: cron infra trong repo mix cả POST và GET (reports=POST/GET alias,
// heartbeat=GET). External scheduler thường cấu hình URL đơn giản → export GET
// để dùng chung với `curl -H "Authorization: Bearer $CRON_TOKEN"` (không cần -X POST).
export async function GET(req: Request) { return handle(req); }
export async function POST(req: Request) { return handle(req); }

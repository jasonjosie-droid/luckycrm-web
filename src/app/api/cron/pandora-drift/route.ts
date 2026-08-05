// PANDORA · daily STALE_DRAFT reminder.
// Cron: chạy 1 lần/ngày. Với mỗi PandoraDraft > 7 ngày CHƯA COMMIT → gửi Telegram
// tới SECURITY channel (SYSTEM-only, không lộ team). Không chặn CI (Jason O1).
//
// Auth: Bearer CRON_TOKEN (giống các cron khác). External scheduler chạy:
//   curl -fsS -H "Authorization: Bearer $CRON_TOKEN" \
//        https://aff.luckycrm.net/api/cron/pandora-drift

import { NextResponse } from 'next/server';
import { listAllDrafts, computeDraftDrift } from '@/lib/pandora/drafts';
import { readAtlas } from '@/lib/pandora/atlas';
import { dispatchSecurityAlert } from '@/lib/access-alert';

export const runtime = 'nodejs';
export const maxDuration = 60;

function escapeHtml(s: string) {
  return String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] || c));
}

async function tick(): Promise<{ stale: number; pending: number; sent: number }> {
  const atlas = readAtlas();
  const drafts = await listAllDrafts();
  const drift = computeDraftDrift(drafts, atlas.cards);
  const stales = drift.filter((d) => d.type === 'STALE_DRAFT');
  const pendings = drift.filter((d) => d.type === 'PENDING_DRAFT');

  if (stales.length === 0) return { stale: 0, pending: pendings.length, sent: 0 };

  const lines = [
    `⏳ <b>Pandora · ${stales.length} nháp quá 7 ngày chưa commit</b>`,
    '',
    ...stales.slice(0, 20).map((d) => `• <code>${escapeHtml(d.subject)}</code>`),
  ];
  if (stales.length > 20) lines.push(`… và ${stales.length - 20} nữa`);
  lines.push('', 'Mở /settings/pandora → tab Drift → filter STALE_DRAFT.');
  lines.push('Nhắc mỗi ngày cho tới khi commit (Jason chốt O1).');

  await dispatchSecurityAlert(lines.join('\n'));
  return { stale: stales.length, pending: pendings.length, sent: 1 };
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

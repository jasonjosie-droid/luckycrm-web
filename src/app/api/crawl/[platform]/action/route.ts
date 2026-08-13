// POST /api/crawl/[platform]/action — resume/pause 1 crawl job.
// Nt-3 P2.3 · Port from luckyads-extension (RESUME/PAUSE affiliate runs).
// Cancel đã có ở sibling /api/crawl/[platform]/cancel — endpoint này chỉ cover
// resume + pause. Worker loop polls CrawlJob.status mỗi vòng để nhận cue.
//
// Body: { jobId: string, action: 'resume' | 'pause' }.
// Trạng thái hợp lệ (allowed transitions):
//   pause:  status ∈ {queued, running}       → paused
//   resume: status === paused                → queued (worker re-picks)
// Mọi transition khác trả 409 conflict.

import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Action = 'resume' | 'pause';
const PAUSE_FROM = new Set(['queued', 'running']);
const RESUME_FROM = new Set(['paused']);

export async function POST(req: NextRequest, ctx: { params: Promise<{ platform: string }> }) {
  const { platform } = await ctx.params;
  const session = await getSession();
  const authResult = await checkCrawlApiRole('trigger', session);
  if (authResult instanceof Response) return authResult;

  const body = await req.json().catch(() => null) as { jobId?: string; action?: Action } | null;
  const jobId = body?.jobId?.trim();
  const action = body?.action;
  if (!jobId || (action !== 'resume' && action !== 'pause')) {
    return NextResponse.json({ ok: false, error: 'need { jobId, action: "resume"|"pause" }' }, { status: 400 });
  }

  const job = await prisma.crawlJob.findFirst({ where: { id: jobId, platform }, select: { id: true, status: true } });
  if (!job) return NextResponse.json({ ok: false, error: 'job-not-found' }, { status: 404 });

  const allowed = action === 'pause' ? PAUSE_FROM.has(job.status) : RESUME_FROM.has(job.status);
  if (!allowed) {
    return NextResponse.json({ ok: false, error: `cannot ${action} from status=${job.status}` }, { status: 409 });
  }

  const nextStatus = action === 'pause' ? 'paused' : 'queued';
  await prisma.crawlJob.update({ where: { id: job.id }, data: { status: nextStatus } });
  return NextResponse.json({ ok: true, jobId: job.id, status: nextStatus });
}

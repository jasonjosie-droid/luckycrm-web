// K-ADS-SCANNER-UX-EXTRACT · C5 workspace singleton banner + DELETE cancel.
// GET  → { active: null | { userId, userName, model, total, done, startedAt } }
// DELETE → abort active job (only starter or LEADER+)

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, getEffectiveRole, hasWsRole } from '@/lib/auth';
import { checkFeatureApi } from '@/lib/entitlements';
import { activeExtractJob, endExtractJob } from '@/lib/ads-scanner/extract-job-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const _gate = await checkFeatureApi('metaspy.ads-scanner');
  if (_gate instanceof Response) return _gate;
  const session = await requireSession();
  const { wsId } = await getEffectiveRole(session);
  if (!wsId) return NextResponse.json({ ok: true, active: null });

  const job = activeExtractJob(wsId);
  if (!job) return NextResponse.json({ ok: true, active: null });

  const user = await prisma.user.findUnique({ where: { id: job.userId }, select: { name: true } });
  return NextResponse.json({
    ok: true,
    active: {
      userId: job.userId,
      userName: user?.name ?? null,
      startedAt: job.startedAt,
      model: job.model,
      total: job.total,
      done: job.done,
      ok: job.ok,
      error: job.error,
      unextractable: job.unextractable,
      costUsd: job.costUsd,
      isSelf: job.userId === session.sub,
    },
  });
}

export async function DELETE() {
  const _gate = await checkFeatureApi('metaspy.ads-scanner');
  if (_gate instanceof Response) return _gate;
  const session = await requireSession();
  const { wsId } = await getEffectiveRole(session);
  if (!wsId) return NextResponse.json({ ok: false, error: 'no-workspace' }, { status: 400 });

  const job = activeExtractJob(wsId);
  if (!job) return NextResponse.json({ ok: false, error: 'no-active-job' }, { status: 404 });

  const isSelf = job.userId === session.sub;
  const canOverride = await hasWsRole(session, 'LEADER');
  if (!isSelf && !canOverride) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });

  endExtractJob(wsId);
  return NextResponse.json({ ok: true, cancelled: true });
}

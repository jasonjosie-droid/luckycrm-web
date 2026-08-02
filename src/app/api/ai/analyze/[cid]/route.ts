import { NextResponse } from 'next/server';
import { requireSession, hasWsRole, getEffectiveRole } from '@/lib/auth';
import { isCidVisible } from '@/lib/access';
import { audit, ipFromRequest } from '@/lib/audit';
import { generateAndStoreInsight } from '@/lib/ai/analyze';
import type { InsightKind } from '@/lib/ai/prompts';
import { PROVIDERS, type AiProvider } from '@/lib/ai/providers';

export const runtime = 'nodejs';
export const maxDuration = 60;

const ALLOWED: InsightKind[] = ['HEALTH', 'BUDGET', 'ANOMALY', 'SUMMARY'];

export async function POST(req: Request, { params }: { params: Promise<{ cid: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MEMBER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { cid } = await params;
  // P-C: only analyze a CID the caller can actually see (cross-workspace IDOR guard).
  if (!(await isCidVisible(session, cid))) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const kind = String(body?.kind || 'HEALTH').toUpperCase() as InsightKind;
  if (!ALLOWED.includes(kind)) return NextResponse.json({ ok: false, error: 'bad-kind' }, { status: 400 });

  const providerRaw = body?.provider ? String(body.provider).toLowerCase() : null;
  const provider: AiProvider | undefined = providerRaw && PROVIDERS.includes(providerRaw as AiProvider)
    ? (providerRaw as AiProvider)
    : undefined;

  try {
    const result = await generateAndStoreInsight({
      kind,
      cid,
      createdById: session.sub,
      provider,
      // N1 — enable key governance resolver + audit trail.
      // P-R3: pass EFFECTIVE workspace role (MASTERMIND for system super-user)
      // so the resolver's role gates match RBAC source of truth (R-D1/R6).
      session: { userId: session.sub, role: (await getEffectiveRole(session)).wsRole ?? '' },
      endpoint: `analyze/${cid}`,
    });
    await audit(session, {
      action: 'AI.GENERATE',
      target: 'account',
      targetId: cid,
      meta: { kind, provider: result.meta.provider, model: result.meta.model, tokensIn: result.meta.tokensIn, tokensOut: result.meta.tokensOut },
      ip: ipFromRequest(req),
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const msg = String((err as Error).message || err);
    if (msg === 'cid-not-found') return NextResponse.json({ ok: false, error: 'cid-not-found' }, { status: 404 });
    if (msg === 'no-anthropic-key') return NextResponse.json({ ok: false, error: 'AI provider chưa cấu hình (set ANTHROPIC_API_KEY trong .env)' }, { status: 400 });
    // N1 — surface AI_KEY_UNAVAILABLE with 403 + rõ ràng cho user.
    if ((err as { code?: string })?.code === 'AI_KEY_UNAVAILABLE') {
      return NextResponse.json({ ok: false, error: msg, code: 'AI_KEY_UNAVAILABLE' }, { status: 403 });
    }
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

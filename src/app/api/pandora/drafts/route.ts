// PANDORA · GET/PUT/DELETE /api/pandora/drafts
// Gate: checkElevatedApi → opaque 404 for anyone not SYSTEM (records probe).
// GET returns ALL drafts so a follow-up Claude session can commit them in bulk to
// lucky-crm/docs/pandora/<nodeId>.md (see DATA_CONTRACT §2, Rule 13).

import { NextResponse } from 'next/server';
import { checkElevatedApi } from '@/lib/auth';
import {
  listAllDrafts,
  upsertDraft,
  deleteDraft,
  draftsToPreview,
  DraftPreview,
} from '@/lib/pandora/drafts';
import { readAtlas } from '@/lib/pandora/atlas';
import { isValidNodeId } from '@/lib/pandora/node-id';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const gate = await checkElevatedApi('/api/pandora/drafts');
  if (gate instanceof Response) return gate;

  const drafts = await listAllDrafts();
  const atlas = readAtlas();
  const previews: DraftPreview[] = draftsToPreview(drafts, atlas.cards);
  return NextResponse.json({ ok: true, drafts: previews, count: previews.length });
}

export async function PUT(req: Request) {
  const gate = await checkElevatedApi('/api/pandora/drafts');
  if (gate instanceof Response) return gate;
  const session = gate;

  const body = (await req.json().catch(() => null)) as {
    nodeId?: unknown;
    body?: unknown;
    baseHash?: unknown;
  } | null;
  if (!body) return NextResponse.json({ ok: false, error: 'bad-body' }, { status: 400 });
  if (!isValidNodeId(body.nodeId)) {
    return NextResponse.json({ ok: false, error: 'invalid-nodeId' }, { status: 400 });
  }
  if (typeof body.body !== 'string') {
    return NextResponse.json({ ok: false, error: 'body-required' }, { status: 400 });
  }
  const baseHash =
    body.baseHash == null || body.baseHash === ''
      ? null
      : typeof body.baseHash === 'string'
        ? body.baseHash
        : null;
  const row = await upsertDraft(body.nodeId as string, body.body, baseHash, session.sub);
  return NextResponse.json({
    ok: true,
    draft: {
      nodeId: row.nodeId,
      editedAt: row.editedAt.toISOString(),
      baseHash: row.baseHash,
    },
  });
}

export async function DELETE(req: Request) {
  const gate = await checkElevatedApi('/api/pandora/drafts');
  if (gate instanceof Response) return gate;

  const url = new URL(req.url);
  let nodeId = url.searchParams.get('nodeId') ?? '';
  if (!nodeId) {
    const body = (await req.json().catch(() => null)) as { nodeId?: unknown } | null;
    if (body && typeof body.nodeId === 'string') nodeId = body.nodeId;
  }
  if (!isValidNodeId(nodeId)) {
    return NextResponse.json({ ok: false, error: 'invalid-nodeId' }, { status: 400 });
  }
  const r = await deleteDraft(nodeId);
  return NextResponse.json({ ok: true, ...r });
}

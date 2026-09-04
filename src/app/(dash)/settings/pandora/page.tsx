import { requireSystem } from '@/lib/auth';
import { readAtlasWithDrafts } from '@/lib/pandora/atlas-runtime';
import { listAllDrafts, draftsToPreview } from '@/lib/pandora/drafts';
import PandoraClient from './PandoraClient';
import { Icon } from '@/components/shell/icons';

export const dynamic = 'force-dynamic';

export default async function PandoraPage() {
  // R3-D2 (P1): SYSTEM-only. Non-SYSTEM → recordProbe + notFound() (opaque 404).
  await requireSystem('/settings/pandora');

  const atlas = await readAtlasWithDrafts();
  // P2: fetch drafts server-side so first paint already shows the badges/live body.
  const draftRows = await listAllDrafts().catch(() => []);
  const drafts = draftsToPreview(draftRows, atlas.cards);

  return (
    <div className="max-w-6xl mx-auto">
      <h1 className="text-2xl font-strong mb-1 inline-flex items-center gap-2"><Icon name="explore" size={22} /> Pandora — bản đồ + máy dò lệch</h1>
      <p className="muted text-sm mb-4">
        Sinh bởi <code>scripts/pandora-atlas.mjs</code> lúc build. Không sửa tay.
        Trang gần trống lúc này = <strong>chủ ý</strong>: chỉ có inventory + drift đỏ.
        Card sẽ viết ở phase sau.
      </p>
      <div className="text-xs muted mb-4">
        <span>Snapshot: {atlas.generatedAt || '—'}</span>
        <span className="ml-3">gitSha: <code>{atlas.gitSha || '—'}</code></span>
      </div>
      <PandoraClient atlas={atlas} initialDrafts={drafts} />
    </div>
  );
}

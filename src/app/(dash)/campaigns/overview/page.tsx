// Project Cockpit · Phase D bước 15-19 (2026-08-11 · L01-mix).
//
// 🟥 IA/N1b-2 (2026-08-12): body cockpit view TÁCH sang
//    src/components/cockpit/OfferCockpitView.tsx để tab Cockpit của
//    /projects/[id] tái dùng CÙNG components (luật mẹ [[second-copy-always-drifts]]).
//    File này giữ:
//      · Landing view (chưa chọn project — chọn từ danh sách).
//      · Workspace resolution + error handling + redirect.
//      · Delegate cockpit render sang <OfferCockpitView showBadgeWt basePath="/campaigns/overview">.
//    Sẽ được chuyển thành redirect ở N1b-3 (§3 bảng deep-link).
//
// Xem: PLAN.md §4-PhaseD · DATA_CONTRACT.md §4/§5/§5b · BILLING_CANON.md.
// Layout: plans/20260805-campaigns-cockpit/mockups/COCKPIT_FINAL_L01mix.html.

import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/auth';
import { resolveActiveWorkspace } from '@/lib/workspace';
import { getSystemRootWorkspaceId } from '@/lib/lpp-auth';
import { getViewMode } from '@/lib/view-mode';
import { prisma } from '@/lib/db';
import { OfferCockpitView } from '@/components/cockpit/OfferCockpitView';
import { Card, Tag } from '@/components/cockpit/CockpitPrimitives';

export const dynamic = 'force-dynamic';

// ─── URL helpers ────────────────────────────────────────────────────────────

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function firstParam(sp: Record<string, string | string[] | undefined>, key: string): string | null {
  const v = sp[key];
  if (Array.isArray(v)) return v[0] ?? null;
  return v ?? null;
}

function paramsSourceOf(sp: Record<string, string | string[] | undefined>) {
  return {
    get(key: string) {
      return firstParam(sp, key);
    },
  };
}

// ─── Landing helpers ────────────────────────────────────────────────────────
//
// 🟥 D4 · ô tìm kiếm khớp `projectCode` LẪN `landingDomain` (case-insensitive).

type ProjectPick = {
  id: number;
  offerName: string;
  landingDomain: string;
  projectCode: string | null;
  niche: string | null;
  stage: string | null;
  regStatus: string | null;
  refCount: number;
};

async function loadProjectsForLanding(
  workspaceIds: number[],
  query: string | null,
): Promise<ProjectPick[]> {
  const where: import('@prisma/client').Prisma.AffiliateOfferWhereInput = {
    parentOfferId: null,
    ...(workspaceIds.length ? { workspaceId: { in: workspaceIds } } : {}),
  };
  if (query && query.trim()) {
    const q = query.trim();
    where.OR = [
      { projectCode: { contains: q, mode: 'insensitive' } },
      { landingDomain: { contains: q, mode: 'insensitive' } },
      { offerName: { contains: q, mode: 'insensitive' } },
    ];
  }
  const rows = await prisma.affiliateOffer.findMany({
    where,
    select: {
      id: true,
      offerName: true,
      landingDomain: true,
      projectCode: true,
      niche: true,
      stage: true,
      regStatus: true,
      _count: { select: { childOffers: true } },
    },
    orderBy: [{ offerName: 'asc' }],
    take: 100,
  });
  return rows.map((r) => ({
    id: r.id,
    offerName: r.offerName,
    landingDomain: r.landingDomain,
    projectCode: r.projectCode,
    niche: r.niche,
    stage: r.stage,
    regStatus: r.regStatus,
    refCount: r._count.childOffers,
  }));
}

// ─── Main page ──────────────────────────────────────────────────────────────

export default async function ProjectCockpitPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const session = await requireSession();

  // Workspace (PLAN §2 mục 8 · dùng resolveActiveWorkspace, KHÔNG readWorkspaceCookie thô).
  let workspaceIds: number[] = [];
  if (session.isSystem) {
    const root = await getSystemRootWorkspaceId();
    const vm = await getViewMode(session);
    if (vm !== 'all' && root) workspaceIds = [root];
  } else {
    try {
      const ws = await resolveActiveWorkspace(session);
      if (ws) workspaceIds = [ws.id];
    } catch {
      redirect('/limbo');
    }
  }

  // IA/N0 (2026-08-12): local var `projectId*` → `offerId*`. Query param `p=`
  // (URL contract) giữ nguyên deep-link đã chia sẻ.
  const offerIdRaw = firstParam(sp, 'p');
  const offerIdNum = offerIdRaw ? Number(offerIdRaw) : null;
  const validOfferId = offerIdNum != null && Number.isFinite(offerIdNum) && offerIdNum > 0 ? offerIdNum : null;

  // ── Landing view: chưa chọn project ──
  if (validOfferId == null) {
    const q = firstParam(sp, 'q');
    const projects = await loadProjectsForLanding(workspaceIds, q);
    return (
      <div className="mx-auto max-w-[1560px] px-5 py-4 pb-16 text-primary">
        <div className="mb-4">
          <h1 className="text-[22px] font-semibold text-primary">Project Cockpit</h1>
          <p className="text-[13px] text-secondary mt-1">
            Chọn dự án để mở bảng điều khiển L01-mix (W02 · 5 KPI hero · W12-bridge · W13 · W22 · W14/15/18 · W09).
          </p>
        </div>
        <form action="/campaigns/overview" method="get" className="mb-4 flex gap-2 items-center max-w-xl">
          <input
            type="text"
            name="q"
            defaultValue={q ?? ''}
            placeholder="Tìm theo mã dự án (SC, BI…) hoặc domain (scispace.com)"
            className="flex-1 px-3 py-2 border border-input rounded-lg text-sm bg-surface-panel text-primary focus:outline-none focus:ring-2 focus:ring-focus"
          />
          <button
            type="submit"
            className="px-4 py-2 bg-action-primary text-on-solid rounded-lg text-sm font-medium hover:bg-action-primary-hover"
          >
            Tìm
          </button>
        </form>

        {projects.length === 0 ? (
          <Card className="p-6 text-center text-secondary text-sm">
            Không có dự án nào khớp <b className="text-primary">{q ?? '(trống)'}</b>. Kiểm mã dự án hoặc domain.
          </Card>
        ) : (
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="bg-surface-raised text-[11px] uppercase tracking-wide text-secondary">
                    <th className="text-left px-3 py-2 font-medium border-b border-decorative">Mã</th>
                    <th className="text-left px-3 py-2 font-medium border-b border-decorative">Tên</th>
                    <th className="text-left px-3 py-2 font-medium border-b border-decorative">Domain</th>
                    <th className="text-left px-3 py-2 font-medium border-b border-decorative">Ngách</th>
                    <th className="text-left px-3 py-2 font-medium border-b border-decorative">Giai đoạn</th>
                    <th className="text-right px-3 py-2 font-medium border-b border-decorative">Ref</th>
                  </tr>
                </thead>
                <tbody>
                  {projects.map((p) => (
                    <tr key={p.id} className="hover:bg-surface-raised">
                      <td className="px-3 py-2 border-b border-subtle font-mono text-[12px]">{p.projectCode ?? '—'}</td>
                      <td className="px-3 py-2 border-b border-subtle">
                        <a href={`/campaigns/overview?p=${p.id}`} className="text-link hover:underline font-medium">
                          {p.offerName}
                        </a>
                      </td>
                      <td className="px-3 py-2 border-b border-subtle text-secondary">{p.landingDomain || '—'}</td>
                      <td className="px-3 py-2 border-b border-subtle text-secondary">{p.niche ?? '—'}</td>
                      <td className="px-3 py-2 border-b border-subtle">
                        {p.stage ? <Tag tone={p.stage === 'Scale' ? 'good' : 'info'}>{p.stage}</Tag> : <span className="text-secondary">—</span>}
                      </td>
                      <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{p.refCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    );
  }

  // ── Cockpit view: đã chọn project ──
  const refIdRaw = firstParam(sp, 'r');
  const refId = refIdRaw && Number.isFinite(Number(refIdRaw)) && Number(refIdRaw) > 0 ? Number(refIdRaw) : null;

  // Error handling (MembershipInactiveError · COCKPIT_PROJECT_NOT_FOUND ·
  // COCKPIT_REF_NOT_IN_PROJECT) nằm TRONG <OfferCockpitView>. Try/catch quanh
  // JSX async server component KHÔNG bắt được — component tự gọi redirect().
  return (
    <OfferCockpitView
      session={session}
      offerId={validOfferId}
      refId={refId}
      workspaceIds={workspaceIds}
      searchParamsSource={paramsSourceOf(sp)}
      showBadgeWt={true}
      basePath="/campaigns/overview"
      totalRefHref={`/campaigns/overview?p=${validOfferId}`}
      buildRefHref={(r) => `/campaigns/overview?p=${validOfferId}&r=${r}`}
      notFoundHref="/campaigns/overview"
    />
  );
}

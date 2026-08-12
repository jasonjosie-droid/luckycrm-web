// Project Cockpit · Phase D bước 15-19 (2026-08-11 · L01-mix).
//
// 🟥 XOÁ toàn bộ mock Google Ads cũ (DAYHOUR_PATTERN · KEYWORDS_ROWS · TEAM_ROWS · số hardcode).
// 🟥 7 widget Google Ads (Devices · Demographics · Day&hour · Searches · Keyword · Recommendation · Expert Help)
//    → PLAN §3 NGOÀI phạm vi vì KHÔNG có nguồn dữ liệu trong LKCRM (parser LPP không kéo).
// 🟥 Dùng VAI TRÒ Tier 2 (PLAN §2 mục 7) — CẤM class Tier 1, CẤM hex trong file này.
//
// Kiến trúc:
//   - RSC (file này): session · workspace · Prisma query cho W22/W14 cards/W16 comm-by-period + W15 team ·
//     gọi fetchCockpitData (đã maskPayload) → nhận payload cockpit
//   - Client widgets: TimeframeControl (đã có · timeframe-v2) · ExplainButton (topic=billing-canon · MDX)
//
// Xem: PLAN.md §4-PhaseD · DATA_CONTRACT.md §4/§5/§5b · BILLING_CANON.md.
// Layout: plans/20260805-campaigns-cockpit/mockups/COCKPIT_FINAL_L01mix.html.

import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/auth';
import { resolveActiveWorkspace } from '@/lib/workspace';
import { getSystemRootWorkspaceId } from '@/lib/lpp-auth';
import { getViewMode } from '@/lib/view-mode';
import { visibleAccountsFilter } from '@/lib/access';
import { getEffectiveRole } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { fetchCockpitData, MembershipInactiveError } from '@/lib/cockpit/fetch-data';
import { parseTimeframeParam } from '@/lib/dashboard/timeframe';
import { latestMetricPerCampaign } from '@/lib/analytics/campaign-metric-latest';
import { earnedMonthOf } from '@/lib/analytics/earned-month';
import { num } from '@/lib/dashboard/compute-metrics';
import TimeframeControl from '../../dashboard/widgets/TimeframeControl';
import ExplainButton from '@/components/ExplainButton';
import type { CockpitPayload } from '@/lib/cockpit/types';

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

function fmtUsd(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  const sign = n < 0 ? '−' : '';
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}$${abs.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  return `${sign}$${abs.toFixed(2)}`;
}

function fmtCount(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return n.toLocaleString('en-US');
}

function fmtPct(n: number | null | undefined, digits = 2): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return `${n.toFixed(digits)}%`;
}

function fmtRoi(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return `${n.toFixed(2)}x`;
}

// ─── W22 · Campaigns theo project/ref (latest-per-campaign) ─────────────────
//
// 🟥 CANH: KHÔNG SUM(CampaignDailyMetric.cost) — cột đó là snapshot lặp (khối
// S · [[campaign-daily-metric-is-snapshot]]). Dùng latestMetricPerCampaign().
// Đã dùng latest-per-campaign thì cột không còn là "chi tiêu theo ngày" — nói
// đúng nhãn "Chi tiêu (luỹ kế)" hoặc bỏ; TUYỆT ĐỐI không giữ nhãn cũ cho số
// khác nghĩa.
//
// 🟥 KHÔNG hiện hoa hồng ở cấp campaign (Jason chốt 11/08 · D block):
// CommissionEntry chỉ có affiliateOfferId + matchedCid, KHÔNG có campaignId →
// muốn xuống campaign phải pro-rata, mà INV-1/DATA_CONTRACT §1 CẤM pro-rata.

type CampaignRow = {
  id: number;
  campaignName: string;
  status: string | null;
  biddingStrategyType: string | null;
  currency: string | null;
  costCumulative: number | null;   // native currency luỹ kế (latest snapshot) · null khi không có metric
  clicks: number | null;           // null = "không có dữ liệu"; 0 = "đo được và bằng 0" (CANON §4b)
  impressions: number | null;
  cpcNative: number | null;        // native cost/clicks — null khi clicks null/0
};

async function loadCampaignsForProject(
  accountIds: number[],
): Promise<CampaignRow[]> {
  if (accountIds.length === 0) return [];
  // 🟥 latestMetricPerCampaign — MỘT NGUỒN cho luật S1, KHÔNG chép logic inline
  // ([[second-copy-always-drifts]] · [[campaign-daily-metric-is-snapshot]]).
  // Query FLAT rồi gộp bằng helper (cùng pattern rollup.ts:173 · reports.ts:62 ·
  // widget-data.ts). Nếu inline orderBy + [0] ở đây, guard hiện tại (4 call-site
  // ghim) không kêu — nhưng phiên sau mở rộng sẽ dựng bản thứ 3, đó chính là ca
  // luật mẹ định chặn.
  const [campaigns, metricRowsRaw] = await Promise.all([
    prisma.campaign.findMany({
      where: { accountId: { in: accountIds } },
      select: {
        id: true,
        campaignName: true,
        status: true,
        biddingStrategyType: true,
        currency: true,
      },
      take: 500,
    }),
    prisma.campaignDailyMetric.findMany({
      where: { campaign: { accountId: { in: accountIds } } },
      select: { campaignId: true, date: true, cost: true, clicks: true, impressions: true },
      take: 20_000,
    }),
  ]);
  const latest = latestMetricPerCampaign(metricRowsRaw, (r) => r.campaignId);
  const byCampaign = new Map<number, (typeof latest)[number]>();
  for (const m of latest) byCampaign.set(m.campaignId, m);
  const out: CampaignRow[] = campaigns.map((c) => {
    const m = byCampaign.get(c.id);
    // 🟥 null-preserving (CANON §4b · 2026-08-11): không có metric ⇒ null,
    // KHÔNG coerce về 0. UI hiện "—" cho null, "0" chỉ khi thật sự đo được 0.
    const costCumulative = m ? num(m.cost) : null;
    const clicks = m?.clicks ?? null;
    const impressions = m?.impressions ?? null;
    return {
      id: c.id,
      campaignName: c.campaignName,
      status: c.status,
      biddingStrategyType: c.biddingStrategyType,
      currency: c.currency,
      costCumulative,
      clicks,
      impressions,
      cpcNative: clicks != null && clicks > 0 && costCumulative != null ? costCumulative / clicks : null,
    };
  });
  // Sort desc theo chi phí luỹ kế native (native mixed currency là sự thật;
  // W22 chỉ để so tương đối trong ngữ cảnh 1 CID/ref, không cộng cross-currency).
  out.sort((a, b) => (b.costCumulative ?? 0) - (a.costCumulative ?? 0));
  return out.slice(0, 30);
}

// ─── W14 · Cards theo kỳ MỚI NHẤT của từng CID ──────────────────────────────
//
// 🟥 D15 · Jason CHỐT 2026-08-10: MỌI vai trò thấy cards (SYSTEM · FOUNDER ·
// LEADER · MEMBER). KHÔNG gác moneyVisible, KHÔNG mask ở đây. Xem DATA_CONTRACT §5b.

type CardEntry = { brand: string; last4: string; lastSeen: string | null };
type CidCards = { cid: string; cards: CardEntry[]; lastPeriod: string | null };

async function loadCidCards(
  accountIds: number[],
  workspaceIds: number[],
): Promise<Map<string, CidCards>> {
  if (accountIds.length === 0) return new Map();
  // Đơn giản: lấy tất cả period của các account, group theo CID + chọn kỳ mới nhất.
  const rows = await prisma.accountStatementPeriod.findMany({
    where: {
      accountId: { in: accountIds },
      ...(workspaceIds.length ? { workspaceId: { in: workspaceIds } } : {}),
    },
    select: { cid: true, year: true, month: true, cards: true },
    orderBy: [{ year: 'desc' }, { month: 'desc' }],
    take: 500,
  });
  const map = new Map<string, CidCards>();
  for (const r of rows) {
    if (map.has(r.cid)) continue; // kỳ đầu tiên gặp = mới nhất (order desc)
    const cards: CardEntry[] = Array.isArray(r.cards)
      ? (r.cards as unknown as CardEntry[]).filter(
          (c) => c && typeof c === 'object' && typeof c.brand === 'string' && typeof c.last4 === 'string',
        )
      : [];
    map.set(r.cid, {
      cid: r.cid,
      cards,
      lastPeriod: `${r.year}-${String(r.month).padStart(2, '0')}`,
    });
  }
  return map;
}

// ─── W16 · Dòng hoa hồng theo kỳ (grouped by earnedMonth × status) ──────────

type CommByPeriod = {
  earnedMonth: string;
  status: string;
  grossUsd: number;
  count: number;
  lastReceivedAt: Date | null;
};

async function loadCommissionByPeriod(offerIds: number[]): Promise<CommByPeriod[]> {
  if (offerIds.length === 0) return [];
  const rows = await prisma.commissionEntry.findMany({
    where: { affiliateOfferId: { in: offerIds } },
    select: {
      earnedMonth: true,
      entryDate: true,
      status: true,
      grossAmount: true,
      currency: true,
      receivedAt: true,
    },
    take: 2000,
  });
  const map = new Map<string, CommByPeriod>();
  for (const r of rows) {
    if ((r.currency || '').toUpperCase() !== 'USD') continue;
    const em = earnedMonthOf({ earnedMonth: r.earnedMonth, entryDate: r.entryDate });
    const key = `${em}|${r.status}`;
    const prev = map.get(key);
    const gross = num(r.grossAmount);
    if (!prev) {
      map.set(key, {
        earnedMonth: em,
        status: r.status,
        grossUsd: gross,
        count: 1,
        lastReceivedAt: r.receivedAt,
      });
    } else {
      prev.grossUsd += gross;
      prev.count += 1;
      if (r.receivedAt && (!prev.lastReceivedAt || r.receivedAt > prev.lastReceivedAt)) {
        prev.lastReceivedAt = r.receivedAt;
      }
    }
  }
  const out = [...map.values()];
  // Sort: earnedMonth desc, status stable
  out.sort((a, b) => (a.earnedMonth < b.earnedMonth ? 1 : a.earnedMonth > b.earnedMonth ? -1 : a.status.localeCompare(b.status)));
  return out.slice(0, 20);
}

// ─── W15 · Team leaderboard (LEADER+) ───────────────────────────────────────

type TeamRow = {
  employeeId: number;
  name: string;
  refCount: number;
  cidCount: number;
};

async function loadTeamLeaderboard(
  refIds: number[],
): Promise<TeamRow[]> {
  if (refIds.length === 0) return [];
  const refs = await prisma.affiliateOffer.findMany({
    where: { id: { in: refIds }, assignedEmployeeId: { not: null } },
    select: {
      assignedEmployeeId: true,
      assignedEmployee: { select: { id: true, name: true } },
      assignedAccounts: { select: { id: true } },
    },
  });
  const byEmp = new Map<number, TeamRow>();
  for (const r of refs) {
    if (!r.assignedEmployee || r.assignedEmployeeId == null) continue;
    const key = r.assignedEmployeeId;
    const prev = byEmp.get(key);
    const cidCount = r.assignedAccounts.length;
    if (!prev) {
      byEmp.set(key, {
        employeeId: key,
        name: r.assignedEmployee.name,
        refCount: 1,
        cidCount,
      });
    } else {
      prev.refCount += 1;
      prev.cidCount += cidCount;
    }
  }
  return [...byEmp.values()].sort((a, b) => b.cidCount - a.cidCount);
}

// ─── Landing (chưa chọn project) ─────────────────────────────────────────────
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

// ─── Reusable little cells (Server components — không dùng hooks) ───────────

function Tag({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: 'good' | 'bad' | 'warn' | 'info' | 'neutral' }) {
  // Tone → cặp bg+fg (theme-guard §1b hợp đồng cặp)
  const cls =
    tone === 'good' ? 'bg-status-good-bg text-status-good-fg'
    : tone === 'bad' ? 'bg-status-bad-bg text-status-bad-fg'
    : tone === 'warn' ? 'bg-status-warn-bg text-status-warn-fg'
    : tone === 'info' ? 'bg-status-info-bg text-status-info-fg'
    : 'bg-surface-sunken text-secondary';
  return (
    <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-medium ${cls}`}>{children}</span>
  );
}

function Card({ children, wt, className = '' }: { children: React.ReactNode; wt?: string; className?: string }) {
  return (
    <div className={`relative bg-surface-panel border border-decorative rounded-xl ${className}`}>
      {wt && (
        <span
          aria-hidden="true"
          className="absolute -top-2 right-2 bg-badge-good text-on-solid text-[9px] font-mono px-1.5 py-px rounded z-10"
        >
          {wt}
        </span>
      )}
      {children}
    </div>
  );
}

function CardHead({ title, sub, right }: { title: React.ReactNode; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="px-3.5 py-2.5 border-b border-decorative flex justify-between items-center gap-2 flex-wrap text-[13px] font-semibold text-primary">
      <span className="flex items-center gap-2 flex-wrap">
        {title}
        {sub && <span className="text-[11px] font-normal text-secondary">{sub}</span>}
      </span>
      {right}
    </div>
  );
}

// KPI tile — 5 màu (4 dùng vai trò status/badge có nghĩa, 1 dùng chart-series
// cho tile "độ tươi dữ liệu" — không mang nghĩa tốt/xấu).
function KpiTile({
  wt,
  label,
  value,
  sub,
  splits,
  tone,
}: {
  wt: string;
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  splits?: React.ReactNode[];
  tone: 'action' | 'info' | 'good' | 'bad' | 'neutral';
}) {
  // Nền + chữ đi theo cặp Tier 2 đã kiểm sẵn (theme-guard §1b).
  const bgFg =
    tone === 'action' ? 'bg-action-primary text-on-solid'
    : tone === 'info' ? 'bg-badge-info text-on-solid'
    : tone === 'good' ? 'bg-badge-good text-on-solid'
    : tone === 'bad' ? 'bg-badge-bad text-on-solid'
    : 'bg-surface-sunken text-primary';
  const subCls = tone === 'neutral' ? 'text-secondary' : 'text-on-solid/85';
  return (
    <div className={`relative rounded-xl p-4 min-h-[132px] flex flex-col ${bgFg}`}>
      <span
        aria-hidden="true"
        className="absolute -top-2 right-2 bg-badge-good text-on-solid text-[9px] font-mono px-1.5 py-px rounded z-10"
      >
        {wt}
      </span>
      <div className={`text-[11px] uppercase tracking-wide mb-1.5 ${subCls}`}>{label}</div>
      <div className="text-[29px] font-semibold leading-tight tabular-nums">{value}</div>
      {sub && <div className={`text-[11.5px] mt-1 ${subCls}`}>{sub}</div>}
      {splits && splits.length > 0 && (
        <div className={`flex gap-2.5 mt-auto pt-2 text-[10.5px] flex-wrap border-t ${tone === 'neutral' ? 'border-decorative' : 'border-white/20'} ${subCls}`}>
          {splits.map((s, i) => (
            <span key={i}>{s}</span>
          ))}
        </div>
      )}
    </div>
  );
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
  const { timeframe } = parseTimeframeParam(paramsSourceOf(sp));

  let payload: CockpitPayload;
  try {
    payload = await fetchCockpitData(session, { offerId: validOfferId, refId, timeframe });
  } catch (err) {
    if (err instanceof MembershipInactiveError) redirect('/limbo');
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.startsWith('COCKPIT_PROJECT_NOT_FOUND') || msg.startsWith('COCKPIT_REF_NOT_IN_PROJECT')) {
      redirect('/campaigns/overview');
    }
    throw err;
  }

  const { header, refs, cids, inv1, scope } = payload;
  const isRefView = 'refId' in header;
  const projectHeader = !isRefView ? (header as import('@/lib/cockpit/types').CockpitProjectHeader) : null;

  // Load thêm data cho W22/W14/W16/W15 song song (không nằm trong CockpitPayload).
  // W22: campaigns thuộc CID trong scope hiện tại (dùng accountsFilter đã có).
  const accs = await prisma.googleAdsAccount.findMany({
    where: {
      ...(await visibleAccountsFilter(session)),
      cid: { in: cids.map((c) => c.cid) },
    },
    select: { id: true, cid: true, affiliateOfferId: true },
  });
  const accountIds = accs.map((a) => a.id);

  // Fetch team + team-visibility (LEADER+ theo D8).
  const { wsRole } = await getEffectiveRole(session);
  const canSeeTeam = wsRole === 'SYSTEM' || wsRole === 'FOUNDER' || wsRole === 'OWNER' || wsRole === 'LEADER' || wsRole === 'ADMIN' || wsRole === 'MANAGER';

  const refIdsForData = isRefView ? [(header as import('@/lib/cockpit/types').CockpitRefRow).refId] : (refs?.map((r) => r.refId) ?? []);
  const offerIdsForComm = [validOfferId, ...refIdsForData];

  const [campaigns, cidCards, commByPeriod, team] = await Promise.all([
    loadCampaignsForProject(accountIds),
    loadCidCards(accountIds, workspaceIds),
    loadCommissionByPeriod(offerIdsForComm),
    canSeeTeam ? loadTeamLeaderboard(refIdsForData) : Promise.resolve([] as TeamRow[]),
  ]);

  // ── Derived visuals ──
  const totalCommAccrual = header.commAccrualUsd;
  const totalCommCash = header.commCashUsd;
  const cashPL = header.cashPLUsd;
  const accrualPL = header.accrualPLUsd;
  const pnlTone: 'bad' | 'good' = accrualPL != null && accrualPL < 0 ? 'bad' : 'good';
  const cidCount = isRefView ? (header as import('@/lib/cockpit/types').CockpitRefRow).cidCount : projectHeader?.cidCount ?? 0;
  const refCount = isRefView ? 1 : projectHeader?.refCount ?? 0;

  // Data freshness — kỳ mới nhất trong cidCards.
  let latestPeriodStr: string | null = null;
  for (const c of cidCards.values()) {
    if (c.lastPeriod && (!latestPeriodStr || c.lastPeriod > latestPeriodStr)) latestPeriodStr = c.lastPeriod;
  }

  const moneyAxisNote =
    scope.moneyAxis === 'cumulative'
      ? 'Luỹ kế toàn thời — KHÔNG đổi theo khung thời gian'
      : 'Theo kỳ đã chọn';

  return (
    <div className="mx-auto max-w-[1560px] px-5 py-4 pb-16 text-primary">
      {/* Thanh trên: search + ref switcher + timeframe */}
      <div className="flex justify-between mb-3 gap-3 flex-wrap items-center">
        <form action="/campaigns/overview" method="get" className="flex items-center gap-2 bg-surface-panel border border-decorative rounded-full px-4 py-2 min-w-[280px] flex-1 max-w-[460px]">
          <span aria-hidden="true" className="text-secondary">🔎</span>
          <input
            type="text"
            name="q"
            defaultValue=""
            placeholder="Đổi dự án — mã hoặc domain"
            className="flex-1 bg-transparent border-0 outline-none text-[13px] text-primary"
          />
          <span className="font-mono text-[11px] bg-surface-sunken text-secondary px-1.5 py-0.5 rounded">W01</span>
        </form>
        <div className="flex items-center gap-3 flex-wrap">
          {/* Ref switcher (W13 head) — link-based, no client state */}
          {!isRefView && refs && refs.length > 0 && (
            <div className="inline-flex border border-decorative rounded-lg overflow-hidden text-[12px] bg-surface-panel">
              <a
                href={`/campaigns/overview?p=${validOfferId}`}
                className={
                  refId == null
                    ? 'px-3 py-1.5 bg-action-primary text-on-solid font-semibold'
                    : 'px-3 py-1.5 text-secondary hover:bg-surface-raised'
                }
              >
                Tổng {refs.length} ref
              </a>
              {refs.slice(0, 6).map((r) => (
                <a
                  key={r.refId}
                  href={`/campaigns/overview?p=${validOfferId}&r=${r.refId}`}
                  className="px-3 py-1.5 text-secondary hover:bg-surface-raised border-l border-decorative"
                >
                  {r.refCode ? `?via=${r.refCode}` : `ref#${r.refId}`}
                </a>
              ))}
              {refs.length > 6 && <span className="px-3 py-1.5 text-secondary border-l border-decorative">+{refs.length - 6}</span>}
            </div>
          )}
          {isRefView && (
            <a
              href={`/campaigns/overview?p=${validOfferId}`}
              className="text-[12px] text-link hover:underline"
            >
              ← Quay lại tổng ref
            </a>
          )}
          <TimeframeControl showCompare={false} />
          <ExplainButton topic="billing-canon" />
          <span className="font-mono text-[11px] bg-surface-sunken text-secondary px-1.5 py-0.5 rounded">W10</span>
        </div>
      </div>

      {/* HÀNG 1: W02 (identity) + W07 (EPC gauge) */}
      <div className="grid gap-3 mb-3 lg:grid-cols-[1fr_400px]">
        {/* W02 · Identity */}
        <Card className="p-4.5 pl-5 border-l-4 border-l-action-primary" wt="W02">
          <h2 className="text-[30px] font-semibold text-primary flex items-center gap-2.5 flex-wrap leading-tight">
            {isRefView
              ? (header as import('@/lib/cockpit/types').CockpitRefRow).offerName
              : projectHeader?.offerName}
            {projectHeader?.projectCode && (
              <span className="font-mono text-[15px] bg-surface-sunken text-secondary px-2.5 py-0.5 rounded">{projectHeader.projectCode}</span>
            )}
            {projectHeader?.regStatus && (
              <Tag tone={projectHeader.regStatus === 'Approved' ? 'good' : projectHeader.regStatus === 'Rejected' ? 'bad' : 'warn'}>{projectHeader.regStatus}</Tag>
            )}
            {projectHeader?.stage && <Tag tone={projectHeader.stage === 'Scale' ? 'warn' : 'info'}>{projectHeader.stage}</Tag>}
          </h2>
          <div className="text-secondary text-[17px] mt-2.5 flex gap-2.5 flex-wrap items-center leading-relaxed">
            {projectHeader?.niche && <span>Ngách <b className="text-primary">{projectHeader.niche}</b></span>}
            {projectHeader?.landingDomain && (
              <>
                <span aria-hidden="true" className="text-decorative">·</span>
                <span>Domain <b className="text-primary">{projectHeader.landingDomain}</b></span>
              </>
            )}
            <span aria-hidden="true" className="text-decorative">·</span>
            <span><b className="text-primary">{refCount}</b> ref</span>
            <span aria-hidden="true" className="text-decorative">·</span>
            <span><b className="text-primary">{cidCount}</b> CID</span>
          </div>
        </Card>

        {/* W07 · EPC gauge vs 2 CPC */}
        <Card wt="W07">
          <CardHead title="Biên trên mỗi click" sub="EPC vs 2 loại CPC" />
          <div className="p-3.5 flex gap-3.5 items-center">
            <svg viewBox="0 0 100 100" className="w-[88px] h-[88px] flex-shrink-0" aria-hidden="true">
              <circle cx="50" cy="50" r="40" fill="none" stroke="var(--surface-sunken)" strokeWidth={11} />
              {header.epcUsd != null && header.cpcAdsUsd != null && header.cpcAdsUsd > 0 && (
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  fill="none"
                  stroke={header.epcUsd >= header.cpcAdsUsd ? 'var(--data-pos)' : 'var(--data-neg)'}
                  strokeWidth={11}
                  strokeDasharray={`${Math.min(1, Math.abs(header.epcUsd / header.cpcAdsUsd)) * 251} 251`}
                  transform="rotate(-90 50 50)"
                  strokeLinecap="round"
                />
              )}
              <text x="50" y="47" textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--text-primary)">
                {header.epcUsd != null ? `$${header.epcUsd.toFixed(2)}` : '—'}
              </text>
              <text x="50" y="62" textAnchor="middle" fontSize="7" fill="var(--text-secondary)">
                EPC
              </text>
            </svg>
            <div className="flex-1 text-[12.5px]">
              <div className="flex justify-between border-b border-dashed border-subtle py-1.5">
                <span>CPC theo <b>chi tiêu</b></span>
                <b className="tabular-nums text-primary">{header.cpcAdsUsd != null ? fmtUsd(header.cpcAdsUsd) : '—'}</b>
              </div>
              <div className="flex justify-between border-b border-dashed border-subtle py-1.5">
                <span>→ biên/click phát sinh</span>
                <b className={`tabular-nums ${(header.marginPerClickAccrualUsd ?? 0) >= 0 ? 'text-data-pos' : 'text-data-neg'}`}>
                  {header.marginPerClickAccrualUsd != null ? fmtUsd(header.marginPerClickAccrualUsd) : '—'}
                </b>
              </div>
              <div className="flex justify-between border-b border-dashed border-subtle py-1.5">
                <span>CPC theo <b>tiền đã trả</b></span>
                <b className="tabular-nums text-primary">{header.cpcPayUsd != null ? fmtUsd(header.cpcPayUsd) : '—'}</b>
              </div>
              <div className="flex justify-between py-1.5">
                <span>→ biên/click tiền mặt</span>
                <b className={`tabular-nums ${(header.marginPerClickCashUsd ?? 0) >= 0 ? 'text-data-pos' : 'text-data-neg'}`}>
                  {header.marginPerClickCashUsd != null ? fmtUsd(header.marginPerClickCashUsd) : '—'}
                </b>
              </div>
            </div>
          </div>
          {header.epcUsd == null && header.cpcAdsUsd == null && (
            <div className="mx-3.5 mb-3 p-2.5 bg-status-warn-bg text-status-warn-fg text-[11.5px] rounded">
              Chưa có dữ liệu clicks cho ref/dự án này — không đo được EPC/CPC. Không phải bug (CANON §4b): dấu — nghĩa là "không đo được", khác 0.
            </div>
          )}
        </Card>
      </div>

      {/* HÀNG 2: 5 KPI hero */}
      <div className="grid gap-3 mb-5 sm:grid-cols-2 xl:grid-cols-5">
        <KpiTile
          wt="W03"
          tone="action"
          label="💰 Total Ads · chi tiêu CID"
          value={fmtUsd(header.totalAdsUsd)}
          sub={<>Nợ chưa trả <b>{fmtUsd(header.unpaidUsd)}</b></>}
          splits={[<span key="c">{fmtCount(cidCount)} CID</span>, <span key="cpc">CPC {header.cpcAdsUsd != null ? fmtUsd(header.cpcAdsUsd) : '—'}</span>]}
        />
        <KpiTile
          wt="W04"
          tone="info"
          label="💳 Total Pay · đã settled"
          value={fmtUsd(header.totalPayUsd)}
          sub={<>Chênh dồn tích {fmtUsd((header.totalAdsUsd) - (header.totalPayUsd))}</>}
          splits={[<span key="cpc">CPC {header.cpcPayUsd != null ? fmtUsd(header.cpcPayUsd) : '—'}</span>]}
        />
        <KpiTile
          wt="W05"
          tone="good"
          label="🎁 Hoa hồng · gồm dự kiến"
          value={totalCommAccrual != null ? fmtUsd(totalCommAccrual) : '—'}
          sub={
            totalCommAccrual != null && totalCommCash != null
              ? <>đã nhận <b>{fmtUsd(totalCommCash)}</b> · chờ <b>{fmtUsd(totalCommAccrual - totalCommCash)}</b></>
              : 'MEMBER · ẩn theo phân quyền'
          }
          splits={[
            <span key="epc">EPC {header.epcUsd != null ? fmtUsd(header.epcUsd) : '—'}</span>,
            <span key="clk">{fmtCount(header.clicks)} click</span>,
          ]}
        />
        <KpiTile
          wt="W06"
          tone={pnlTone}
          label="📉 Lãi ròng · dồn tích"
          value={accrualPL != null ? fmtUsd(accrualPL) : '—'}
          sub={cashPL != null ? <>tiền mặt <b>{fmtUsd(cashPL)}</b></> : 'MEMBER · ẩn'}
          splits={[
            <span key="roi-a">ROI dồn {fmtRoi(header.roiAccrual)}</span>,
            <span key="roi-c">ROI cash {fmtRoi(header.roiCash)}</span>,
          ]}
        />
        <KpiTile
          wt="W19"
          tone="neutral"
          label="🔄 Kỳ dữ liệu mới nhất"
          value={latestPeriodStr ?? '—'}
          sub={`${cidCards.size}/${cidCount} CID có kỳ sao kê`}
          splits={[
            <span key="ax">
              Trục tiền: <b>{scope.moneyAxis === 'cumulative' ? 'luỹ kế' : 'theo kỳ'}</b>
            </span>,
          ]}
        />
      </div>

      {/* Nhãn trục tiền — bắt buộc khi cumulative (§3i F1) */}
      {scope.moneyAxis === 'cumulative' && (
        <div className="mb-3 px-3.5 py-2 bg-status-info-bg text-status-info-fg text-[12px] rounded-lg border border-decorative">
          <b>ℹ Trục tiền · </b>{moneyAxisNote}. Áp dụng cho EPC · biên/click × 2 · ROI × 2 · Lãi × 2 vì money (spend/pay) là luỹ kế toàn thời — kéo comm về cùng trục để 7 chỉ số suy diễn có nghĩa. Khi AccountStatementPeriod.campaigns có dữ liệu, sẽ mở lại theo kỳ.
        </div>
      )}

      {/* HÀNG 3: W12-bridge + W16 */}
      <div className="grid gap-3 mb-3 lg:grid-cols-[1.55fr_1fr]">
        {/* W12-bridge · Cash ↔ Accrual */}
        <Card wt="W12-bridge">
          <CardHead title="Cầu nối Cash ↔ Accrual" sub="hai hệ song song · N1/N2" />
          <div className="overflow-x-auto">
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="bg-surface-raised text-secondary text-[11px] uppercase tracking-wide">
                  <th className="text-left px-3 py-2 font-medium border-b border-decorative">Khoản mục</th>
                  <th className="text-right px-3 py-2 font-medium border-b border-decorative">Cash (thật vào/ra)</th>
                  <th className="text-right px-3 py-2 font-medium border-b border-decorative">Accrual (kỳ phát sinh)</th>
                  <th className="text-right px-3 py-2 font-medium border-b border-decorative">Chênh</th>
                </tr>
              </thead>
              <tbody>
                <tr className="hover:bg-surface-raised">
                  <td className="px-3 py-2 border-b border-subtle">Hoa hồng</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{totalCommCash != null ? fmtUsd(totalCommCash) : '—'}</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{totalCommAccrual != null ? fmtUsd(totalCommAccrual) : '—'}</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums text-data-pos">
                    {totalCommAccrual != null && totalCommCash != null ? fmtUsd(totalCommAccrual - totalCommCash) : '—'}
                  </td>
                </tr>
                <tr className="hover:bg-surface-raised">
                  <td className="px-3 py-2 border-b border-subtle">Chi phí quảng cáo</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{fmtUsd(header.totalPayUsd)}</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{fmtUsd(header.totalAdsUsd)}</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums text-data-neg">
                    +{fmtUsd((header.totalAdsUsd) - (header.totalPayUsd))}
                  </td>
                </tr>
                <tr className="bg-surface-raised font-semibold">
                  <td className="px-3 py-2">Lãi</td>
                  <td className={`px-3 py-2 text-right tabular-nums ${(cashPL ?? 0) >= 0 ? 'text-data-pos' : 'text-data-neg'}`}>
                    {cashPL != null ? fmtUsd(cashPL) : '—'}
                  </td>
                  <td className={`px-3 py-2 text-right tabular-nums ${(accrualPL ?? 0) >= 0 ? 'text-data-pos' : 'text-data-neg'}`}>
                    {accrualPL != null ? fmtUsd(accrualPL) : '—'}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-secondary">—</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="p-3.5 pt-2.5">
            <div className="p-2.5 bg-status-warn-bg text-status-warn-fg text-[11.5px] rounded">
              🚨 <b>Đọc kỹ trước khi chia tiền:</b> Chênh Cash↔Accrual chủ yếu vì <b>tiền quảng cáo đã tiêu nhưng chưa tới ngưỡng Google charge</b>. Chỉ phần CID chết/khoá vĩnh viễn mới thành lãi thật. Xem CANON §5.
            </div>
          </div>
        </Card>

        {/* W16 · Dòng hoa hồng theo kỳ */}
        <Card wt="W16">
          <CardHead title="Dòng hoa hồng theo kỳ" sub="kỳ phát sinh → trạng thái" />
          <div className="max-h-[300px] overflow-y-auto">
            {commByPeriod.length === 0 ? (
              <div className="px-3.5 py-6 text-center text-secondary text-[12px]">
                Không có CommissionEntry (USD) cho dự án/ref này.
              </div>
            ) : (
              commByPeriod.map((c) => (
                <div key={`${c.earnedMonth}|${c.status}`} className="px-3.5 py-2.5 border-b border-subtle text-[12.5px]">
                  <div className="flex justify-between items-center gap-2 flex-wrap">
                    <span>
                      Kỳ <b>{c.earnedMonth}</b> · <b>{fmtUsd(c.grossUsd)}</b>
                    </span>
                    <Tag tone={c.status === 'RECEIVED' ? 'good' : c.status === 'APPROVED' ? 'warn' : c.status === 'PENDING' ? 'info' : 'bad'}>
                      {c.status}
                    </Tag>
                  </div>
                  <div className="text-secondary text-[10.5px] mt-0.5">
                    {c.count} dòng
                    {c.lastReceivedAt && ` · nhận cuối ${c.lastReceivedAt.toISOString().slice(0, 10)}`}
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* HÀNG 4: W13 · Bảng ref */}
      <Card className="mb-3" wt="W13">
        <CardHead
          title={<>Bảng link ref · bấm dòng để mở ref riêng</>}
          sub={isRefView ? '(đang xem 1 ref)' : `${refs?.length ?? 0} ref`}
        />
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="bg-surface-raised text-secondary text-[11px] uppercase tracking-wide">
                <th className="text-left px-3 py-2 font-medium border-b border-decorative">Link ref</th>
                <th className="text-right px-3 py-2 font-medium border-b border-decorative">CID</th>
                <th className="text-right px-3 py-2 font-medium border-b border-decorative">Impr</th>
                <th className="text-right px-3 py-2 font-medium border-b border-decorative">Clicks</th>
                <th className="text-right px-3 py-2 font-medium border-b border-decorative">CTR</th>
                <th className="text-right px-3 py-2 font-medium border-b border-decorative">Total Ads</th>
                <th className="text-right px-3 py-2 font-medium border-b border-decorative">Total Pay</th>
                <th className="text-right px-3 py-2 font-medium border-b border-decorative">Nợ chưa trả</th>
                <th className="text-right px-3 py-2 font-medium border-b border-decorative">Comm (đã nhận)</th>
                <th className="text-right px-3 py-2 font-medium border-b border-decorative">Comm (gồm dự kiến)</th>
                <th className="text-right px-3 py-2 font-medium border-b border-decorative">EPC</th>
                <th className="text-right px-3 py-2 font-medium border-b border-decorative">Lãi dồn</th>
                <th className="text-right px-3 py-2 font-medium border-b border-decorative">Lãi cash</th>
              </tr>
            </thead>
            <tbody>
              {(isRefView
                ? [header as import('@/lib/cockpit/types').CockpitRefRow]
                : refs ?? []
              ).map((r) => (
                <tr key={r.refId} className="hover:bg-surface-raised">
                  <td className="px-3 py-2 border-b border-subtle">
                    <a
                      href={`/campaigns/overview?p=${validOfferId}&r=${r.refId}`}
                      className="text-link hover:underline font-semibold"
                    >
                      {r.refCode ? `?via=${r.refCode}` : `ref#${r.refId}`}
                    </a>
                    {r.landingDomain && <div className="text-secondary text-[11px]">{r.landingDomain}</div>}
                  </td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{r.cidCount}</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{fmtCount(r.impressions)}</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{fmtCount(r.clicks)}</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{fmtPct(r.ctr)}</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{fmtUsd(r.totalAdsUsd)}</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{fmtUsd(r.totalPayUsd)}</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{r.unpaidUsd != null ? fmtUsd(r.unpaidUsd) : '—'}</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{r.commCashUsd != null ? fmtUsd(r.commCashUsd) : '—'}</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{r.commAccrualUsd != null ? fmtUsd(r.commAccrualUsd) : '—'}</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{r.epcUsd != null ? fmtUsd(r.epcUsd) : '—'}</td>
                  <td className={`px-3 py-2 border-b border-subtle text-right tabular-nums ${(r.accrualPLUsd ?? 0) >= 0 ? 'text-data-pos' : 'text-data-neg'}`}>
                    {r.accrualPLUsd != null ? fmtUsd(r.accrualPLUsd) : '—'}
                  </td>
                  <td className={`px-3 py-2 border-b border-subtle text-right tabular-nums ${(r.cashPLUsd ?? 0) >= 0 ? 'text-data-pos' : 'text-data-neg'}`}>
                    {r.cashPLUsd != null ? fmtUsd(r.cashPLUsd) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* HÀNG 5: W22 (campaigns) + W14 (CID sức khoẻ + cards) + W15 (Team) + W18 (Fees) */}
      <div className="grid gap-3 mb-3 lg:grid-cols-4">
        {/* W22 · Campaign (KHÔNG comm — Jason chốt 11/08) */}
        <Card wt="W22">
          <CardHead
            title="Campaign"
            sub={`${campaigns.length} · latest-per-campaign`}
          />
          <div className="max-h-[300px] overflow-y-auto">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="bg-surface-raised text-secondary text-[11px] uppercase tracking-wide">
                  <th className="text-left px-2.5 py-1.5 font-medium border-b border-decorative">Campaign</th>
                  <th className="text-right px-2.5 py-1.5 font-medium border-b border-decorative">Chi tiêu (luỹ kế)</th>
                  <th className="text-right px-2.5 py-1.5 font-medium border-b border-decorative">Clicks</th>
                  <th className="text-right px-2.5 py-1.5 font-medium border-b border-decorative">CPC</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.length === 0 ? (
                  <tr><td colSpan={4} className="px-2.5 py-4 text-center text-secondary">Không có campaign trong scope.</td></tr>
                ) : campaigns.map((c) => (
                  <tr key={c.id} className="hover:bg-surface-raised">
                    <td className="px-2.5 py-1.5 border-b border-subtle">
                      <div className="font-medium">{c.campaignName}</div>
                      <div className="text-secondary text-[10.5px]">{c.biddingStrategyType ?? '—'}{c.status ? ` · ${c.status}` : ''}</div>
                    </td>
                    <td className="px-2.5 py-1.5 border-b border-subtle text-right tabular-nums">
                      {c.costCumulative != null
                        ? `${c.currency ? c.currency + ' ' : ''}${c.costCumulative.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
                        : '—'}
                    </td>
                    <td className="px-2.5 py-1.5 border-b border-subtle text-right tabular-nums">{fmtCount(c.clicks)}</td>
                    <td className="px-2.5 py-1.5 border-b border-subtle text-right tabular-nums">
                      {c.cpcNative != null ? c.cpcNative.toFixed(2) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-3.5 py-2 border-t border-decorative text-[10.5px] text-secondary">
            🟥 Cột "Chi tiêu (luỹ kế)" đọc <code>latestMetricPerCampaign</code> (khối S) vì <code>CampaignDailyMetric.cost</code> là snapshot lặp — SUM chéo ngày = nhân số lần sync. KHÔNG hiện hoa hồng ở cấp campaign (Jason chốt 11/08 · CommissionEntry không có <code>campaignId</code>).
          </div>
        </Card>

        {/* W14 · Sức khoẻ CID + thẻ */}
        <Card wt="W14">
          <CardHead title="Sức khoẻ CID + Thẻ" sub={`${cids.length} CID`} />
          <div className="max-h-[300px] overflow-y-auto">
            {cids.length === 0 ? (
              <div className="px-3.5 py-6 text-center text-secondary text-[12px]">Không có CID trong scope.</div>
            ) : cids.slice(0, 20).map((c) => {
              const cardData = cidCards.get(c.cid);
              const tone: 'good' | 'bad' | 'warn' | 'neutral' =
                c.computedStatus === 'LIMITED' || c.computedStatus === 'SUSPENDED' ? 'bad'
                : c.computedStatus === 'WARNING' ? 'warn'
                : c.computedStatus === 'ACTIVE' ? 'good' : 'neutral';
              return (
                <div key={c.cid} className="px-3.5 py-2.5 border-b border-subtle text-[12.5px]">
                  <div className="flex justify-between items-center flex-wrap gap-2">
                    <b className="font-mono">{c.cid}</b>
                    <Tag tone={tone}>{c.computedStatus ?? c.status ?? '—'}</Tag>
                  </div>
                  <div className="text-secondary text-[10.5px] mt-0.5">{c.loginEmailMasked}{c.currency ? ` · ${c.currency}` : ''}</div>
                  {cardData && cardData.cards.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {cardData.cards.slice(0, 3).map((cd, i) => (
                        <span key={i} className="inline-block bg-surface-sunken text-secondary px-1.5 py-0.5 rounded text-[10.5px] font-mono">
                          {cd.brand} ••{cd.last4}
                        </span>
                      ))}
                      <span className="text-[10.5px] text-secondary">kỳ {cardData.lastPeriod}</span>
                    </div>
                  )}
                  {c.unresolvedRef && (
                    <div className="mt-1 text-[10.5px] text-data-neg">⚠ chưa gán ref (nằm ngoài tầng)</div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>

        {/* W15 · Team (LEADER+) */}
        <Card wt="W15">
          <CardHead
            title="Team trong dự án"
            right={canSeeTeam ? <Tag tone="info">LEADER+</Tag> : <Tag>ẩn</Tag>}
          />
          {!canSeeTeam ? (
            <div className="px-3.5 py-6 text-center text-secondary text-[12px]">
              Cần vai trò LEADER trở lên để xem xếp hạng team.
            </div>
          ) : team.length === 0 ? (
            <div className="px-3.5 py-6 text-center text-secondary text-[12px]">
              Chưa có ref nào có <code>assignedEmployeeId</code> — dùng hộp thoại giao ref để gán.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="bg-surface-raised text-secondary text-[11px] uppercase tracking-wide">
                    <th className="text-left px-2.5 py-1.5 font-medium border-b border-decorative">Người</th>
                    <th className="text-right px-2.5 py-1.5 font-medium border-b border-decorative">Ref</th>
                    <th className="text-right px-2.5 py-1.5 font-medium border-b border-decorative">CID</th>
                  </tr>
                </thead>
                <tbody>
                  {team.map((t) => (
                    <tr key={t.employeeId} className="hover:bg-surface-raised">
                      <td className="px-2.5 py-1.5 border-b border-subtle">{t.name}</td>
                      <td className="px-2.5 py-1.5 border-b border-subtle text-right tabular-nums">{t.refCount}</td>
                      <td className="px-2.5 py-1.5 border-b border-subtle text-right tabular-nums">{t.cidCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {/* W18 · Tax + Fees + Adjustment (số thật từ payload, KHÔNG biểu thức tự chế) */}
        <Card wt="W18">
          <CardHead title="Tax · Fee · Adjustment" sub="cấu phần chi phí phụ" />
          <div className="p-3.5">
            <div className="flex justify-between border-b border-dashed border-subtle py-1.5 text-[12.5px]">
              <span>Tổng phí (feesTotalUsd)</span>
              <b className="text-primary tabular-nums">{fmtUsd(header.feesTotalUsd)}</b>
            </div>
            <div className="flex justify-between border-b border-dashed border-subtle py-1.5 text-[12.5px]">
              <span>Điều chỉnh (adjustmentTotalUsd)</span>
              <b className="text-primary tabular-nums">{fmtUsd(header.adjustmentTotalUsd)}</b>
            </div>
            <div className="flex justify-between border-b border-dashed border-subtle py-1.5 text-[12.5px]">
              <span>netCost (Ads + otherCost + adj + fees)</span>
              <b className="text-primary tabular-nums">{fmtUsd(header.netCostUsd)}</b>
            </div>
            <div className="mt-2 text-[10.5px] text-secondary">
              Phân bổ chi tiết VAT/DST/Reg theo từng loại chưa tách ra — chờ luồng L-5 đối soát VCC + parser phí chi tiết. Xem CANON §4c.
            </div>
          </div>
        </Card>
      </div>

      {/* ĐÁY: W09 · Băng cảnh báo đỏ (đọc unresolvedCids/Usd — KHÔNG đọc violated) */}
      <div className="rounded-lg border p-3.5 flex gap-2.5 items-center flex-wrap text-[12.5px]">
        {inv1.unresolvedCids.length > 0 ? (
          <>
            <span aria-hidden="true" className="text-data-neg font-bold">⚠</span>
            <b className="text-primary">
              INV-1 · {inv1.unresolvedCids.length} CID chưa gán ref trong workspace này · {fmtUsd(inv1.unresolvedUsd)} chưa vào dự án nào
            </b>
            <span className="text-secondary">
              (backfill để affiliateOfferId NULL — xem scripts/reports/inv1-violations-*.csv · SYSTEM viewMode=&apos;all&apos; sẽ thấy tổng toàn hệ khác số này)
            </span>
            <span aria-hidden="true" className="font-mono text-[11px] bg-surface-sunken text-secondary px-1.5 py-0.5 rounded ml-auto">
              W09
            </span>
          </>
        ) : (
          <>
            <span aria-hidden="true" className="text-data-pos">✓</span>
            <b className="text-primary">Không có CID chưa gán ref trong workspace này</b>
            <span className="text-secondary">(<code>unresolvedCids</code> rỗng · tổng theo ref = tổng workspace này)</span>
            <span aria-hidden="true" className="font-mono text-[11px] bg-surface-sunken text-secondary px-1.5 py-0.5 rounded ml-auto">
              W09
            </span>
          </>
        )}
      </div>
    </div>
  );
}

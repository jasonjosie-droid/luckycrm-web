// IA/N1b-2 (2026-08-12) — Trang chi tiết `/affiliate-offers/[id]` · 6 TABS (§4.5 D19+D23).
// KT/K2b (2026-08-14) — route đổi tên sang /affiliate-offers (D64).
//
// Chuỗi tab (§4.5 hàng 1, thứ tự bắt buộc — guard (a) canh):
//   1. cockpit   — nhúng OfferCockpitView (showBadgeWt=false, basePath=/affiliate-offers/<id>)
//   2. profile   — gộp Research + form (D23)
//   3. ads       — ref list + campaign table 12 cột + Export CSV + Assign ref
//   4. commission— Offers rollup + CommissionEntryForm (V0 tách sẵn)
//   5. cashflow  — Expense + CampaignTopup theo offer (read-only v1)
//   6. history   — AuditLog lọc theo offer
//
// Slug tab qua `?tab=<slug>`. Ref filter qua `?r=<refId>` (chỉ dùng ở tab cockpit —
// §3 bảng deep-link, `?r=` giữ nguyên tên vì là hợp đồng link đã chia sẻ).
// Slug cũ `?tab=research` → redirect về `?tab=profile` (D23).
//
// KHÔNG làm ở khối này (§0):
//   · redirect /campaigns/overview → danh sách offer (N1b-3, KT/K2b)
//   · UI gán tay CID→offer (§4.5d)
//   · sửa /accounts (N1b-1)

import Link from 'next/link';
import { redirect, notFound } from 'next/navigation';
import { requireSession } from '@/lib/auth';
import { resolveActiveWorkspace } from '@/lib/workspace';
import { getSystemRootWorkspaceId } from '@/lib/lpp-auth';
import { getViewMode } from '@/lib/view-mode';
import { prisma } from '@/lib/db';
import { OFFER_SELECT_FULL } from '@/lib/offers/list';
import { maskOfferForMember } from '@/lib/offers/mask';
import { hasWsRole } from '@/lib/auth';
import { visibleEmployeesFilter } from '@/lib/access';
import { CockpitTab } from './_components/CockpitTab';
import { ProfileTab } from './_components/ProfileTab';
import { AdsTab } from './_components/AdsTab';
import { CommissionTab } from './_components/CommissionTab';
import { CashflowTab } from './_components/CashflowTab';
import { HistoryTab } from './_components/HistoryTab';
import { OfferSpine } from './_components/OfferSpine';
import { BlacklistButton } from './_components/BlacklistButton';
import { AssignEmployeeButton } from './_components/AssignEmployeeButton';

export const dynamic = 'force-dynamic';

// [HARD] WHITELIST 6 TAB SLUG — guard (a) canh mảng này y hệt luật. Đổi/xoá 1 slug
// ⇒ guard ĐỎ. Thêm slug ⇒ cũng ĐỎ (mảng cố định).
const TABS = ['cockpit', 'profile', 'ads', 'commission', 'cashflow', 'history'] as const;
type Tab = typeof TABS[number];

const TAB_LABELS: Record<Tab, string> = {
  cockpit: 'Cockpit',
  profile: 'Profile',
  ads: 'Ads',
  commission: 'Commission',
  cashflow: 'Cashflow',
  history: 'History',
};

type PageProps = {
  params: Promise<{ id: string }>;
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

export default async function OfferDetailPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const sp = await searchParams;
  const session = await requireSession();

  const offerId = Number(id);
  if (!Number.isFinite(offerId) || offerId <= 0) notFound();

  // Workspace resolution — cùng pattern campaigns/overview (§2 mục 8).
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

  // Tab dispatch — D23 gộp Research vào Profile ⇒ redirect legacy slug.
  const rawTab = firstParam(sp, 'tab');
  if (rawTab === 'research') {
    redirect(`/affiliate-offers/${offerId}?tab=profile`);
  }
  const tab: Tab = (TABS as readonly string[]).includes(rawTab ?? '') ? (rawTab as Tab) : 'cockpit';

  // Load offer — chỉ parent offer, phải nằm trong workspace scope.
  const offerRaw = await prisma.affiliateOffer.findFirst({
    where: {
      id: offerId,
      parentOfferId: null,
      ...(workspaceIds.length ? { workspaceId: { in: workspaceIds } } : {}),
    },
    select: OFFER_SELECT_FULL,
  });
  if (!offerRaw) notFound();

  // IA/N4a · TÁCH ý định (feedback-role-borrowing-antipattern): showMoney =
  // che tiền cho STAFF; canManageOffer = quyền hành động nghiệp vụ trên offer
  // (blacklist/un-blacklist). LKCRM hiện đồng nhất cả 2 ở role LEADER — 1 lần
  // gọi `hasWsRole`, 2 alias intent riêng để không "mượn vai trò" nếu ngày mai
  // Permission Console v2 tách granularity per-metric vs per-action.
  const isLeader = await hasWsRole(session, 'LEADER');
  const showMoney = isLeader;         // che tiền (mask STAFF · dùng CÙNG helper N1a)
  const canManageOffer = isLeader;    // quyền hành động nghiệp vụ (blacklist v1 · giao offer N1b-4)
  const offer = maskOfferForMember(offerRaw, showMoney);

  // IA/N1b-4 · nạp employees 1 lần cho <AssignEmployeeButton> ở header (offer
  // cha). AdsTab tự nạp riêng cho ref con — 2 khối UI độc lập, guard (d) canh
  // riêng `visibleEmployeesFilter` xuất hiện trong AdsTab.
  const assignableEmployees = canManageOffer
    ? await prisma.employee.findMany({
        where: await visibleEmployeesFilter(session),
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      })
    : [];

  // Ref filter (dùng cho tab cockpit).
  const refIdRaw = firstParam(sp, 'r');
  const refId = refIdRaw && Number.isFinite(Number(refIdRaw)) && Number(refIdRaw) > 0 ? Number(refIdRaw) : null;

  return (
    <div className="max-w-[1600px] mx-auto px-3 md:px-5 py-5 space-y-4">
      {/* Header: breadcrumb + offer identity + assigned employee */}
      <header className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <div className="text-xs text-secondary mb-1">
            <Link href="/affiliate-offers" className="hover:underline">Affiliate Offers</Link>
            <span className="mx-1.5">›</span>
            <span className="text-primary">{offer.offerName || `Offer #${offerId}`}</span>
          </div>
          <h1 className="text-2xl font-semibold text-primary flex items-center gap-2.5 flex-wrap">
            {offer.offerName || '—'}
            {offer.projectCode && (
              <span className="font-mono text-sm bg-surface-sunken text-secondary px-2 py-0.5 rounded">
                {offer.projectCode}
              </span>
            )}
            <StatusChip status={offer.status} />
          </h1>
          <div className="text-xs text-secondary mt-1 flex gap-3 flex-wrap">
            {offer.landingDomain && <span>Domain <b className="text-primary">{offer.landingDomain}</b></span>}
            {offer.assignedEmployee?.name && (
              <span>Người chạy <b className="text-primary">{offer.assignedEmployee.name}</b></span>
            )}
            {offer._count.assignedAccounts !== undefined && (
              <span><b className="text-primary">{offer._count.assignedAccounts}</b> CID gán</span>
            )}
            {offer._count.childOffers !== undefined && (
              <span><b className="text-primary">{offer._count.childOffers}</b> ref con</span>
            )}
          </div>
        </div>
        {/* IA/N4a + N1b-4 · action cluster · gate `canManageOffer` (KHÔNG mượn
            showMoney — feedback-role-borrowing-antipattern R3). */}
        <div className="flex items-center gap-3 flex-wrap">
          {canManageOffer ? (
            <AssignEmployeeButton
              offerId={offerId}
              currentEmployeeId={offer.assignedEmployee?.id ?? null}
              currentEmployeeName={offer.assignedEmployee?.name}
              employees={assignableEmployees}
              label="Giao offer:"
            />
          ) : null}
          {canManageOffer && (
            <BlacklistButton
              offerId={offerId}
              currentStatus={offer.status || 'ACTIVE'}
              offerName={offer.offerName || `Offer #${offerId}`}
            />
          )}
        </div>
      </header>

      {/* §K1b-SPINE (2026-08-29 · D291 · D302 · D303) — stepper vòng đời 5 step
          `profile→ads→commission→cashflow→history` ĐẶT TRÊN tab bar sẵn có.
          Bấm step = `?tab=<slug>` (mô hình tab hiện có · KHÔNG màn thứ hai ·
          RULE-3). Dot suy từ data đã fetch (0 query mới). Ẩn khi tab=cockpit
          (MASTER c6 phán lối α · Cockpit là tab tổng D19, ngoài vòng đời). */}
      <OfferSpine offerId={offerId} activeTab={tab} data={offer} />

      {/* TAB BAR — thứ tự phải KHỚP mảng TABS whitelist */}
      <nav className="flex items-center gap-1 flex-wrap border-b border-decorative -mb-px">
        {TABS.map((slug) => {
          const active = slug === tab;
          const href = `/affiliate-offers/${offerId}?tab=${slug}`;
          return (
            <Link
              key={slug}
              href={href}
              className={
                active
                  ? 'px-4 py-2 text-sm font-semibold text-primary border-b-2 border-action-primary -mb-px'
                  : 'px-4 py-2 text-sm text-secondary hover:text-primary border-b-2 border-transparent'
              }
            >
              {TAB_LABELS[slug]}
            </Link>
          );
        })}
      </nav>

      {/* TAB DISPATCH */}
      <div>
        {tab === 'cockpit' && (
          <CockpitTab
            session={session}
            offerId={offerId}
            refId={refId}
            workspaceIds={workspaceIds}
            searchParamsSource={paramsSourceOf(sp)}
          />
        )}
        {tab === 'profile' && <ProfileTab offer={offer} showMoney={showMoney} session={session} />}
        {tab === 'ads' && (
          <AdsTab
            offerId={offerId}
            workspaceIds={workspaceIds}
            session={session}
            canManageOffer={canManageOffer}
          />
        )}
        {tab === 'commission' && (
          <CommissionTab
            offerId={offerId}
            offerName={offer.offerName}
            canManualEntry={showMoney}
          />
        )}
        {tab === 'cashflow' && <CashflowTab offerId={offerId} workspaceIds={workspaceIds} />}
        {tab === 'history' && <HistoryTab offerId={offerId} />}
      </div>
    </div>
  );
}

function StatusChip({ status }: { status: string }) {
  const s = (status || 'ACTIVE').toUpperCase();
  const cls =
    s === 'BLACKLISTED' ? 'border-status-bad-line bg-status-bad-bg text-status-bad-fg'
    : s === 'PAUSED' ? 'border-status-warn-line bg-status-warn-bg text-status-warn-fg'
    : 'border-status-good-line bg-status-good-bg text-status-good-fg';
  return (
    <span className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-xs font-medium ${cls}`}>
      {s}
    </span>
  );
}

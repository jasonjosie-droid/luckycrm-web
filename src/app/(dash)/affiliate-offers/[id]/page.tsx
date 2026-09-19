// IA/N1b-2 (2026-08-12) — Trang chi tiết `/affiliate-offers/[id]` · 6 TABS (§4.5 D19+D23).
// KT/K2b (2026-08-14) — route đổi tên sang /affiliate-offers (D64).
//
// Chuỗi tab (§4.5 hàng 1, thứ tự bắt buộc — guard (a) canh):
//   1. cockpit   — nhúng OfferCockpitView (basePath=/affiliate-offers/<id>)
//   2. profile   — gộp Research + form (D23)
//   3. ads       — ref list + campaign table 12 cột + Export XLSX + Assign ref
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
// K-AOD-β (2026-09-14 · D398 §STAFF) — `visibleEmployeesFilter` no longer used
// at page level (header AssignEmployeeButton removed). AdsTab (δ) keeps its
// own per-ref filter fetch; STAFF panel per-row assign uses `mode="assign-one"`.
import { CockpitTab } from './_components/CockpitTab';
import { ProfileTab } from './_components/ProfileTab';
import { AdsTab } from './_components/AdsTab';
import { CommissionTab } from './_components/CommissionTab';
import { CashflowTab } from './_components/CashflowTab';
import { HistoryTab } from './_components/HistoryTab';
import { OfferSpine } from './_components/OfferSpine';
// K-AOD-β (2026-09-14 · D398 §STAFF) — AssignEmployeeButton + BlacklistButton
// relocated to STAFF panel inside OfferCockpitView. Header action cluster
// stays as an empty <div className="aod-header__actions" /> per spec:47.
import TimeframeControl from '@/components/timeframe/TimeframeControl';
import ExplainButton from '@/components/ExplainButton';
import PageFooter from '@/components/shell/PageFooter';
// K-AOD-α (2026-09-13 · D398): route-scoped skin stylesheet. Consumed via
// class families .aod-* + selectors gated on data-page="affiliate-offer-detail-v2".
// Imported at the route entry so Next.js per-file CSS ships this bundle
// alongside the page chunk (no globals leak).
import './affiliate-offer-detail-v2.css';

export const dynamic = 'force-dynamic';

// [HARD] WHITELIST 6 TAB SLUG — guard (a) canh mảng này y hệt luật. Đổi/xoá 1 slug
// ⇒ guard ĐỎ. Thêm slug ⇒ cũng ĐỎ (mảng cố định). URL slug là hợp đồng deep-link
// đã chia sẻ (D318 GUARD · UI_LAW X-05) — GIỮ NGUYÊN kể cả khi chữ hiển thị đổi.
const TABS = ['cockpit', 'profile', 'ads', 'commission', 'cashflow', 'history'] as const;
type Tab = typeof TABS[number];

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

  // K-AOD-β (2026-09-14 · D398 §STAFF) — β removed the header-level
  // AssignEmployeeButton. Cockpit STAFF panel does per-row assignment via
  // `AssignEmployeeButton mode="assign-one"` targeting already-assigned team
  // members, so no full-employee-list fetch is needed here anymore. AdsTab
  // (δ) still runs its OWN `visibleEmployeesFilter` fetch for the per-ref
  // assign flow.

  // Ref filter (dùng cho tab cockpit).
  const refIdRaw = firstParam(sp, 'r');
  const refId = refIdRaw && Number.isFinite(Number(refIdRaw)) && Number(refIdRaw) > 0 ? Number(refIdRaw) : null;

  // K-AOD-α (2026-09-13 · D398 spec:27/29 wrap · D383 precedent from
  // treasury/fund/page.tsx:257-259): server-computed lastSyncTime for PageFooter.
  // Client `new Date()` in a 'use client' component would hydrate-mismatch the
  // SSR string. `en-GB` locale outputs `HH:MM:SS` 24-hour format matching spec.
  const lastSyncTime = new Date().toLocaleTimeString('en-GB', { hour12: false });

  return (
    // K-AOD-α · D398 §SHELL · spec:25/27/29 · wrapper carries data-page
    // attribute so the .gag-main:has([data-page="affiliate-offer-detail-v2"])
    // padding rule in globals.css takes over from the default shell padding.
    // Inner .aod-page enforces max-width 1560 (spec:29).
    <div className="aod-page" data-page="affiliate-offer-detail-v2">
      {/* Header · spec:31-66 · breadcrumb + empty meta + right cluster */}
      <header className="aod-header">
        <div>
          {/* Breadcrumb row · spec:33-37 · href from nav-data.ts:85, not typed */}
          <div className="aod-crumb">
            <Link href="/affiliate-offers">Affiliate Offers</Link>
            <span className="aod-crumb__sep" aria-hidden="true">chevron_right</span>
            <span className="aod-crumb__cur">{offer.offerName || `Offer #${offerId}`}</span>
          </div>
          {/* Empty meta row · spec:39-44 · empty <div> preserves shell height
              across tabs (spec-parity L-01 · shape wins over content). Offer
              identity — projectCode, StatusChip, landingDomain, Người chạy,
              CID/ref counts — moves to β hero (spec §identity-hero, hero card
              in TAB:cockpit). Until β lands, meta rendered empty per spec:41. */}
          <div className="aod-header__meta" />
        </div>
        <div className="aod-header__right">
          {/* Action cluster · spec:47 · empty <div> preserved for shell height
              parity. β relocated AssignEmployeeButton + BlacklistButton to the
              STAFF panel inside OfferCockpitView (spec:315-343 · D398 §STAFF
              · D429). canManageOffer is now consumed inside the tab body
              (AdsTab keeps its cluster). */}
          <div className="aod-header__actions" />
          {/* Timeframe pill row + ? explain · spec:45 D432 override wrap ·
              rendered for EVERY role (STAFF included) per Jason phán Q-AOD-01
              lối b. The spec `<sc-if canManage>` wrap around these two elements
              is treated as spec-author artifact and NOT ported. */}
          <div className="aod-header__tools">
            <span style={{ flex: 1 }} />
            <TimeframeControl variant="pill" showCompare={false} />
            <ExplainButton topic="billing-canon" variant="pill" />
          </div>
        </div>
      </header>

      {/* §K-AXIS-DIAGRAM — OfferSpine restyled per D398 §SPINE (K-AOD-α · spec:
          68-130). Slug URL contract L-02 · D318 GUARD X-05 preserved. State
          from already-fetched offer (L-03 · 0 query mới). */}
      <OfferSpine offerId={offerId} activeTab={tab} data={offer} />

      {/* Divider · spec:131 · 1px zinc-200 with white 1px underline */}
      <div aria-hidden="true" className="aod-divider" />

      {/* TAB DISPATCH — behavior unchanged (α scope · tab body work belongs
          to β/γ/δ/ε). */}
      <div>
        {tab === 'cockpit' && (
          <CockpitTab
            session={session}
            offerId={offerId}
            refId={refId}
            workspaceIds={workspaceIds}
            searchParamsSource={paramsSourceOf(sp)}
            offer={{
              offerName: offer.offerName ?? `Offer #${offerId}`,
              status: offer.status,
              assignedEmployee: offer.assignedEmployee
                ? { id: offer.assignedEmployee.id, name: offer.assignedEmployee.name }
                : null,
            }}
            canManageOffer={canManageOffer}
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
            session={session}
          />
        )}
        {tab === 'cashflow' && <CashflowTab offerId={offerId} workspaceIds={workspaceIds} />}
        {tab === 'history' && <HistoryTab offerId={offerId} />}
      </div>

      {/* Shared PageFooter · spec:922-939 · D383 precedent (treasury/fund).
          Reuses --dv2-* tokens · zero new mint · SSR-stable lastSyncTime. */}
      <PageFooter
        refreshHref={`/affiliate-offers/${offerId}?tab=${tab}`}
        lastSyncTime={lastSyncTime}
      />
    </div>
  );
}


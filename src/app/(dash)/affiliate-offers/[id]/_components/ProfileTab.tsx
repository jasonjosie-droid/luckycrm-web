// IA/N1b-2 (2026-08-12) · Tab 2 · Profile (GỘP Research — D23)
// K7b (2026-08-17 · V2·V4·V5): server component fetch taxonomies từ DB rồi render
// <ProfileForm> client với Save flow đầy đủ. Bỏ stub 16-input v1.
//
// Dropdown 9 cột đọc từ Taxonomy (D52·D54·D55 · CẤM mảng cứng — guard K7a-v2 (d)/(i))
// + 2 kind thang bấm nhanh MIN_PAY_TIER (9) · TRAFFIC_TIER (8 · D108b).
// Section "Tiêu chí" gọi API riêng /api/offers/[id]/criteria (bảng nối V3).
// Section "Tài khoản" có ô password (V4 · D51·D104): FOUNDER+ mới xem bản rõ.

import type { Prisma } from '@prisma/client';
import { OFFER_SELECT_FULL } from '@/lib/offers/list';
import { prisma } from '@/lib/db';
import { hasWsRole, type Session } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { ProfileForm, type TaxonomyMap, type OfferProfileInitial } from './ProfileForm';
// K-TRAFFIC-V2-γ · D148 THỪA KẾ · D387 sole enrichment component embed.
// Server-cửa (D275) resolves workspace key + hydrates client panel with safe payload.
import { DomainEnrichmentPanelServer } from '@/components/enrichment/panel.server';

// ProfileTab nhận raw offer (masked) — không cần thêm hasEmptyDomain /
// createdByName (những field đó thuộc list view, không thuộc detail).
type OfferShape = Prisma.AffiliateOfferGetPayload<{ select: typeof OFFER_SELECT_FULL }>;

export type ProfileTabProps = {
  offer: OfferShape;
  showMoney: boolean;
  session: Session;
};

// 9 dropdown kind (V2) + 2 tier kind (V5). CẤM mảng cứng — guard K7a-v2 bắt.
const DROPDOWN_KINDS = [
  'STAGE', 'NICHE_MAJOR', 'NICHE_MINOR', 'CRITERIA', 'COMMISSION_TYPE',
  'PAY_TERM', 'PPC_STATUS', 'NETWORK', 'WALLET_TYPE',
  'MIN_PAY_TIER', 'TRAFFIC_TIER',
] as const;

export async function ProfileTab({ offer, showMoney, session }: ProfileTabProps) {
  // FOUNDER+ mới thấy password bản rõ (D51 · gác server, không CSS).
  // Kiểm ở SERVER — bản rõ không bao giờ rời server nếu vai không đủ.
  const canSeeSecret = await hasWsRole(session, 'FOUNDER');
  const ws = session.isSystem ? undefined : await scopeWorkspaceId(session);

  // K-AFFPROFILE-MODEL M2 (2026-09-13 · Master 2 · D420/D426/R-M4):
  // regPasswordEnc dropped from AffiliateOffer. Password now lives on
  // AffiliateNetworkAccount (D104 single home). γ-restyle replaces this tab's
  // "Tài khoản đăng ký" section with a link to /affiliate-accounts?profileId=…
  // in kỳ K-AOD post-M2. For now the field just reads false.
  const hasRegPassword = false;
  // ws is retained for callers that still need it below.
  void ws;
  void canSeeSecret;

  // Fetch taxonomies cho 11 kind — global (workspaceId=NULL), active, order asc.
  const taxonomyRows = await prisma.taxonomy.findMany({
    where: {
      workspaceId: null,
      active: true,
      kind: { in: [...DROPDOWN_KINDS] },
    },
    orderBy: [{ kind: 'asc' }, { order: 'asc' }],
    select: { kind: true, value: true, parentValue: true },
  });
  const taxonomies: TaxonomyMap = {};
  for (const r of taxonomyRows) {
    if (!taxonomies[r.kind]) taxonomies[r.kind] = [];
    taxonomies[r.kind].push({ value: r.value, parentValue: r.parentValue });
  }

  // Chuẩn hoá initial: Decimal → string · Date → 'YYYY-MM-DD' (input type=date)
  const decStr = (v: unknown): string | null => (v == null ? null : String(v));
  const dateStr = (v: unknown): string | null => {
    if (v == null) return null;
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    return String(v).slice(0, 10);
  };

  const initial: OfferProfileInitial = {
    id: offer.id,
    landingDomain: offer.landingDomain,
    offerName: offer.offerName,
    projectCode: offer.projectCode,
    stage: offer.stage,
    regStatus: offer.regStatus,
    nicheMajor: offer.nicheMajor,
    niche: offer.niche,
    affiliateNetwork: offer.affiliateNetwork,
    commissionPct: decStr(offer.commissionPct),
    payoutModel: offer.payoutModel,
    minPay: decStr(offer.minPay),
    payoutTerms: offer.payoutTerms,
    // K-AFFPROFILE-MODEL M2 (2026-09-13 · D434/D438): ppcStatus DROPPED.
    // 5 legacy account fields DROPPED (D420/D426/R-M4). γ removes plumbing.
    ppcStatus: null,
    trafficMonthly: offer.trafficMonthly,
    startedAt: dateStr(offer.startedAt),
    stoppedAt: dateStr(offer.stoppedAt),
    supportEmail: offer.supportEmail,
    rating: offer.rating,
    regEmail: null,
    kycName: null,
    walletType: null,
    walletAddress: null,
    registeredAt: null,
    hasRegPassword,
  };

  return (
    <div className="flex flex-col gap-4">
      {/* K-TRAFFIC-V2-γ · Enrichment panel embed (D148 THỪA KẾ D387).
          Bám 100% D275 hai-cửa: server component ProfileTab render server-cửa,
          server-cửa resolve workspace key rồi hydrate client-cửa. `applyToNullOnly:true`
          hardcode literal — D387 lock + server refuses false. */}
      <DomainEnrichmentPanelServer
        domain={offer.landingDomain ?? ''}
        mode="profile-compact-2-cards"
        writeBack={{ offerId: offer.id, applyToNullOnly: true }}
        viewAllHref={`/traffic-analysis?domains=${encodeURIComponent(offer.landingDomain ?? '')}`}
      />

      {/* (DƯỚI) · ProfileForm — Save flow đầy đủ, K7b V1+V2+V4+V5 */}
      <ProfileForm
        offerId={offer.id}
        initial={initial}
        taxonomies={taxonomies}
        showMoney={showMoney}
        canSeeSecret={canSeeSecret}
      />
    </div>
  );
}

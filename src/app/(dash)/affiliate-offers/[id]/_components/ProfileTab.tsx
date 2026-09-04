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

const RESEARCH_SOURCES = [
  'TrafficSnapshot',
  'AffiliateProgram',
  'AdCreative',
  'SpyDomain',
];

export async function ProfileTab({ offer, showMoney, session }: ProfileTabProps) {
  // FOUNDER+ mới thấy password bản rõ (D51 · gác server, không CSS).
  // Kiểm ở SERVER — bản rõ không bao giờ rời server nếu vai không đủ.
  const canSeeSecret = await hasWsRole(session, 'FOUNDER');
  const ws = session.isSystem ? undefined : await scopeWorkspaceId(session);

  // Kiểm `hasRegPassword` bằng cách select cột (bit thông tin, không phải bản mã).
  // regPasswordEnc KHÔNG rời server ở bất kỳ đường nào — client chỉ biết bool.
  const secretMeta = await prisma.affiliateOffer.findFirst({
    where: {
      AND: [
        { id: offer.id },
        ws === undefined ? {} : { workspaceId: ws === -1 ? -1 : ws },
      ],
    },
    select: { regPasswordEnc: true },
  });
  const hasRegPassword = !!secretMeta?.regPasswordEnc;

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
    ppcStatus: offer.ppcStatus,
    trafficMonthly: offer.trafficMonthly,
    startedAt: dateStr(offer.startedAt),
    stoppedAt: dateStr(offer.stoppedAt),
    supportEmail: offer.supportEmail,
    rating: offer.rating,
    regEmail: offer.regEmail,
    kycName: offer.kycName,
    walletType: offer.walletType,
    walletAddress: offer.walletAddress,
    registeredAt: dateStr(offer.registeredAt),
    hasRegPassword,
  };

  return (
    <div className="space-y-4">
      {/* (TRÊN) · Khối Research — enrich từ Tools intel (stub, N1a chưa full) */}
      <section className="rounded-box border border-decorative bg-surface-panel">
        <header className="px-4 py-3 border-b border-decorative">
          <h2 className="text-sm font-semibold text-primary">Research · enrichment từ Tools intel</h2>
          <div className="text-xs text-secondary mt-0.5">
            Nguồn intel: {RESEARCH_SOURCES.join(' · ')} (5 module MetaSpy)
          </div>
        </header>
        <div className="p-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-decorative bg-surface-raised p-3">
            <div className="text-xs uppercase tracking-wide text-secondary mb-2">Current values</div>
            <dl className="space-y-1.5 text-sm">
              <ProfileRow label="Traffic monthly" value={offer.trafficMonthly != null ? offer.trafficMonthly.toLocaleString('en-US') : '—'} />
              <ProfileRow label="Network" value={offer.affiliateNetwork ?? '—'} />
              <ProfileRow
                label="Commission %"
                value={offer.commissionPct != null ? `${Number(offer.commissionPct).toFixed(2)}%` : (showMoney ? '—' : 'ẩn')}
              />
              <ProfileRow label="Payout terms" value={offer.payoutTerms ?? '—'} />
            </dl>
          </div>
          <div className="rounded-lg border border-decorative bg-surface-raised p-3">
            <div className="text-xs uppercase tracking-wide text-secondary mb-2">Enrichment proposals · diff</div>
            <div className="text-sm text-secondary italic py-4 text-center">
              Bấm <b className="not-italic text-primary">Fetch from Tools</b> để xem diff
            </div>
          </div>
        </div>
        <footer className="px-4 py-3 border-t border-decorative flex items-center gap-2 flex-wrap">
          <button type="button" className="lp-btn" style={{ padding: 'var(--sp-2b) var(--sp-4)', fontSize: 13 }} title="Truy vấn TrafficSnapshot/AffiliateProgram/AdCreative theo landingDomain">
            Fetch from Tools
          </button>
          <button type="button" className="lp-btn lp-btn-primary" style={{ padding: 'var(--sp-2b) var(--sp-4)', fontSize: 13 }} title="Chỉ ghi vào ô đang NULL — không đè giá trị nhập tay" disabled>
            Apply
          </button>
          <span className="text-xs text-secondary">Chỉ ghi vào ô đang NULL — không đè giá trị nhập tay</span>
        </footer>
      </section>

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

function ProfileRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-secondary">{label}</dt>
      <dd className="font-medium text-primary tabular-nums">{value}</dd>
    </div>
  );
}

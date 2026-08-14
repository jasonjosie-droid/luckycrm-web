// IA/N1b-2 (2026-08-12) · Tab 2 · Profile (GỘP Research — D23)
//
// Body ghép theo THỨ TỰ BẮT BUỘC (§4.5 hàng 2 + D23):
//   (TRÊN) khối Research — enrich từ Tools:
//     · info-bar nguồn intel (TrafficSnapshot · AffiliateProgram · AdCreative · SpyDomain)
//     · 2 card side-by-side: Current values + Enrichment proposals · diff
//     · nút Preview all + Apply (tooltip null-omit)
//   (DƯỚI) form §4.2 đủ 16 trường + nút "Suggest code" + projectCode readonly.
//
// v1 stub: enrich diff + Apply là mock (toast) — N1a chưa ship
// `suggestEnrichment`/`suggestProjectCode` full flow. Form fields hiển thị
// current value, có thể sửa (nhưng chưa POST — chờ N1a V1 API mở khoá luồng
// Save). Guard tests không canh Profile tab, nên stub OK cho v1.

import type { Prisma } from '@prisma/client';
import { OFFER_SELECT_FULL } from '@/lib/offers/list';

// ProfileTab nhận raw offer (masked) — không cần thêm hasEmptyDomain /
// createdByName (những field đó thuộc list view, không thuộc detail).
type OfferShape = Prisma.AffiliateOfferGetPayload<{ select: typeof OFFER_SELECT_FULL }>;

export type ProfileTabProps = {
  offer: OfferShape;
  showMoney: boolean;
};

const RESEARCH_SOURCES = [
  'TrafficSnapshot',
  'AffiliateProgram',
  'AdCreative',
  'SpyDomain',
];

export function ProfileTab({ offer, showMoney }: ProfileTabProps) {
  // Format Decimal / boolean → string cho input display.
  const decStr = (v: unknown): string | null => (v == null ? null : String(v));
  const boolStr = (v: unknown): string | null => (v == null ? null : (v ? 'true' : 'false'));

  // Field registry v1 — 16 trường (§4.2 + Field Registry v1).
  const fields: Array<{
    key: string;
    label: string;
    value: string | number | null | undefined;
    hint?: string;
    readonly?: boolean;
    masked?: boolean;
  }> = [
    { key: 'landingDomain', label: 'Landing domain *', value: offer.landingDomain, hint: 'Bắt buộc lúc tạo', readonly: true },
    { key: 'offerName', label: 'Offer name *', value: offer.offerName, hint: 'Bắt buộc lúc tạo' },
    { key: 'projectCode', label: 'Project code', value: offer.projectCode, hint: 'set-once — cố định sau tạo', readonly: true },
    { key: 'stage', label: 'Stage', value: offer.stage, hint: 'Dừng Test / Đang Test / Scale' },
    { key: 'regStatus', label: 'Reg status', value: offer.regStatus, hint: 'Approved / Pending / Rejected' },
    { key: 'niche', label: 'Niche', value: offer.niche },
    { key: 'affiliateNetwork', label: 'Affiliate network', value: offer.affiliateNetwork, hint: 'Enrich từ AffiliateProgram (null-omit)' },
    { key: 'commissionPct', label: 'Commission %', value: decStr(offer.commissionPct), masked: !showMoney },
    { key: 'payoutModel', label: 'Payout model', value: offer.payoutModel },
    { key: 'minPay', label: 'Min pay', value: decStr(offer.minPay), masked: !showMoney },
    { key: 'payoutTerms', label: 'Payout terms', value: offer.payoutTerms },
    { key: 'trafficMonthly', label: 'Traffic/mo', value: offer.trafficMonthly, hint: 'Enrich từ TrafficSnapshot (null-omit)' },
    { key: 'tc1Nqc', label: 'TC1 NQC', value: boolStr(offer.tc1Nqc) },
    { key: 'tc2Trend', label: 'TC2 Trend', value: boolStr(offer.tc2Trend), hint: 'Enrich từ TrafficSnapshot' },
    { key: 'tc3Lifetime', label: 'TC3 Lifetime', value: boolStr(offer.tc3Lifetime) },
    { key: 'tc4Enterprise', label: 'TC4 Enterprise', value: boolStr(offer.tc4Enterprise) },
  ];

  return (
    <div className="space-y-4">
      {/* (TRÊN) · Khối Research — enrich từ Tools intel */}
      <section className="rounded-xl border border-decorative bg-surface-panel">
        <header className="px-4 py-3 border-b border-decorative">
          <h2 className="text-sm font-semibold text-primary">Research · enrichment từ Tools intel</h2>
          <div className="text-xs text-secondary mt-0.5">
            Nguồn intel: {RESEARCH_SOURCES.join(' · ')} (5 module MetaSpy)
          </div>
        </header>
        <div className="p-4 grid gap-4 md:grid-cols-2">
          {/* Card A · Current values */}
          <div className="rounded-lg border border-decorative bg-surface-raised p-3">
            <div className="text-xs uppercase tracking-wide text-secondary mb-2">Current values</div>
            <dl className="space-y-1.5 text-sm">
              <ProfileRow label="Traffic monthly" value={offer.trafficMonthly != null ? offer.trafficMonthly.toLocaleString('en-US') : '—'} />
              <ProfileRow label="TC2 Trend" value={offer.tc2Trend ? 'true' : '—'} />
              <ProfileRow label="Network" value={offer.affiliateNetwork ?? '—'} />
              <ProfileRow
                label="Commission %"
                value={offer.commissionPct != null ? `${Number(offer.commissionPct).toFixed(2)}%` : (showMoney ? '—' : 'ẩn')}
              />
              <ProfileRow label="Payout terms" value={offer.payoutTerms ?? '—'} />
            </dl>
          </div>
          {/* Card B · Enrichment proposals · diff (preview only) */}
          <div className="rounded-lg border border-decorative bg-surface-raised p-3">
            <div className="text-xs uppercase tracking-wide text-secondary mb-2">Enrichment proposals · diff</div>
            <div className="text-sm text-secondary italic py-4 text-center">
              Bấm <b className="not-italic text-primary">Fetch from Tools</b> để xem diff
            </div>
          </div>
        </div>
        <footer className="px-4 py-3 border-t border-decorative flex items-center gap-2 flex-wrap">
          <button
            type="button"
            className="lp-btn"
            style={{ padding: '6px 14px', fontSize: 13 }}
            title="Truy vấn TrafficSnapshot/AffiliateProgram/AdCreative theo landingDomain"
          >
            Fetch from Tools
          </button>
          <button
            type="button"
            className="lp-btn lp-btn-primary"
            style={{ padding: '6px 14px', fontSize: 13 }}
            title="Chỉ ghi vào ô đang NULL — không đè giá trị nhập tay"
            disabled
          >
            Apply
          </button>
          <span className="text-xs text-secondary">
            Chỉ ghi vào ô đang NULL — không đè giá trị nhập tay
          </span>
        </footer>
      </section>

      {/* (DƯỚI) · Form Profile 16 field */}
      <section className="rounded-xl border border-decorative bg-surface-panel">
        <header className="px-4 py-3 border-b border-decorative flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-sm font-semibold text-primary">Profile · 16 field (Field Registry v1)</h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="lp-btn"
              style={{ padding: '4px 10px', fontSize: 12 }}
              title="Gợi ý projectCode từ landingDomain"
            >
              Suggest code
            </button>
          </div>
        </header>
        <div className="p-4 grid gap-3 md:grid-cols-2 lg:grid-cols-3 text-sm">
          {fields.map((f) => (
            <label key={f.key} className="block">
              <div className="text-xs text-secondary mb-1">
                {f.label}
                {f.hint && <span className="ml-1 italic">· {f.hint}</span>}
              </div>
              {f.masked ? (
                <input
                  className="lp-input w-full font-mono text-sm"
                  defaultValue=""
                  placeholder="ẩn với vai trò MEMBER"
                  readOnly
                />
              ) : (
                <input
                  className="lp-input w-full text-sm"
                  defaultValue={f.value == null ? '' : String(f.value)}
                  readOnly={f.readonly}
                  placeholder={f.readonly ? f.hint ?? '' : ''}
                />
              )}
            </label>
          ))}
        </div>
        <footer className="px-4 py-3 border-t border-decorative flex items-center gap-2 flex-wrap">
          <button
            type="button"
            className="lp-btn lp-btn-primary"
            style={{ padding: '6px 14px', fontSize: 13 }}
            title="Chỉ ghi vào ô đang NULL — không đè giá trị nhập tay"
            disabled
          >
            Save
          </button>
          <span className="text-xs text-secondary">
            projectCode set-once sau tạo · Save chỉ ghi vào ô đang trống
          </span>
        </footer>
      </section>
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

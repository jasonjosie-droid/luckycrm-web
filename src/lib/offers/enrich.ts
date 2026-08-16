// IA/N1a (2026-08-12) — enrich đề xuất từ 3 nguồn Intel per PLAN-IA §2.5.
// KHÔNG tự ghi — trả ra danh sách {field, current, suggested, source}[] để
// UI hiện diff preview; enrich-apply mới ghi + kiểm NULL server-side (MANUAL-WINS).
//
// Nguồn:
//   TrafficSnapshot  (metrics.monthlyVisits · trend)        → trafficMonthly
//     · trend='Uptrend' ⇒ tick CRITERIA/Trend theo nhánh offer (K7b V3, chưa dựng)
//   AffiliateProgram (match .domain)                        → affiliateNetwork · commissionPct
//                                                             · payoutModel · minPay · payoutTerms
//   AdCreative       (aggregate per domain)                 → adCount · maxDaysRunning
//                                                             (CHỈ hiển thị, KHÔNG lưu)
//
// 🟥 domain-normalize 1 nguồn (feedback-second-copy-always-drifts): import từ
// canonical `@/lib/domain-normalize.mjs`. KHÔNG khai lại inline.
//
// K7b (2026-08-17): tc2Trend đã bỏ khỏi AffiliateOffer (D79 · prod 0 tick).
// Đường ghi Trend chuyển sang bảng nối AffiliateOfferCriterion ở V3 —
// hiện tại tạm KHÔNG suggest gì cho Trend cho tới khi V3 wire xong.

import { prisma } from '../db';
import { normalizeDomain } from '../domain-normalize.mjs';

export type EnrichSuggestion = {
  field: string;
  current: unknown;
  suggested: unknown;
  source: 'TrafficSnapshot' | 'AffiliateProgram' | 'AdCreative';
  /**
   * `writable=false` cho field DISPLAY-ONLY (không tồn tại trên schema
   * AffiliateOffer — VD adCount, maxDaysRunning). Client chỉ hiện, không cho
   * chọn để apply. enrich-apply KHÔNG chấp nhận writable=false field.
   */
  writable: boolean;
};

/**
 * Đọc current offer + 3 nguồn intel, trả danh sách đề xuất.
 * Nếu offer không tồn tại hoặc `landingDomain` null/rỗng ⇒ trả rỗng (không lỗi).
 */
export async function suggestEnrichment(offerId: number): Promise<{
  offerId: number;
  landingDomain: string | null;
  suggestions: EnrichSuggestion[];
}> {
  const offer = await prisma.affiliateOffer.findUnique({
    where: { id: offerId },
    select: {
      id: true,
      landingDomain: true,
      trafficMonthly: true,
      nicheMajor: true, // K7b V3: cần biết nhánh để tick CRITERIA/Trend đúng cha
      affiliateNetwork: true,
      commissionPct: true,
      payoutModel: true,
      minPay: true,
      payoutTerms: true,
    },
  });
  if (!offer) return { offerId, landingDomain: null, suggestions: [] };

  const domain = normalizeDomain(offer.landingDomain);
  if (!domain) {
    return { offerId, landingDomain: offer.landingDomain, suggestions: [] };
  }

  // ─── TrafficSnapshot: mới nhất theo provider ─────────────────────────
  const traffic = await prisma.trafficSnapshot.findFirst({
    where: { domain, status: 'success' },
    orderBy: { fetchedAt: 'desc' },
    select: { metrics: true, trend: true, provider: true, fetchedAt: true },
  });

  // ─── AffiliateProgram: khớp domain ──────────────────────────────────
  const program = await prisma.affiliateProgram.findFirst({
    where: { domain },
    orderBy: { updatedAt: 'desc' },
    select: {
      network: true,
      name: true,
      commissionRate: true,
      commission: true,
      netPayout: true,
      minPay: true,
      platform: true,
      externalId: true,
    },
  });

  // ─── AdCreative aggregate ───────────────────────────────────────────
  const creatives = await prisma.adCreative.findMany({
    where: { domain },
    select: { daysRunning: true },
    take: 200,
  });

  const suggestions: EnrichSuggestion[] = [];

  // trafficMonthly ← metrics.monthlyVisits
  if (traffic?.metrics && typeof traffic.metrics === 'object' && !Array.isArray(traffic.metrics)) {
    const m = traffic.metrics as Record<string, unknown>;
    const monthly = typeof m.monthlyVisits === 'number' && Number.isFinite(m.monthlyVisits)
      ? Math.round(m.monthlyVisits)
      : null;
    if (monthly != null) {
      suggestions.push({
        field: 'trafficMonthly',
        current: offer.trafficMonthly,
        suggested: monthly,
        source: 'TrafficSnapshot',
        writable: true,
      });
    }
  }

  // K7b V3 (2026-08-17 · D52): TrafficSnapshot.trend='Uptrend' ⇒ suggest tick
  // CRITERIA/Trend theo nhánh offer. Field='criteria' (không phải cột schema —
  // enrich-apply xử lý riêng, gọi helper tickCriterionForOffer).
  // Offer chưa có nicheMajor ⇒ vẫn suggest, enrich-apply skip với reason 'no-niche-major'.
  if (traffic?.trend === 'Uptrend') {
    suggestions.push({
      field: 'criteria',
      current: null,
      suggested: 'Trend',
      source: 'TrafficSnapshot',
      writable: true,
    });
  }

  // affiliateNetwork ← AffiliateProgram.network (fallback: platform)
  if (program) {
    const net = program.network ?? program.platform;
    if (net) {
      suggestions.push({
        field: 'affiliateNetwork',
        current: offer.affiliateNetwork,
        suggested: net,
        source: 'AffiliateProgram',
        writable: true,
      });
    }

    // commissionPct: parse "5%" → 0.05 hoặc "10" → 0.1 (heuristic — client vẫn xem trước rồi mới apply)
    if (program.commissionRate ?? program.commission) {
      const raw = String(program.commissionRate ?? program.commission ?? '').trim();
      const m = raw.match(/^([\d.]+)\s*(%?)$/);
      if (m) {
        const num = parseFloat(m[1]);
        if (Number.isFinite(num)) {
          const pct = m[2] === '%' || num > 1 ? num / 100 : num;
          suggestions.push({
            field: 'commissionPct',
            current: offer.commissionPct,
            suggested: pct,
            source: 'AffiliateProgram',
            writable: true,
          });
        }
      }
    }

    if (program.netPayout) {
      suggestions.push({
        field: 'payoutTerms',
        current: offer.payoutTerms,
        suggested: String(program.netPayout).slice(0, 32),
        source: 'AffiliateProgram',
        writable: true,
      });
    }

    if (program.minPay) {
      const num = Number(String(program.minPay).replace(/[^\d.-]/g, ''));
      if (Number.isFinite(num) && num > 0) {
        suggestions.push({
          field: 'minPay',
          current: offer.minPay,
          suggested: num,
          source: 'AffiliateProgram',
          writable: true,
        });
      }
    }
  }

  // Display-only từ AdCreative (không lưu — writable=false)
  if (creatives.length > 0) {
    const maxDays = creatives.reduce(
      (mx, c) => (c.daysRunning != null && c.daysRunning > mx ? c.daysRunning : mx),
      0,
    );
    suggestions.push({
      field: 'adCount',
      current: null,
      suggested: creatives.length,
      source: 'AdCreative',
      writable: false,
    });
    suggestions.push({
      field: 'maxDaysRunning',
      current: null,
      suggested: maxDays,
      source: 'AdCreative',
      writable: false,
    });
  }

  return { offerId, landingDomain: offer.landingDomain, suggestions };
}

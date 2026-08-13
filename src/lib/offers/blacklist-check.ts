// IA/N4a (2026-08-14) · Server-side helper cho bulk-generator chặn domain thuộc
// offer BLACKLISTED trong workspace. Dùng ở 2 route: parse-site (1 domain) +
// generate (batch). KHÔNG dùng ở client (không tin client — luật `checkFeatureApi`
// pattern đã có).
//
// 🟥 So domain qua `normalizeDomain` từ `src/lib/domain-normalize.mjs` — 1 nguồn
// chuẩn hoá cho toàn repo (memory `project_lkcrm_money_principles_v1` §pattern
// C bước 14b). CẤM so chuỗi thô: `"WWW.abc.com".toLowerCase() !== "abc.com"`
// dẫn tới miss blacklist.
//
// 🟥 Phạm vi TRONG workspace (RBAC-2 mặc định bảo thủ · PLAN-IA §6.2): chỉ
// blacklist trong workspace hiện tại chặn bulk-generator. Cross-workspace (mọi
// ws thấy blacklist chung) chờ N4b + RBAC-2 chốt.

import { prisma } from '@/lib/db';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import type { Session } from '@/lib/auth';
import { normalizeDomain } from '@/lib/domain-normalize.mjs';

export type BlacklistHit = {
  domain: string;         // input gốc user gõ
  normalized: string;     // sau normalizeDomain
  offerId: number;
  offerName: string;
  reason: string;         // trích từ notes (dòng "[YYYY-MM-DD] BLACKLIST: <reason>")
};

/**
 * Trả về danh sách domain trong `inputDomains` bị chặn vì thuộc offer
 * BLACKLISTED trong workspace hiện tại. Rỗng ⇒ không có ai bị chặn.
 *
 * SYSTEM view=all: `scopeWorkspaceId` trả `undefined` ⇒ query toàn hệ. Tenant
 * user: query đúng workspace của họ.
 */
export async function checkBlacklistedDomains(
  session: Session,
  inputDomains: string[],
): Promise<BlacklistHit[]> {
  const pairs = inputDomains
    .map((d) => ({ raw: d, norm: normalizeDomain(d) }))
    .filter((p): p is { raw: string; norm: string } => !!p.norm && p.norm.length > 0);
  if (!pairs.length) return [];

  const normSet = new Set(pairs.map((p) => p.norm));
  const ws = session.isSystem ? undefined : await scopeWorkspaceId(session);
  const wsClause = ws === undefined
    ? {}
    : { workspaceId: ws === -1 ? -1 : ws };

  // Query TẤT CẢ offer BLACKLISTED trong ws — bảng nhỏ (spec: 38 offer prod),
  // filter theo normalized domain in-memory rẻ hơn LOWER() SQL cho tập nhỏ.
  const offers = await prisma.affiliateOffer.findMany({
    where: {
      AND: [
        wsClause,
        { status: 'BLACKLISTED' },
        { landingDomain: { not: '' } },
      ],
    },
    select: { id: true, offerName: true, landingDomain: true, notes: true },
  });

  const hits: BlacklistHit[] = [];
  for (const offer of offers) {
    const offerNorm = normalizeDomain(offer.landingDomain);
    if (!offerNorm) continue;
    if (!normSet.has(offerNorm)) continue;
    for (const p of pairs) {
      if (p.norm !== offerNorm) continue;
      hits.push({
        domain: p.raw,
        normalized: p.norm,
        offerId: offer.id,
        offerName: offer.offerName || `offer #${offer.id}`,
        reason: extractLatestBlacklistReason(offer.notes),
      });
    }
  }
  return hits;
}

// Trích lý do BLACKLIST mới nhất từ notes — pattern append của PATCH:
//   `[YYYY-MM-DD] BLACKLIST: <reason>`
// Nếu offer từng un-blacklist rồi blacklist lại, các dòng cũ vẫn giữ; lấy dòng
// CUỐI cùng có prefix `BLACKLIST:` làm lý do hiện hành.
function extractLatestBlacklistReason(notes: string | null | undefined): string {
  if (!notes) return 'không rõ lý do';
  const lines = notes.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = lines[i].match(/BLACKLIST:\s*(.+)$/);
    if (m) return m[1].trim();
  }
  return 'không rõ lý do';
}

/**
 * Wrapper thuận tiện cho endpoint 1 domain (parse-site). Trả `BlacklistHit`
 * đầu tiên (nếu có) hoặc null.
 */
export async function checkBlacklistedDomain(
  session: Session,
  domain: string,
): Promise<BlacklistHit | null> {
  const hits = await checkBlacklistedDomains(session, [domain]);
  return hits[0] ?? null;
}

// project-cockpit · Phase C bước 13 (2026-08-10) — MASK MEMBER server-side.
//
// 🟥 DATA_CONTRACT §5 + bài học L-2c: MEMBER phải null CẢ SỐ SUY DIỄN được ra
// doanh thu, không chỉ Comm. Kể ra:
//   - commAccrualUsd · commCashUsd            (trực tiếp là doanh thu)
//   - epcUsd                                   (= Comm/Clicks — biết EPC + Clicks ⇒ Comm)
//   - marginPerClickAccrualUsd · Cash          (= EPC − CPC ⇒ EPC ⇒ Comm)
//   - roiAccrual · roiCash                     (= Comm/netCost hoặc /Pay — biết ROI+mẫu ⇒ Comm)
//   - accrualPLUsd · cashPLUsd                 (= Comm − chi phí — biết P&L + chi phí ⇒ Comm)
//   - unpaidUsd                                 (§5 xếp cùng nhóm "nợ" ⇒ MEMBER mask)
//
// KHÔNG MASK cho MEMBER: totalAdsUsd · totalPayUsd · netCostUsd · feesTotalUsd ·
// adjustmentTotalUsd · clicks · impressions · ctr · cpcAdsUsd · cpcPayUsd · sức
// khoẻ CID · loginEmail (mask riêng theo pattern D17). Không công thức nào từ
// nhóm này tái tạo được Comm.
//
// 🟥 Vòng SỬA 2026-08-11: feesTotalUsd + adjustmentTotalUsd bị TÔI (reviewer) đưa
// nhầm vào mask ở vòng trước (12 keys). Jason đảo lại: chúng là CẤU PHẦN CHI PHÍ,
// cùng bản chất netCost/totalAds vốn không mask. Mask 2 field này là:
//   (i) mask nửa vời vì MEMBER suy ra được fees+adj = netCost - Ads - otherCost;
//   (ii) L-2c chỉ áp cho DOANH THU + số suy diễn ra doanh thu, KHÔNG áp mọi
//        field mang đơn vị tiền.
// Về 10 keys, KHÔNG có key chi phí nào trong đây.
//
// 🟥 Mask ở đây, KHÔNG mask ở client. F12 (analytics): che UI là rò qua
// Network tab. Test "rò suy diễn" đảm bảo payload MEMBER thực sự không chứa
// bất kỳ số nào có thể tái tạo doanh thu bằng phép toán trên các trường khác.

import type {
  CockpitCidRow,
  CockpitMoneyRow,
  CockpitPayload,
  CockpitProjectHeader,
  CockpitRefRow,
} from './types';

/** Field bị mask cho MEMBER — audit ở test/mask.test.mjs. */
export const MEMBER_MASKED_KEYS = [
  'commAccrualUsd',
  'commCashUsd',
  'epcUsd',
  'marginPerClickAccrualUsd',
  'marginPerClickCashUsd',
  'roiAccrual',
  'roiCash',
  'accrualPLUsd',
  'cashPLUsd',
  'unpaidUsd',
] as const satisfies ReadonlyArray<keyof CockpitMoneyRow>;

export type MemberMaskedKey = (typeof MEMBER_MASKED_KEYS)[number];

/**
 * Mask 1 hàng money. `moneyVisible=true` ⇒ trả nguyên. `false` ⇒ null các
 * khoá trong MEMBER_MASKED_KEYS.
 *
 * Immutable — trả object mới, không mutate input (payload cache-able).
 */
export function maskMoneyRow<T extends CockpitMoneyRow>(row: T, moneyVisible: boolean): T {
  if (moneyVisible) return row;
  const out = { ...row } as T;
  for (const k of MEMBER_MASKED_KEYS) {
    (out as unknown as Record<string, unknown>)[k] = null;
  }
  return out;
}

export function maskProjectHeader(h: CockpitProjectHeader, moneyVisible: boolean): CockpitProjectHeader {
  return maskMoneyRow(h, moneyVisible);
}

export function maskRefRow(r: CockpitRefRow, moneyVisible: boolean): CockpitRefRow {
  return maskMoneyRow(r, moneyVisible);
}

export function maskCidRow(r: CockpitCidRow, moneyVisible: boolean): CockpitCidRow {
  return maskMoneyRow(r, moneyVisible);
}

/**
 * Mask email theo pattern D17 (dashboard/fetch-data.ts::maskEmail).
 * `s*****01@gmail.com` — giữ 1 chữ đầu username + 2 chữ cuối (trước `@`).
 * MEMBER only — role khác trả nguyên.
 */
export function maskLoginEmail(email: string | null | undefined, mask: boolean): string {
  if (!email) return '';
  if (!mask) return email;
  const at = email.indexOf('@');
  if (at < 3) return email; // quá ngắn để mask an toàn
  const user = email.slice(0, at);
  const domain = email.slice(at);
  return `${user[0]}*****${user.slice(-2)}${domain}`;
}

/**
 * Mask cả payload trong 1 chỗ — CALLER phải gọi hàm này trước khi trả
 * fetchDashboardData/cache. Nếu quên gọi, MEMBER nhận nguyên số ⇒ rò.
 */
export function maskPayload(p: CockpitPayload): CockpitPayload {
  const mv = p.scope.moneyVisible;
  if (mv) return p;
  return {
    ...p,
    header:
      // IA/N0 (2026-08-12): discriminator field renamed to offerId (was id-of-project).
      'offerId' in p.header
        ? maskProjectHeader(p.header, mv)
        : maskRefRow(p.header, mv),
    refs: p.refs ? p.refs.map((r) => maskRefRow(r, mv)) : undefined,
    cids: p.cids.map((c) => maskCidRow(c, mv)),
  };
}

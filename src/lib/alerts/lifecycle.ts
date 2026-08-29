// money-backlog · M1 (2026-08-07) — vòng đời alert.
// Tách khỏi engine.ts để test dễ + gom bảng loại + hằng TTL vào một chỗ.
//
// CANON:
//   D1 · Alert TRẠNG THÁI hết điều kiện → tự RESOLVED (resolvedBy='auto:rule-cleared').
//   D2 · Alert SỰ KIỆN hết hạn sau 7 ngày kể từ lastSeenAt   (resolvedBy='auto:expired-7d').
//   D3 · Tự đóng KHÔNG bắn Telegram / notification (đóng là tin tốt).
//
// 🟥 KHÔNG đụng type 'GOOGLE_DIAGNOSTIC': đã có auto-resolve riêng ở sync-upsert.ts
//    (ext là nguồn duy nhất biết Google diagnostic đã tắt).
import { prisma } from '../db';

export const STATE_TYPES_ACCOUNT = [
  'PAYMENT_DUE_SOON',
  'PAYMENT_ISSUE',
  'ACCOUNT_SUSPENDED',
  'ACCOUNT_CANCELLED',
  'ACCOUNT_LIMITED',
  'ACCOUNT_NOT_SYNCED',
] as const;

export const STATE_TYPES_CAMPAIGN = ['CAMPAIGN_ENABLED_NO_SPEND'] as const;

// K4a-REMIND (2026-08-30) · STATE cấp commission-entry.
// Loại TRẠNG THÁI: điều kiện còn ⇒ alert giữ mở; điều kiện tan ⇒ auto-resolve (khuôn D1).
//   COMMISSION_OVERDUE_3D — CommissionEntry status='PENDING' AND expectedAt < NOW − 3 ngày.
// Auto-resolve khi status ≠ 'PENDING' (RECEIVED/APPROVED/DECLINED) hoặc expectedAt bị bỏ / dời sau NOW.
// Khoá dedupe: (type, relatedCommissionEntryId). Không dùng relatedCid — dòng
// commission có thể không mang matchedCid.
export const STATE_TYPES_COMMISSION = ['COMMISSION_OVERDUE_3D'] as const;

export const EVENT_TYPES = [
  'NEW_CAMPAIGN_DETECTED',
  'CAMPAIGN_SPEND_SPIKE',
  'CTR_DROP',
  'CPC_SPIKE',
] as const;

export const EVENT_TTL_DAYS = 7;

// money-backlog · M2 (2026-08-07) · D14 — SILENT_TYPES.
// Loại alert KHÔNG được đẩy Telegram / in-app / email khi tạo mới.
// Lý do (đo prod 2026-08-07): 114/152 CID quá 1h chưa sync (cu_hon_1h = 6h = 24h
// = 114 — đề xuất nâng ngưỡng "24h" đã bị số liệu bác bỏ). Sau backfill DEACTIVE
// còn 79 CID vào rule ACCOUNT_NOT_SYNCED. M1 làm alert này resolve-rồi-tạo-lại
// mỗi lần sync ⇒ upsertAndDispatch nhánh `create` sẽ đẩy 79 tin Telegram + 79
// notifyAlertCreated mỗi đợt cron (severity='HIGH' khi > 6h → có thể kéo email).
// Đây là chỉ báo VỆ SINH — không phải sự cố cần đánh thức người. Alert vẫn hiện
// trong /alerts để nhân viên xem, chỉ tắt kênh thông báo.
export const SILENT_TYPES = new Set<string>(['ACCOUNT_NOT_SYNCED']);

type StateTypeAccount = (typeof STATE_TYPES_ACCOUNT)[number];
type StateTypeCampaign = (typeof STATE_TYPES_CAMPAIGN)[number];

// Khoá cấp campaign phải là (type, cid, campaignId) — không được resolve nhầm
// campaign khác của cùng CID. `${type}::${campaignId}` là dạng chuỗi rẻ, dùng
// làm phần tử Set.
export function campaignKey(type: string, campaignId: number | null | undefined): string {
  return `${type}::${campaignId ?? 'null'}`;
}

/**
 * Sau khi evaluateAccount chạy xong 1 CID, mọi alert OPEN thuộc bảng TRẠNG THÁI
 * của CID đó mà KHÔNG có trong `firedAccountTypes` / `firedCampaignKeys` ⇒ resolve.
 *
 * @param firedAccountTypes  Set các loại STATE_TYPES_ACCOUNT rule vừa bắn cho CID.
 * @param firedCampaignKeys  Set `${type}::${campaignId}` cho STATE_TYPES_CAMPAIGN.
 * @returns số dòng resolve (account + campaign cộng lại).
 */
export async function resolveClearedForAccount(
  cid: string,
  firedAccountTypes: Set<StateTypeAccount | string>,
  firedCampaignKeys: Set<string>,
): Promise<number> {
  const now = new Date();

  // Cấp tài khoản: loại nằm trong bảng STATE_TYPES_ACCOUNT NHƯNG không được bắn lại.
  const clearedAccountTypes = STATE_TYPES_ACCOUNT.filter((t) => !firedAccountTypes.has(t));
  let resolvedCount = 0;

  if (clearedAccountTypes.length > 0) {
    const r = await prisma.alert.updateMany({
      where: {
        relatedCid: cid,
        status: 'OPEN',
        type: { in: clearedAccountTypes as unknown as string[] },
        // relatedCampaignId null = alert cấp account (không phải campaign).
        relatedCampaignId: null,
      },
      data: {
        status: 'RESOLVED',
        resolvedAt: now,
        resolvedBy: 'auto:rule-cleared',
      },
    });
    resolvedCount += r.count;
  }

  // Cấp campaign: đọc từng alert OPEN thuộc STATE_TYPES_CAMPAIGN, tự tay so khoá
  // (type, campaignId). Không dùng updateMany 1 phát được vì mỗi campaign 1 khoá riêng.
  const campaignAlerts = await prisma.alert.findMany({
    where: {
      relatedCid: cid,
      status: 'OPEN',
      type: { in: STATE_TYPES_CAMPAIGN as unknown as string[] },
      relatedCampaignId: { not: null },
    },
    select: { id: true, type: true, relatedCampaignId: true },
  });
  const idsToResolve: number[] = [];
  for (const a of campaignAlerts) {
    if (!firedCampaignKeys.has(campaignKey(a.type, a.relatedCampaignId))) {
      idsToResolve.push(a.id);
    }
  }
  if (idsToResolve.length > 0) {
    const r = await prisma.alert.updateMany({
      where: { id: { in: idsToResolve } },
      data: {
        status: 'RESOLVED',
        resolvedAt: now,
        resolvedBy: 'auto:rule-cleared',
      },
    });
    resolvedCount += r.count;
  }

  return resolvedCount;
}

/**
 * K4a-REMIND (2026-08-30) · Auto-resolve COMMISSION_OVERDUE_3D cho các entry
 * không còn quá hạn (status thay đổi khỏi PENDING, hoặc user đã điền expectedAt
 * ≥ NOW, hoặc entry đã bị xoá). Gọi sau evaluateCommissionsForOverdue.
 *
 * @param stillOverdueEntryIds  Set commissionEntryId vẫn còn thoả điều kiện quá hạn.
 *                              Mọi alert OPEN thuộc STATE_TYPES_COMMISSION có
 *                              relatedCommissionEntryId NGOÀI set này ⇒ resolve.
 * @returns số alert được resolve.
 */
export async function resolveClearedForCommission(
  stillOverdueEntryIds: Set<number>,
): Promise<number> {
  const now = new Date();
  const openAlerts = await prisma.alert.findMany({
    where: {
      status: 'OPEN',
      type: { in: STATE_TYPES_COMMISSION as unknown as string[] },
      relatedCommissionEntryId: { not: null },
    },
    select: { id: true, relatedCommissionEntryId: true },
  });
  const idsToResolve: number[] = [];
  for (const a of openAlerts) {
    if (a.relatedCommissionEntryId != null && !stillOverdueEntryIds.has(a.relatedCommissionEntryId)) {
      idsToResolve.push(a.id);
    }
  }
  if (idsToResolve.length === 0) return 0;
  const r = await prisma.alert.updateMany({
    where: { id: { in: idsToResolve } },
    data: {
      status: 'RESOLVED',
      resolvedAt: now,
      resolvedBy: 'auto:rule-cleared',
    },
  });
  return r.count;
}

/**
 * Đóng mọi alert SỰ KIỆN có lastSeenAt < now − EVENT_TTL_DAYS.
 * Đọc lastSeenAt (KHÔNG phải firstSeenAt) — SPIKE/CTR_DROP/CPC_SPIKE re-fire khi
 * điều kiện còn, lastSeenAt bump giữ alert sống. `now − lastSeenAt > 7d` = event
 * thực sự tắt liên tục 7 ngày → an toàn đóng.
 */
export async function expireEventAlerts(): Promise<number> {
  const cutoff = new Date(Date.now() - EVENT_TTL_DAYS * 24 * 60 * 60 * 1000);
  const r = await prisma.alert.updateMany({
    where: {
      status: 'OPEN',
      type: { in: EVENT_TYPES as unknown as string[] },
      lastSeenAt: { lt: cutoff },
    },
    data: {
      status: 'RESOLVED',
      resolvedAt: new Date(),
      resolvedBy: 'auto:expired-7d',
    },
  });
  return r.count;
}

import { fmtMoney } from '../format';

export type Severity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type AlertCandidate = {
  type: string;
  severity: Severity;
  title: string;
  message?: string;
  relatedCid: string;
  relatedCampaignId?: number | null;
  // K4a-REMIND (2026-08-30) · soft FK to CommissionEntry.id, nullable. Non-null
  // ⇒ commission-scoped alert (COMMISSION_OVERDUE_3D); dedupe by this + type,
  // not (cid, campaignId). Existing account/campaign rules leave it undefined
  // ⇒ null persist ⇒ existing dedupe behaviour unchanged.
  relatedCommissionEntryId?: number | null;
};

type AccountLike = {
  cid: string;
  status?: string | null;
  paymentStatus?: string | null;
  billingDate?: string | null;
  billingRemainingDays?: number | null;
  lastSyncAt?: Date | null;
  computedStatus?: string | null;
};

type CampaignLike = {
  id: number;
  campaignName: string;
  status?: string | null;
  impressions?: number | null;
  clicks?: number | null;
  cost?: number | null;
  ctr?: number | null;
  avgCpc?: number | null;
  currency?: string | null;
};

export function ruleBillingDueSoon(a: AccountLike): AlertCandidate | null {
  if (a.billingRemainingDays == null) return null;
  if (a.billingRemainingDays < 0 || a.billingRemainingDays > 5) return null;
  return {
    type: 'PAYMENT_DUE_SOON',
    severity: a.billingRemainingDays <= 1 ? 'CRITICAL' : 'HIGH',
    title: `Sắp tới ngày thanh toán · ${a.cid}`,
    message: `Billing date: ${a.billingDate || '?'} · còn ${a.billingRemainingDays} ngày`,
    relatedCid: a.cid,
  };
}

export function rulePaymentIssue(a: AccountLike): AlertCandidate | null {
  if (!a.paymentStatus) return null;
  const s = a.paymentStatus.toUpperCase();
  if (s === 'OK' || s === 'PENDING' || s === 'VALID') return null;
  return {
    type: 'PAYMENT_ISSUE',
    severity: 'CRITICAL',
    title: `Thanh toán lỗi · ${a.cid}`,
    message: `Payment status: ${a.paymentStatus}`,
    relatedCid: a.cid,
  };
}

export function ruleAccountStatus(a: AccountLike): AlertCandidate | null {
  if (!a.status) return null;
  const s = a.status.toUpperCase();
  // CANON §4c · 2026-08-06: CANCELLED tách khỏi bucket "bị khoá" — chủ động huỷ
  // để lấy tiền hoàn, không phải Google đình chỉ. Severity HIGH thay vì CRITICAL
  // (tiền còn quay về, không mất). Title đổi ngôn ngữ để cockpit đọc đúng.
  if (s === 'CANCELLED' || s === 'CANCELED') {
    return { type: 'ACCOUNT_CANCELLED', severity: 'HIGH', title: `Tài khoản đã huỷ · ${a.cid}`, message: `Status: ${a.status} · chờ hoàn tiền`, relatedCid: a.cid };
  }
  if (s === 'SUSPENDED' || s === 'DISABLED') {
    return { type: 'ACCOUNT_SUSPENDED', severity: 'CRITICAL', title: `Tài khoản bị khoá · ${a.cid}`, message: `Status: ${a.status}`, relatedCid: a.cid };
  }
  if (s === 'LIMITED') {
    return { type: 'ACCOUNT_LIMITED', severity: 'HIGH', title: `Tài khoản bị giới hạn · ${a.cid}`, relatedCid: a.cid };
  }
  return null;
}

export function ruleAccountNotSynced(a: AccountLike & { lastSyncAt?: Date | null }): AlertCandidate | null {
  // money-backlog · M1 (2026-08-07) — bỏ qua tài khoản đã huỷ / deactivate.
  // Google Ads không cho fetch nữa nên "chưa sync" là chuyện đương nhiên, không
  // phải sự cố. Trên prod 35 CID DEACTIVE → nếu không bỏ qua sẽ đẻ 35 alert rác
  // mỗi lần cron chạy.
  const cs = (a.computedStatus || '').toUpperCase();
  if (cs === 'CANCELLED' || cs === 'CANCELED' || cs === 'DEACTIVE' || cs === 'DEACTIVATED') return null;

  if (!a.lastSyncAt) return null;
  const ageMs = Date.now() - new Date(a.lastSyncAt).getTime();
  if (ageMs < 60 * 60 * 1000) return null;
  const mins = Math.round(ageMs / 60000);
  return {
    type: 'ACCOUNT_NOT_SYNCED',
    severity: ageMs > 6 * 60 * 60 * 1000 ? 'HIGH' : 'MEDIUM',
    title: `Tài khoản chưa sync · ${a.cid}`,
    message: `Last sync: ${mins} phút trước`,
    relatedCid: a.cid,
  };
}

export function ruleCampaignNoSpend(c: CampaignLike, cid: string): AlertCandidate | null {
  if (c.status !== 'ENABLED') return null;
  const imp = c.impressions || 0;
  const clk = c.clicks || 0;
  if (imp > 0 || clk > 0) return null;
  return {
    type: 'CAMPAIGN_ENABLED_NO_SPEND',
    severity: 'MEDIUM',
    title: `Campaign chạy nhưng 0 impressions: ${c.campaignName}`,
    message: `CID ${cid} · campaign ENABLED nhưng impressions = 0 hôm nay`,
    relatedCid: cid,
    relatedCampaignId: c.id,
  };
}

export function ruleCampaignSpendSpike(c: CampaignLike, avgLast3Days: number, cid: string): AlertCandidate | null {
  const cost = c.cost || 0;
  if (avgLast3Days <= 0) return null;
  if (cost <= avgLast3Days * 1.5) return null;
  const pct = Math.round(((cost - avgLast3Days) / avgLast3Days) * 100);
  return {
    type: 'CAMPAIGN_SPEND_SPIKE',
    severity: cost > avgLast3Days * 2 ? 'HIGH' : 'MEDIUM',
    title: `Chi tiêu đột biến: ${c.campaignName}`,
    message: `Hôm nay ${fmtMoney(cost, c.currency)} · trung bình 3 ngày ${fmtMoney(avgLast3Days, c.currency)} (+${pct}%)`,
    relatedCid: cid,
    relatedCampaignId: c.id,
  };
}

export function ruleNewCampaign(c: CampaignLike, cid: string): AlertCandidate {
  return {
    type: 'NEW_CAMPAIGN_DETECTED',
    severity: 'LOW',
    title: `Campaign mới: ${c.campaignName}`,
    message: `CID ${cid} có campaign mới · cost ${fmtMoney(c.cost, c.currency)}`,
    relatedCid: cid,
    relatedCampaignId: c.id,
  };
}

export function ruleCtrDrop(c: CampaignLike, avgCtrLast3: number, cid: string): AlertCandidate | null {
  const ctr = c.ctr || 0;
  if (avgCtrLast3 <= 0 || ctr >= avgCtrLast3 * 0.5) return null;
  if (avgCtrLast3 < 1) return null;
  return {
    type: 'CTR_DROP',
    severity: 'MEDIUM',
    title: `CTR giảm mạnh: ${c.campaignName}`,
    message: `Hôm nay ${ctr.toFixed(2)}% · 3-day avg ${avgCtrLast3.toFixed(2)}%`,
    relatedCid: cid,
    relatedCampaignId: c.id,
  };
}

// K4a-REMIND (2026-08-30) · Commission entry TRẠNG THÁI: PENDING quá hạn 3 ngày sau expectedAt.
// Ngưỡng 3 ngày = PLAN §14 G5 (Jason PASS 29/08). RULE-3 pattern: kèm entryId
// vào candidate ⇒ upsertAndDispatch dedupe theo (type, relatedCommissionEntryId)
// ⇒ mỗi entry đúng 1 alert OPEN cùng lúc; auto-resolve khi status ≠ 'PENDING'
// hoặc expectedAt bị dời (lifecycle::resolveClearedForCommission).
export type CommissionEntryLike = {
  id: number;
  status: string;
  expectedAt?: Date | null;
  offerName?: string | null;
  grossAmount?: number | null;
  currency?: string | null;
  matchedCid?: string | null;
};

export const COMMISSION_OVERDUE_DAYS = 3;

export function ruleCommissionOverdue3d(e: CommissionEntryLike, now: Date = new Date()): AlertCandidate | null {
  if (e.status !== 'PENDING') return null;
  if (!e.expectedAt) return null;
  const cutoff = now.getTime() - COMMISSION_OVERDUE_DAYS * 24 * 60 * 60 * 1000;
  const expectedMs = new Date(e.expectedAt).getTime();
  if (expectedMs >= cutoff) return null;
  const daysLate = Math.floor((now.getTime() - expectedMs) / (24 * 60 * 60 * 1000));
  const label = e.offerName || `entry #${e.id}`;
  return {
    type: 'COMMISSION_OVERDUE_3D',
    severity: 'MEDIUM',
    title: `Hoa hồng PENDING quá hạn ${daysLate} ngày · ${label}`,
    message: e.grossAmount != null && e.currency
      ? `${fmtMoney(Number(e.grossAmount), e.currency)} · dự kiến ${new Date(e.expectedAt).toISOString().slice(0, 10)}`
      : `Dự kiến ${new Date(e.expectedAt).toISOString().slice(0, 10)}`,
    // relatedCid dùng matchedCid nếu có (giữ nhất quán khuôn cũ · để /alerts filter theo CID còn ra),
    // rỗng ⇒ chuỗi rỗng (không cản dedupe · relatedCommissionEntryId mới là khoá thật).
    relatedCid: e.matchedCid || '',
    relatedCommissionEntryId: e.id,
  };
}

export function ruleCpcSpike(c: CampaignLike, avgCpcLast3: number, cid: string): AlertCandidate | null {
  const cpc = c.avgCpc || 0;
  if (avgCpcLast3 <= 0 || cpc <= avgCpcLast3 * 1.5) return null;
  return {
    type: 'CPC_SPIKE',
    severity: 'MEDIUM',
    title: `CPC tăng đột biến: ${c.campaignName}`,
    message: `Hôm nay ${fmtMoney(cpc, c.currency)} · 3-day avg ${fmtMoney(avgCpcLast3, c.currency)}`,
    relatedCid: cid,
    relatedCampaignId: c.id,
  };
}

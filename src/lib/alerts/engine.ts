import { prisma } from '../db';
import { dispatchAlertTelegram } from '../telegram';
import { notifyAlertCreated } from '../notifications';
import { emitEvent } from '../event-bus';
import { serialize } from '../prisma-serialized';
import * as rules from './rules';
import {
  STATE_TYPES_ACCOUNT,
  STATE_TYPES_CAMPAIGN,
  SILENT_TYPES,
  campaignKey,
  resolveClearedForAccount,
  resolveClearedForCommission,
} from './lifecycle';

const STATE_ACCOUNT_SET: Set<string> = new Set(STATE_TYPES_ACCOUNT);
const STATE_CAMPAIGN_SET: Set<string> = new Set(STATE_TYPES_CAMPAIGN);

export type EvalContext = {
  cid: string;
  newCampaignIds: Set<number>;
};

export async function evaluateAccount(accountId: number, ctx: EvalContext) {
  const account = await prisma.googleAdsAccount.findUnique({
    where: { id: accountId },
    include: { campaigns: true },
  });
  if (!account) return [];

  const candidates: rules.AlertCandidate[] = [];

  const accLike = {
    cid: account.cid,
    status: account.status,
    paymentStatus: account.paymentStatus,
    billingDate: account.billingDate,
    billingRemainingDays: account.billingRemainingDays,
    lastSyncAt: account.lastSyncAt,
  };
  push(candidates, rules.ruleBillingDueSoon(accLike));
  push(candidates, rules.rulePaymentIssue(accLike));
  push(candidates, rules.ruleAccountStatus(accLike));

  const today = new Date().toISOString().slice(0, 10);
  for (const rawC of account.campaigns) {
    const c = serialize(rawC);
    push(candidates, rules.ruleCampaignNoSpend(c, account.cid));
    if (ctx.newCampaignIds.has(c.id)) candidates.push(rules.ruleNewCampaign(c, account.cid));

    // 🟡 NỢ (2026-08-11 khối S) — `CampaignDailyMetric.cost/clicks/impressions`
    // là SNAPSHOT LUỸ KẾ ghi LẶP (xem [[campaign-daily-metric-is-snapshot]]).
    // Hệ quả CỤ THỂ ở đây: `avg(last3.cost)` = tổng luỹ kế của 3 lần sync gần
    // nhất chia 3 ≈ tổng luỹ kế (3 số giống nhau); so với `c.cost` hôm nay
    // (cũng tổng luỹ kế) ⇒ luôn "phẳng" ⇒ `ruleCampaignSpendSpike` KHÔNG bao
    // giờ đỏ. Cùng lớp lỗi với `anomaly.ts`. Chưa vá cùng lý do.
    const last3 = serialize(await prisma.campaignDailyMetric.findMany({
      where: { campaignId: c.id, date: { not: today } },
      orderBy: { date: 'desc' }, take: 3,
    }));
    if (last3.length >= 1) {
      const avgCost = avg(last3.map((m) => m.cost));
      const avgCtr = avg(last3.map((m) => m.ctr));
      const avgCpc = avg(last3.map((m) => m.avgCpc));
      push(candidates, rules.ruleCampaignSpendSpike(c, avgCost, account.cid));
      push(candidates, rules.ruleCtrDrop(c, avgCtr, account.cid));
      push(candidates, rules.ruleCpcSpike(c, avgCpc, account.cid));
    }
  }

  await Promise.allSettled(
    candidates.map((cand) => upsertAndDispatch(cand)),
  );

  // money-backlog · M1 (2026-08-07) — auto-resolve alert TRẠNG THÁI đã hết điều kiện.
  // Gom loại/khoá campaign từ candidates vừa bắn cho CID này, rồi resolve mọi
  // alert TRẠNG THÁI OPEN không nằm trong tập đó.
  //
  // 🟥 ACCOUNT_NOT_SYNCED KHÔNG do evaluateAccount sinh (chỉ evaluateAllAccountsForStaleness
  //    sinh), nên nó LUÔN bị resolve mỗi lần sync xong CID này. ĐÚNG THIẾT KẾ:
  //    account vừa sync xong = "hết cũ", cron /api/cron/alerts sẽ sinh lại sau 1h
  //    nếu vẫn chưa sync mới. Đừng "sửa" bằng cách bỏ ACCOUNT_NOT_SYNCED khỏi
  //    STATE_TYPES_ACCOUNT — làm vậy sẽ mất auto-resolve cho luồng cron.
  const firedAccountTypes = new Set<string>();
  const firedCampaignKeys = new Set<string>();
  for (const c of candidates) {
    if (STATE_ACCOUNT_SET.has(c.type)) firedAccountTypes.add(c.type);
    else if (STATE_CAMPAIGN_SET.has(c.type)) firedCampaignKeys.add(campaignKey(c.type, c.relatedCampaignId ?? null));
  }
  await resolveClearedForAccount(account.cid, firedAccountTypes, firedCampaignKeys);
  // KHÔNG dispatch Telegram / notifyAlertCreated ở đây (D3 · đóng là tin tốt).

  return candidates;
}

// K4a-REMIND (2026-08-30) · scan cross-workspace CommissionEntry cho PENDING quá hạn 3 ngày.
// Gọi từ /api/cron/alerts (runAsSystem để bỏ workspace filter · khớp evaluateAllAccountsForStaleness khuôn).
// Auto-resolve alert cho entry không còn quá hạn qua resolveClearedForCommission (khuôn D1).
export async function evaluateCommissionsForOverdue() {
  // Chỉ đọc entry có status='PENDING' AND expectedAt IS NOT NULL (rule tự lọc thêm ngưỡng 3 ngày).
  // 🟥 D211: query có ORDER BY (id asc) + limit cứng để tránh runaway trong ca có vài chục nghìn dòng
  // (khuôn takeWithWarn không dùng ở đây vì evaluate cross-workspace chạy trong cron, không phải render).
  const pending = await prisma.commissionEntry.findMany({
    where: {
      status: 'PENDING',
      expectedAt: { not: null },
    },
    select: {
      id: true,
      status: true,
      expectedAt: true,
      grossAmount: true,
      currency: true,
      matchedCid: true,
      offer: { select: { offerName: true } },
    },
    orderBy: { id: 'asc' },
    take: 5000, // trần cứng · pre-golive dataset nhỏ · alert lookup không phải scan-hot
  });
  const now = new Date();
  const created: rules.AlertCandidate[] = [];
  const stillOverdueIds = new Set<number>();
  for (const e of pending) {
    const cand = rules.ruleCommissionOverdue3d(
      {
        id: e.id,
        status: e.status,
        expectedAt: e.expectedAt,
        offerName: e.offer?.offerName ?? null,
        grossAmount: e.grossAmount != null ? Number(e.grossAmount) : null,
        currency: e.currency,
        matchedCid: e.matchedCid,
      },
      now,
    );
    if (cand) {
      created.push(cand);
      stillOverdueIds.add(e.id);
      await upsertAndDispatch(cand);
    }
  }
  const resolvedCount = await resolveClearedForCommission(stillOverdueIds);
  return { created, resolvedCount };
}

export async function evaluateAllAccountsForStaleness() {
  const accounts = await prisma.googleAdsAccount.findMany({
    select: { id: true, cid: true, lastSyncAt: true, computedStatus: true },
  });
  const created: rules.AlertCandidate[] = [];
  for (const a of accounts) {
    // money-backlog · M1 · truyền computedStatus vào để rule tự bỏ qua CANCELLED/DEACTIVE
    // (tài khoản đã huỷ/deactivate thì RPC không fetch được nữa, "không sync" là
    // chuyện đương nhiên chứ không phải sự cố → 35 CID DEACTIVE sẽ đẻ 35 alert
    // rác nếu bỏ qua).
    const cand = rules.ruleAccountNotSynced({ cid: a.cid, lastSyncAt: a.lastSyncAt, computedStatus: a.computedStatus });
    if (cand) {
      created.push(cand);
      await upsertAndDispatch(cand);
    }
  }
  return created;
}

async function upsertAndDispatch(candidate: rules.AlertCandidate) {
  // K4a-REMIND (2026-08-30) · dedupe khoá phụ thuộc trục:
  //   commission-scoped (relatedCommissionEntryId != null) ⇒ (type, relatedCommissionEntryId)
  //   account/campaign      (relatedCommissionEntryId == null) ⇒ (type, relatedCid, relatedCampaignId)
  // Alert row cũ (pre-K4a) luôn relatedCommissionEntryId=null ⇒ nhánh cũ giữ nguyên hành vi.
  const isCommissionScoped = candidate.relatedCommissionEntryId != null;
  const dedupeWhere = isCommissionScoped
    ? {
        type: candidate.type,
        relatedCommissionEntryId: candidate.relatedCommissionEntryId ?? null,
        status: 'OPEN',
      }
    : {
        type: candidate.type,
        relatedCid: candidate.relatedCid,
        relatedCampaignId: candidate.relatedCampaignId ?? null,
        // Luôn khớp NULL cho non-commission alerts (rows cũ + rows mới không set field này).
        relatedCommissionEntryId: null,
        status: 'OPEN',
      };
  const existing = await prisma.alert.findFirst({ where: dedupeWhere });
  if (existing) {
    await prisma.alert.update({
      where: { id: existing.id },
      data: {
        lastSeenAt: new Date(),
        severity: candidate.severity,
        message: candidate.message ?? existing.message,
      },
    });
    return existing;
  }
  const created = await prisma.alert.create({
    data: {
      type: candidate.type,
      severity: candidate.severity,
      title: candidate.title,
      message: candidate.message,
      relatedCid: candidate.relatedCid,
      relatedCampaignId: candidate.relatedCampaignId,
      relatedCommissionEntryId: candidate.relatedCommissionEntryId ?? null,
      status: 'OPEN',
    },
  });
  // 🟥 emitEvent LUÔN chạy — event-bus là luồng NỘI BỘ (audit / listener khác),
  // không phải kênh thông báo cho người. SILENT_TYPES chỉ bịt Telegram + in-app.
  emitEvent({ type: 'alert-created', cid: created.relatedCid, severity: created.severity, alertId: created.id, type_: created.type });
  // money-backlog · M2 (2026-08-07 · D14) — SILENT_TYPES bịt cả HAI kênh
  // thông báo cho người khi tạo mới. Xem lifecycle.ts::SILENT_TYPES cho lý do.
  // Alert vẫn được lưu + hiện trong /alerts, chỉ không đánh thức.
  if (!SILENT_TYPES.has(created.type)) {
    await Promise.allSettled([
      dispatchAlertTelegram(created),
      notifyAlertCreated(created).catch(() => undefined),
    ]);
  }
  return created;
}

function push<T>(arr: T[], v: T | null | undefined) { if (v) arr.push(v); }
function avg(arr: Array<number | null | undefined>): number {
  const xs = arr.map((v) => Number(v)).filter((v) => Number.isFinite(v));
  if (xs.length === 0) return 0;
  return xs.reduce((s, v) => s + v, 0) / xs.length;
}

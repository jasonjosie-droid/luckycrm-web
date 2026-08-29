import { Prisma } from '@prisma/client';
import { prisma } from './db';
import { normalizeCid, computeAccountStatus } from './cid';
import { evaluateAccount } from './alerts/engine';
import { emitEvent } from './event-bus';
import { fetchWiseRate } from './util/wise-currency';
import { invalidateDashboardBroad } from './dashboard/cache-invalidator';
import { classifyFee, isKnownLabel } from './fees-taxonomy';
import { SYSTEM_ROOT_SLUG } from './lpp-token';
// §CHOT-SO · PHA 2 (2026-08-26 · D271·D273·D203). decideCloseBookPeriodAction
// là hàm THUẦN (.mjs+.d.mts) — quyết định LOCK/UNLOCK/null. writeCloseBookPeriodAction
// là cửa I/O — pre-check + SQL. Tách file để test import trực tiếp helper thật
// (bài học §CHOT-SO PHA 1 FIX-1), và để hook khác dùng lại được (RULE-3 · D209).
import { decideCloseBookPeriodAction, decideCloseBookReopen, decideCloseBookLockRecord } from './close-book/period-decision.mjs';
import { writeCloseBookPeriodAction, logCloseBookUnlockDenied, logCloseBookLockDenied } from './close-book/period-writer';
// §CHOT-SO-SERVER · D278 · D288 (2026-08-28) — cửa quyền gỡ khoá kỳ chốt sổ.
// Predicate THUẦN (trả boolean); writer thật vẫn là writeCloseBookPeriodAction —
// assertion [E] "ONE writer cho AccountStatementPeriod.closedAt" GIỮ.
import { canClearCloseBookLock } from './close-book/can-clear-close-book-lock';
// HF-SNAPSHOT-DEDUPE · D140 · D141 (18/08 · L77) — chống trùng ở cửa ghi
// BillingSnapshot. Helper thuần `.mjs+.d.mts` (luật 8d), một nguồn cho writer
// + guard + script dọn (RULE-3). computeNetCostNative thay chỗ tính `netCost`
// inline dưới computeUsdFrozen.
import {
  computeNetCostNative,
  pickIncomingBusinessValues,
  sameBusinessValues,
} from './billing-snapshot/dedupe.mjs';
// §K3a-ACT-CORE · D308 (2026-08-29) — whitelist ĐÓNG cho activity kind + caps.
// Sidecar .mjs+.d.mts (ARCH §5 · luật 8e KHÔNG có .ts trùng basename).
import {
  isActivityKind,
  ACTIVITY_EVENTS_PER_ENVELOPE_CAP,
  PAYLOAD_JSON_CAP_BYTES,
} from './activity/kinds.mjs';

// billings-usd (2026-08-02) · Historical USD lock helper.
// Called from sync-upsert per-account. Priority:
//   1. Extension provided convRateUsd (backward compat) → use it
//   2. Currency is USD → rate = 1
//   3. Fetch Wise NOW (mid-market rate) → cache 10min RAM
// If Wise fetch fails → USD columns null (graceful degradation, native still stored).
// Timestamp convRateAt captures the moment rate was resolved (frozen point in time).
async function computeUsdFrozen(args: {
  currency: string | null;
  extensionRate: number | null;
  native: {
    spendTotal: number | null;
    balanceAmount: number | null;
    paymentsTotal: number | null;
    startingBalance: number | null;
    feesTotal: number | null;
    adjustmentTotal: number | null;
    // money/B2 (2026-08-06 · CANON §2c/§4c · B15/B13) — additive.
    otherCost?: number | null;
    paymentsGross?: number | null;
    paymentsRefunded?: number | null;
    // money-backlog · M3 (2026-08-07) — tách feesTotal → taxAmount + feeAmount
    // theo classifyFee(). M3-b (đính chính): threshold KHÔNG dùng cột mới —
    // paymentThresholdAmount (native) đã có sẵn từ trước, chỉ thêm USD frozen
    // counterpart. Cả 3 nullable/additive; ext bản cũ không có feesBreakdown →
    // tax/fee = null, graceful degradation (fetch-data.ts đã có fallback dùng
    // feesTotalUsd).
    taxAmount?: number | null;
    feeAmount?: number | null;
    paymentThresholdAmount?: number | null;
  };
}): Promise<Record<string, unknown>> {
  const { currency, extensionRate, native } = args;
  let rate: number | null = null;
  let convRateAt: Date | null = null;

  if (extensionRate != null && Number.isFinite(extensionRate) && extensionRate > 0) {
    rate = extensionRate;
    convRateAt = new Date();
    // H2 fix (2026-08-03): opaque /api/lpp/sync path stays open per Jason's
    // decision — but log deviation vs authoritative Wise rate so poisoned
    // payloads (e.g. VND stamped with convRateUsd=1 instead of ~4e-5, ~25000x
    // inflation) leave a paper trail in SyncLog. Fire-and-forget so sync latency
    // is unchanged (Wise cache is in-memory 10min so this is ~0ms after warm).
    if (currency && currency.toUpperCase() !== 'USD') {
      fetchWiseRate(currency, 'USD').then((r) => {
        if ('value' in r && r.value > 0) {
          const drift = Math.abs(extensionRate - r.value) / r.value;
          if (drift > 0.05) {
            prisma.syncLog.create({
              data: {
                source: 'lpp-fx-drift',
                deviceId: `currency-${currency}`,
                cid: null,
                status: 'warning',
                errorMessage: `FX drift ${(drift * 100).toFixed(1)}% for ${currency}: client=${extensionRate}, wise=${r.value}. Client rate accepted (H2 policy: accept + log).`,
                recordsReceived: 0,
              },
            }).catch(() => {});
          }
        }
      }).catch(() => {});
    }
  } else if (currency && currency.toUpperCase() === 'USD') {
    rate = 1;
    convRateAt = new Date();
  } else if (currency) {
    const r = await fetchWiseRate(currency, 'USD');
    if ('value' in r && r.value > 0) {
      rate = r.value;
      convRateAt = new Date();
    }
    // else: Wise fail → rate stays null → USD columns stay null (graceful)
  }

  // CANON §2 · netCost = spend + otherCost + adj + fees (parity với parser
  // transactions-details.js). root[9] TRƯỚC ĐÂY BỎ SÓT — CID 462 kỳ 2025-10:
  // spend=0 nhưng otherCost=39.6tr ₫ (B15, 2026-08-06).
  // HF-SNAPSHOT-DEDUPE (18/08 · D140·D141) — công thức nay ở helper thuần
  // `billing-snapshot/dedupe.mjs` (RULE-3), writer BillingSnapshot dùng chung.
  const netCost = computeNetCostNative(native);

  const mul = (v: number | null): number | null =>
    (v != null && rate != null) ? Number((v * rate).toFixed(6)) : null;

  return {
    convRateUsd: rate,
    convRateAt,
    spendTotalUsd:       mul(native.spendTotal),
    balanceAmountUsd:    mul(native.balanceAmount),
    paymentsTotalUsd:    mul(native.paymentsTotal),
    startingBalanceUsd:  mul(native.startingBalance),
    feesTotalUsd:        mul(native.feesTotal),
    adjustmentTotalUsd:  mul(native.adjustmentTotal),
    netCostUsd:          mul(netCost),
    // money/B2 — USD frozen cho 3 field mới. otherCost KHÔNG đổi dấu (chi phí
    // vốn dương). paymentsGross/paymentsRefunded đã trị-tuyệt-đối tại parser
    // + normalizePaymentsSign ở caller, mul giữ nguyên dấu dương.
    otherCostUsd:        mul(native.otherCost ?? null),
    paymentsGrossUsd:    mul(native.paymentsGross ?? null),
    paymentsRefundedUsd: mul(native.paymentsRefunded ?? null),
    // money-backlog · M3 (2026-08-07) — USD frozen cho tax/fee/threshold.
    // Cùng cơ chế: nhân convRateUsd cùng lúc với các cột khác, giữ nguyên dấu.
    // native null → USD null (graceful — ext bản cũ chưa gửi feesBreakdown).
    // M3-b: cột `paymentThresholdAmountUsd` (khác `thresholdAmountUsd` trong M3
    // đã rút) — đồng hành với `paymentThresholdAmount` native (schema:335).
    taxAmountUsd:                 mul(native.taxAmount ?? null),
    feeAmountUsd:                 mul(native.feeAmount ?? null),
    paymentThresholdAmountUsd:    mul(native.paymentThresholdAmount ?? null),
  };
}

// v2 shape adds gpmProfile.{name, gpmProfileId, gpmVersion, confidence}
// v1 shape keeps gpmProfile.{gpmProfileName, gpmProfileId} — backward compat
export type EnvelopeGpmProfileV1 = { gpmProfileName?: string | null; gpmProfileId?: string | null };
export type EnvelopeGpmProfileV2 = {
  name?: string | null;
  id?: string | null;
  version?: 'OLD' | 'GLOBAL' | null;
  confidence?: 'HIGH' | 'LOW' | null;
};

export type EnvelopeItem = {
  cid?: string;
  source?: string;
  updatedAt?: string;
  sources?: string[];
  account?: Record<string, unknown> | null;
  overview?: Record<string, unknown> | null;
  campaigns?: Array<Record<string, unknown>> | null;
  fieldSource?: Record<string, string>;
  // v2 additions:
  domains?: unknown;
  finalUrls?: string[];
  topAds?: unknown;
  transactions?: unknown;
  billingAccounting?: {
    startingBalance?: unknown;
    spendTotal?: unknown;
    adjustmentTotal?: unknown;
    feesTotal?: unknown;
    paymentsTotal?: unknown;
    period?: { year?: number; month?: number };
    // L-4 Mức 1 (2026-08-05) — optional 4 fields.
    cards?: unknown;
    feesBreakdown?: unknown;
    lastPayment?: unknown;
    endingBalance?: unknown;
    // money/B2 (2026-08-06 · CANON §2c/§4c · B15/B13) — additive nullable.
    otherCost?: unknown;
    otherCostItems?: unknown;
    paymentsGross?: unknown;
    paymentsRefunded?: unknown;
    // project-cockpit Phase B (2026-08-10 · DATA_CONTRACT §6b · root[6]).
    // Chi tiêu campaign do Google chốt trong kỳ. Shape [{id,name,cost}].
    campaigns?: unknown;
  } | null;
  businessName?: string | null;
  addressLines?: string[] | null;
  convRateUsd?: unknown;
  minSpendBudget?: unknown;
  accountAnchorDate?: string | null;
  primaryAccountType?: number | null;
  createdMs?: number | string | null;
  // v2.1 Gmail identity capture (2026-07-29):
  loginEmail?: string | null;
  authuserIndex?: string | null;
  gmailAccesses?: Array<{
    email: string;
    authuserIndex?: string | null;
    permissionLevel?: string | null;
    role?: string | null;
    isPrimary?: boolean;
  }> | null;
  // v1.0.108 Expert-view fields (2026-07-29):
  country?: string | null;
  alertsTotal?: number | null;
  isManager?: boolean | null;
  // v1.0.113 Hybrid passthrough (2026-07-29):
  extRaw?: Record<string, unknown> | null;
  extRawVersion?: string | null;
  // Phase A (2026-08-03) — LPP "close book" per-item flag. When true and sync
  // is authenticated (non-opaque), server reveals the CID to opts.workspaceId
  // via array_append into sharedWorkspaces + COALESCE stamp closedAt/By.
  // No effect if opaque (SYSTEM stealth) — no workspace to reveal to.
  closeBook?: boolean;
  // §CHOT-SO · PHA 2 (2026-08-26 · D271·D273·D237). WHO closed the CID. Only
  // 'manual' triggers AccountStatementPeriod.closedAt lock (D237: chốt sổ =
  // tuyên bố NGƯỜI). 'auto' | null | undefined ⇒ hook không khoá kỳ, và nếu
  // trước đó có period bị khoá bởi manual thì UNLOCK (D203 vế đối, xuyên
  // Mở-lại-bằng-tay từ ext xuống server). Ext bản cũ không gửi ⇒ undefined =
  // không khoá — an toàn.
  closeBookSource?: 'manual' | 'auto' | null;
};

// §CHOT-SO-SERVER (2026-08-28 · D288 · F3 §6-CHAM). Record chở CỜ ĐỘC LẬP-ITEM.
// Ext bấm "Mở lại" trên CID không có snapshot pending ⇒ items[] không carry
// được — record ở đây chở tín hiệu DƯƠNG. Precedence: `'manual'|'auto'` KHÔNG
// bao giờ đi qua records (items path đã lo), `'manual-reopen'` CHỈ đi qua đây.
export type EnvelopeCloseBookRecord = {
  cid: string;
  source: 'manual' | 'auto' | 'manual-reopen' | null;
  closedAt?: string | null; // audit only — writer server tự stamp thời điểm gỡ
};

// §K3a-ACT-CORE · D308 (2026-08-29 · MULTI:2 data+permissions). Envelope extend
// piggyback nhật ký hoạt động từ LPP (K3b sender). CẤM khai actorUserId/source/
// workspaceId ở đây — server LOOKUP từ opts (khuôn D289 vế 1: existing target's
// ws thắng opts; luật ÂM tối thượng ARCH §2.3 · D308 GUARD b).
export type EnvelopeActivityEvent = {
  type: string;                         // ActivityKind whitelist — server enforce runtime (kinds.ts)
  targetKind?: string | null;
  targetRef?: string | null;
  payloadJson?: string | null;          // ext stringify sẵn (server cap size)
  extTime?: string | null;              // ISO — thời điểm ext báo (metadata)
  dedupeKey: string;                    // ext-derived; server RESPECT (P2002 ⇒ skip + count · D141)
};

export type Envelope = {
  envelopeVersion?: 1 | 2;
  deviceId?: string;
  extensionVersion?: string;
  syncedAt?: string;
  source?: string;
  gpmProfile?: (EnvelopeGpmProfileV1 & EnvelopeGpmProfileV2) | null;
  items?: EnvelopeItem[];
  // §CHOT-SO-SERVER · D288 (2026-08-28). Ext bản cũ không gửi ⇒ undefined ⇒
  // vòng records-loop 0 iteration (backward-compat cứng, không phá hành vi).
  closeBookRecords?: EnvelopeCloseBookRecord[];
  // §K3a-ACT-CORE · D308 (2026-08-29). Ext bản cũ không gửi ⇒ undefined ⇒
  // vòng activity-loop 0 iteration (backward-compat cứng).
  activityEvents?: EnvelopeActivityEvent[];
};

function num(v: unknown): number | null {
  if (v == null) return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

// docs/BILLING_CANON.md §3 · Google RPC trả `paymentsTotal` (root[17]) mang dấu
// ÂM. LKCRM chuẩn hoá về DƯƠNG ngay tại điểm ghi để mọi consumer (widget, tile,
// export, API) đọc cùng một convention. WHITELIST — chỉ áp cho 3 cột payments,
// KHÔNG áp cho `balanceAmount` (dấu balance mang nghĩa: âm=còn dư, dương=nợ).
function normalizePaymentsSign(v: number | null): number | null {
  return v == null ? null : Math.abs(v);
}
function str(v: unknown): string | null {
  if (v == null) return null;
  return typeof v === 'string' ? v : String(v);
}
function jsonStr(v: unknown, cap?: number): string | null {
  if (v == null) return null;
  if (Array.isArray(v)) {
    const arr = cap ? v.slice(0, cap) : v;
    return JSON.stringify(arr);
  }
  if (typeof v === 'object') return JSON.stringify(v);
  return null;
}
function bigOrNull(v: unknown): bigint | null {
  if (v == null) return null;
  try {
    if (typeof v === 'bigint') return v;
    if (typeof v === 'number' && Number.isFinite(v)) return BigInt(Math.trunc(v));
    if (typeof v === 'string' && /^-?\d+$/.test(v)) return BigInt(v);
    return null;
  } catch { return null; }
}

// Read profile name from v2 first, fallback to v1 field.
function pickProfileName(g: Envelope['gpmProfile']): string | null {
  if (!g) return null;
  return (g.name || g.gpmProfileName || null) as string | null;
}
function pickProfileId(g: Envelope['gpmProfile']): string | null {
  if (!g) return null;
  return (g.id || g.gpmProfileId || null) as string | null;
}

async function upsertGpmProfileFromEnvelope(g: Envelope['gpmProfile']): Promise<{ id: number; confidence: 'HIGH' | 'LOW' } | null> {
  const name = pickProfileName(g);
  if (!name) return null;
  const id = pickProfileId(g);
  const version = (g?.version === 'OLD' || g?.version === 'GLOBAL') ? g.version : 'OLD';
  const conf = (g?.confidence === 'LOW') ? 'LOW' : 'HIGH';

  const profile = await prisma.gpmProfile.upsert({
    where: { profileName: name },
    update: { gpmProfileId: id || undefined, gpmVersion: version, lastSeenAt: new Date() },
    create: { profileName: name, gpmProfileId: id, gpmVersion: version, status: 'ACTIVE', lastSeenAt: new Date() },
  });
  return { id: profile.id, confidence: conf };
}

async function upsertProfileAccountLink(
  gpmProfileId: number,
  googleAdsAccountId: number,
  envelopeConfidence: 'HIGH' | 'LOW',
): Promise<'HIGH' | 'LOW'> {
  // Check nếu CID này đã link với profile KHÁC → downgrade cả 2 link LOW để user confirm.
  const otherLinks = await prisma.gpmProfileAccountLink.findMany({
    where: { googleAdsAccountId, NOT: { gpmProfileId } },
    select: { id: true, confidence: true },
  });

  let finalConfidence: 'HIGH' | 'LOW' = envelopeConfidence;
  if (otherLinks.length > 0) {
    finalConfidence = 'LOW';
    // Also mark other conflicting links as LOW (chỉ khi hiện HIGH — không downgrade nếu đã LOW confirmed)
    const toDowngrade = otherLinks.filter((l) => l.confidence === 'HIGH');
    if (toDowngrade.length > 0) {
      await prisma.gpmProfileAccountLink.updateMany({
        where: { id: { in: toDowngrade.map((l) => l.id) } },
        data: { confidence: 'LOW', confirmedAt: null, confirmedById: null },
      });
    }
  }

  await prisma.gpmProfileAccountLink.upsert({
    where: { gpmProfileId_googleAdsAccountId: { gpmProfileId, googleAdsAccountId } },
    update: { lastSeenAt: new Date(), timesSeen: { increment: 1 } },
    create: {
      gpmProfileId,
      googleAdsAccountId,
      confidence: finalConfidence,
      firstSeenAt: new Date(),
      lastSeenAt: new Date(),
      timesSeen: 1,
    },
  });
  return finalConfidence;
}

// v2.1 (2026-07-29): Gmail identity + access joins.
// Gmail is a canonical identity — the same email may be logged into many GPM profiles
// and may have access to many CIDs. We keep GoogleAdsAccount.loginEmailId as PRIMARY
// gmail; GmailAccountAccess enumerates all observed gmails per CID with role.
async function upsertLoginEmail(email: string, authuserIndex?: string | null) {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) return null;
  return prisma.loginEmail.upsert({
    where: { loginEmail: normalized },
    update: {
      lastSeenAt: new Date(),
      authuserIndex: authuserIndex ?? undefined,
    },
    create: {
      loginEmail: normalized,
      authuserIndex: authuserIndex ?? null,
      status: 'ACTIVE',
      lastSeenAt: new Date(),
    },
  });
}

async function upsertGmailAccountAccess(
  loginEmailId: number,
  googleAdsAccountId: number,
  meta: { authuserIndex?: string | null; permissionLevel?: string | null; role?: string | null; isPrimary?: boolean },
) {
  await prisma.gmailAccountAccess.upsert({
    where: { loginEmailId_googleAdsAccountId: { loginEmailId, googleAdsAccountId } },
    update: {
      lastSeenAt: new Date(),
      timesSeen: { increment: 1 },
      authuserIndex: meta.authuserIndex ?? undefined,
      permissionLevel: meta.permissionLevel ?? undefined,
      role: meta.role || undefined,
      isPrimary: meta.isPrimary ?? undefined,
    },
    create: {
      loginEmailId,
      googleAdsAccountId,
      authuserIndex: meta.authuserIndex ?? null,
      permissionLevel: meta.permissionLevel ?? null,
      role: meta.role || 'STANDARD',
      isPrimary: meta.isPrimary ?? false,
      firstSeenAt: new Date(),
      lastSeenAt: new Date(),
      timesSeen: 1,
    },
  });
}

async function upsertGpmProfileGmailLink(
  gpmProfileId: number,
  loginEmailId: number,
  authuserIndex?: string | null,
  isPrimary = false,
) {
  await prisma.gpmProfileGmailLink.upsert({
    where: { gpmProfileId_loginEmailId: { gpmProfileId, loginEmailId } },
    update: {
      lastSeenAt: new Date(),
      timesSeen: { increment: 1 },
      authuserIndex: authuserIndex ?? undefined,
      isPrimary: isPrimary || undefined,
    },
    create: {
      gpmProfileId,
      loginEmailId,
      authuserIndex: authuserIndex ?? null,
      isPrimary,
      firstSeenAt: new Date(),
      lastSeenAt: new Date(),
      timesSeen: 1,
    },
  });
}

// P2 (2026-08-02): opts.workspaceId sets GoogleAdsAccount.workspaceId on CREATE only.
// Existing accounts preserve their workspaceId — a opaque sync (or sync from
// another workspace) of a known CID DOES NOT move it. Isolation for real ownership.
// Callers MUST resolve workspaceId (see /api/lpp/sync opaque-B1 fallback to SYSTEM_ROOT).
// If opts.workspaceId is undefined for a NEW CID row, upsert will throw (workspaceId is required).
// P2.D (2026-08-03): opts.opaque flag — collision detection differentiates opaque (expected)
// from real cross-workspace collision (logged to SyncLog for SYSTEM audit).
export async function upsertEnvelope(body: Envelope, opts: { skipDevice?: boolean; deviceIdOverride?: string; workspaceId?: number; ownerUserId?: number; opaque?: boolean } = {}) {
  if (!body?.items || !Array.isArray(body.items)) throw new Error('no-items');

  const deviceId = opts.deviceIdOverride || body.deviceId || 'unknown';
  const profileName = pickProfileName(body.gpmProfile);
  const profileId = pickProfileId(body.gpmProfile);

  if (!opts.skipDevice) {
    // audit-batch-1 B1.c: tag ownership on CREATE-only (never overwrite existing).
    // Sync source (opts.ownerUserId/opts.workspaceId) = LppToken owner or stealth fallback.
    await prisma.extensionDevice.upsert({
      where: { deviceId },
      update: {
        lastSeenAt: new Date(),
        extensionVersion: body.extensionVersion || undefined,
        gpmProfileName: profileName || undefined,
        gpmProfileId: profileId || undefined,
      },
      create: {
        deviceId,
        deviceToken: deviceId,
        extensionVersion: body.extensionVersion,
        gpmProfileName: profileName,
        gpmProfileId: profileId,
        ownerUserId: opts.ownerUserId ?? null,
        workspaceId: opts.workspaceId ?? null,
      },
    });
  }

  // v2: upsert GpmProfile
  const gpmProfileRef = await upsertGpmProfileFromEnvelope(body.gpmProfile);

  let upsertedAccounts = 0;
  let upsertedCampaigns = 0;
  let lowConfidenceLinks = 0;
  // §HF-SYNC-SILENT · D203 · vế đối của D141+D145 (cửa ghi phải NHÌN THẤY được).
  // Đếm số CID bị nhánh va chạm workspace (line ~656) bỏ qua — TĂNG BẤT KỂ
  // `opts.opaque`, tách khỏi `if (!opts.opaque)` bên trong nhánh log detail.
  // Đưa vào `return` cuối hàm ⇒ tự chảy ra ngoài qua `...result` ở route
  // (`/api/lpp/sync/route.ts:50`) mà RULE-0 giữ nguyên 0 delta.
  let skippedByCidCollision = 0;
  // §HF-ALERT-DROP · V1 (D245) — số lần `evaluateAccount` ném SAU khi item đã
  // được lưu thành công. Trước khối này catch chỉ đẩy chuỗi vào `errors[]`, mà
  // phiên opaque không ai đọc HTTP response ⇒ im lặng hoàn toàn. Đếm ở đây,
  // chảy ra `return` cuối hàm qua `...result` route (RULE-0 · 0 delta).
  let alertEngineErrors = 0;
  // §K3a-ACT-CORE · D308 (2026-08-29) — counter cho activityEvents branch.
  // Opaque path SKIP toàn bộ (D308 GUARD d parity với closeBookRecords) → count.
  // Authenticated path: ingested + duplicate skip (D141 khuôn) + invalid kind
  // (D308 GUARD c chống sáng tác kind ngoài whitelist) + cap-exceeded (P5).
  let activityIngested = 0;
  let activitySkippedOpaque = 0;
  let activitySkippedDuplicate = 0;
  let activitySkippedInvalidKind = 0;
  let activitySkippedCap = 0;
  let activitySkippedPayloadSize = 0;
  const errors: string[] = [];

  for (const item of body.items) {
    const cid = normalizeCid(item.cid);
    if (!cid) { errors.push('skip:bad-cid'); continue; }
    try {
      const acc = (item.account || {}) as Record<string, unknown>;
      const billingRemainingDays = num(acc.billingRemainingDays);

      // v2 billing accounting cluster
      const ba = item.billingAccounting || null;

      // money-backlog · M3 (2026-08-07) — tách thuế/phí từ feesBreakdown[].
      //   VAT/GST/IVA/DST/Sales Tax/Consumption Tax → TAX
      //   France Regulatory / Platform Fee / <phần còn lại> → FEE
      // ba.feesBreakdown = [{label, amount, description}] từ RPC root[14].
      // Trước M3: parser gửi lên, EnvelopeItem khai kiểu, server VỨT (grep 2026-08-07
      // xác nhận 0 đường ghi taxAmount/feeAmount) ⇒ tax+fee 100% NULL trong prod.
      // Fetch-data đã có nhánh fallback dùng feesTotalUsd — tổng KHÔNG sai, M3 chỉ
      // thêm phần TÁCH (báo cáo theo quốc gia).
      const rawFeesBreakdown = Array.isArray((ba as { feesBreakdown?: unknown } | null)?.feesBreakdown)
        ? (ba as { feesBreakdown: unknown[] }).feesBreakdown
        : null;
      let m3TaxNative: number | null = null;
      let m3FeeNative: number | null = null;
      const m3UnknownLabels: string[] = [];
      if (rawFeesBreakdown && rawFeesBreakdown.length > 0) {
        m3TaxNative = 0;
        m3FeeNative = 0;
        for (const f of rawFeesBreakdown) {
          if (!f || typeof f !== 'object') continue;
          const rec = f as { label?: unknown; amount?: unknown };
          const label = typeof rec.label === 'string' ? rec.label : '';
          const amount = num(rec.amount);
          if (amount == null) continue;
          if (classifyFee(label) === 'TAX') m3TaxNative += amount;
          else m3FeeNative += amount;
          if (!isKnownLabel(label)) m3UnknownLabels.push(label);
        }
      }
      // feesBreakdownJson = mảng nguyên [{label, amount, description}] để audit.
      // M7 (2026-08-07): Prisma với Json? + JS `null` ⇒ ghi `'null'::jsonb`
      // (JSON null, KHÔNG phải SQL NULL). Hệ quả: `WHERE feesBreakdownJson
      // IS NOT NULL` đếm nhầm rỗng thành có, và `jsonb_array_length()` báo
      // lỗi khi gặp giá trị null-jsonb. Phải dùng `Prisma.DbNull` để ghi
      // đúng SQL NULL. Đo prod 2026-08-07: 39 dòng jsonb_typeof = 'null'
      // (đang tăng nhanh — cần backfill sau khi ship).
      const m3FeesBreakdownJson: Prisma.InputJsonValue | Prisma.NullTypes.DbNull =
        rawFeesBreakdown && rawFeesBreakdown.length > 0
          ? (rawFeesBreakdown as Prisma.InputJsonValue)
          : Prisma.DbNull;
      // Threshold: đọc `acc.paymentThresholdAmount` (đã ghi ở line 499 bên dưới
      // — LPP transactions-details.extractThreshold() → account-list.js:140 →
      // asRow.threshold → sync-client.js:141 → acc.paymentThresholdAmount, tuyến
      // đã hoạt động từ v1.0.x). M3-b (đính chính): KHÔNG dùng cột mới —
      // paymentThresholdAmount (schema:335) đã có sẵn. Chỉ thêm bạn đồng hành
      // USD frozen `paymentThresholdAmountUsd` (schema:340).
      const m3PaymentThresholdNative = num(acc.paymentThresholdAmount);

      // §ACCTYPE-2AXIS · D257 (2026-08-25) — Loại TK gộp Ngưỡng+Thường thành TKCN.
      // LPP payload có thể còn gửi 'Ngưỡng' hoặc 'Thường' cho đến khi extension
      // update; remap tại cửa NHẬP để DB không sinh lại giá trị Loại TK đã bỏ
      // (migration 20260825000000_kt_acctype_2axis đã dọn dữ liệu cũ).
      const rawAccountType = str(acc.accountType);
      const accountTypeRemapped = rawAccountType === 'Ngưỡng' || rawAccountType === 'Thường'
        ? 'TKCN'
        : rawAccountType;

      const accountData: Record<string, unknown> = {
        accountName: str(acc.accountName),
        currency: str(acc.currency),
        timezone: str(acc.timezone),
        status: str(acc.status),
        permissionLevel: str(acc.permissionLevel),
        accountType: accountTypeRemapped,
        limitText: str(acc.limitText),
        hiddenLimitAmount: num(acc.hiddenLimitAmount),
        currentThresholdAmount: num(acc.currentThresholdAmount),
        balanceAmount: num(acc.balanceAmount),
        totalSpendAmount: num(acc.totalSpendAmount),
        accountCreatedDate: str(acc.accountCreatedDate),
        billingDate: str(acc.billingDate),
        billingRemainingDays,
        paymentMethodType: str(acc.paymentMethodType),
        paymentMethodLast4: str(acc.paymentMethodLast4),
        paymentStatus: str(acc.paymentStatus),
        paymentThresholdAmount: num(acc.paymentThresholdAmount),
        nextPaymentDate: str(acc.nextPaymentDate),
        // money-backlog · M3-c (2026-08-07) — chặn null-clobber cho 3 cột "Last Pay".
        // cleanData (line ~598-601) chỉ lọc `undefined`, KHÔNG lọc `null`. `str()`
        // (:222-224) và `num()` (:209-213) trả `null` khi acc.X là undefined.
        // ⇒ Kỳ không có payment thoả filter (VD kỳ im lặng của postpay đang chờ
        //   ngưỡng — CID 708 T7/2026 payments=0) trước đây sẽ ghi đè cột về NULL,
        //   xoá dữ liệu tốt của kỳ trước → cột "Last Pay" trống hàng loạt.
        // Trước M3-c: ext dùng lastTx (mọi kỳ có ít nhất 1 tx) → bẫy chưa lộ.
        // Sau v1.0.214: ext dùng lastPayment (có thể null) → BẮT BUỘC vá cùng lúc.
        // Semantic sau vá: cột "Last Pay" mang nghĩa "lần thanh toán gần nhất
        // TỪNG thấy", đơn điệu, không bao giờ mất dữ liệu.
        //
        // 🟥 CHỈ áp `?? undefined` cho 3 dòng này. KHÔNG áp cho field khác —
        // nhiều field (VD paymentDeclinedAt, closedAt tương lai) CẦN xoá về null
        // khi rule không còn.
        lastPaymentDate:   str(acc.lastPaymentDate) ?? undefined,
        lastPaymentAmount: num(acc.lastPaymentAmount) ?? undefined,
        lastPaymentType:   str(acc.lastPaymentType) ?? undefined,
        paymentDeclinedAt: str(acc.paymentDeclinedAt),
        paymentWarning: str(acc.paymentWarning),
        currentMonthNetCost: num(acc.currentMonthNetCost),
        overdueBalanceAmount: num(acc.overdueBalanceAmount),
        adsRunningStatus: str(acc.adsRunningStatus),
        campaignsClicks: num(acc.campaignsClicks),
        campaignsImpressions: num(acc.campaignsImpressions),
        campaignsCtr: num(acc.campaignsCtr),
        campaignsAvgCpc: num(acc.campaignsAvgCpc),
        campaignsCost: num(acc.campaignsCost),
        advertisingDomains: jsonStr(item.domains, 20),
        // v2 additions (all nullable, backward compat):
        primaryGpmProfileId: gpmProfileRef?.id ?? undefined,
        businessName: str(item.businessName),
        addressLines: jsonStr(item.addressLines),
        transactions: jsonStr(item.transactions, 100),
        topAds: jsonStr(item.topAds, 20),
        uniqueDomains: jsonStr(item.finalUrls ? [...new Set(item.finalUrls.map((u) => {
          try { return new URL(u).hostname; } catch { return null; }
        }).filter(Boolean))] : null),
        finalUrls: jsonStr(item.finalUrls, 50),
        startingBalance: num(ba?.startingBalance),
        spendTotal: num(ba?.spendTotal),
        adjustmentTotal: num(ba?.adjustmentTotal),
        feesTotal: num(ba?.feesTotal),
        // CANON §3 · normalize payments to positive at write time.
        paymentsTotal: normalizePaymentsSign(num(ba?.paymentsTotal)),
        // money/B2 (2026-08-06 · CANON §2c/§4c · B15/B13).
        // otherCost KHÔNG đổi dấu (chi phí vốn dương).
        // paymentsGross/paymentsRefunded đã trị-tuyệt-đối ở parser; áp
        // normalizePaymentsSign lần nữa để phòng ext bản khác gửi dấu âm.
        otherCost:        num(ba?.otherCost),
        paymentsGross:    normalizePaymentsSign(num(ba?.paymentsGross)),
        paymentsRefunded: normalizePaymentsSign(num(ba?.paymentsRefunded)),
        // money-backlog · M3 (2026-08-07) — 3 field additive/nullable.
        // taxAmount + feeAmount tách từ feesBreakdown (fees-taxonomy.ts).
        // feesBreakdownJson lưu nguyên mảng RPC root[14] để audit.
        // M3-b: threshold KHÔNG cần cột mới — paymentThresholdAmount đã ghi ở
        // line 499 bên trên; paymentThresholdAmountUsd sinh trong computeUsdFrozen.
        taxAmount:          m3TaxNative,
        feeAmount:          m3FeeNative,
        feesBreakdownJson:  m3FeesBreakdownJson,
        periodYear: num(ba?.period?.year),
        periodMonth: num(ba?.period?.month),
        // billings-usd (2026-08-02) — historical USD lock at sync time.
        // Resolve rate: extension-provided (backward compat) OR fetch Wise NOW.
        // Compute all USD amounts frozen. See computeUsdFrozen() below.
        ...(await computeUsdFrozen({
          currency: str(acc.currency),
          extensionRate: num(item.convRateUsd),
          native: {
            spendTotal:      num(ba?.spendTotal),
            balanceAmount:   num(acc.balanceAmount),
            // CANON §3 · also normalize the value fed into USD-frozen compute
            // so paymentsTotalUsd stays sign-consistent with paymentsTotal.
            paymentsTotal:   normalizePaymentsSign(num(ba?.paymentsTotal)),
            startingBalance: num(ba?.startingBalance),
            feesTotal:       num(ba?.feesTotal),
            adjustmentTotal: num(ba?.adjustmentTotal),
            otherCost:        num(ba?.otherCost),
            paymentsGross:    normalizePaymentsSign(num(ba?.paymentsGross)),
            paymentsRefunded: normalizePaymentsSign(num(ba?.paymentsRefunded)),
            // money-backlog · M3 (2026-08-07) — feed 3 native cho USD frozen.
            // M3-b: paymentThresholdAmount (đã có ở acc từ v1.0.x), KHÔNG cột mới.
            taxAmount:              m3TaxNative,
            feeAmount:              m3FeeNative,
            paymentThresholdAmount: m3PaymentThresholdNative,
          },
        })),
        minSpendBudget: num(item.minSpendBudget),
        accountAnchorDate: str(item.accountAnchorDate),
        primaryAccountType: num(item.primaryAccountType),
        createdMs: bigOrNull(item.createdMs),
        // v1.0.108 Expert fields:
        country: str(item.country),
        alertsTotal: num(item.alertsTotal),
        isManager: item.isManager === true ? true : (item.isManager === false ? false : undefined),
        // v1.0.113 Hybrid passthrough — lưu raw payload để field mới không cần migration.
        extRaw: item.extRaw ? (item.extRaw as unknown as object) : undefined,
        extRawVersion: str(item.extRawVersion),
        extRawAt: item.extRaw ? new Date() : undefined,
        lastSyncAt: new Date(),
        lastSeenAt: new Date(),
      };

      const computed = computeAccountStatus({
        status: accountData.status as string | null,
        paymentStatus: accountData.paymentStatus as string | null,
        billingRemainingDays,
        lastSyncAt: accountData.lastSyncAt as Date,
      });

      // Strip undefined values to avoid Prisma clobbering with undefined
      const cleanData: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(accountData)) {
        if (v !== undefined) cleanData[k] = v;
      }

      // P2: workspaceId set on CREATE only. UPDATE preserves original owner
      // (existing accounts never move workspace via sync — even opaque).
      // If new CID and no workspaceId opt provided, fail loudly so upstream fixes.
      const createData: Record<string, unknown> = { cid, ...cleanData, computedStatus: computed };
      if (opts.workspaceId != null) {
        createData.workspaceId = opts.workspaceId;
      } else {
        // Fallback: attempt to look up SYSTEM_ROOT id at runtime.
        // This branch executes only when caller forgets to pass workspaceId.
        const root = await prisma.workspace.findUnique({ where: { slug: SYSTEM_ROOT_SLUG }, select: { id: true } });
        if (!root) throw new Error('workspaceId required and SYSTEM_ROOT not seeded');
        createData.workspaceId = root.id;
      }
      // P-R3: ownerUserId set on CREATE only (like workspaceId). Re-sync of a known
      // CID preserves the original owner — update block below never touches it.
      if (opts.ownerUserId != null) createData.ownerUserId = opts.ownerUserId;
      // P2.D (2026-08-03): CID collision detection. If existing row has different
      // workspaceId than caller's — log incident to SyncLog for audit and SKIP the
      // write entirely (C8 fix 2026-08-03). Previous version passed through to
      // upsert-update with the collider's cleanData, which silently overwrote the
      // true owner's balance/spend/campaign/billing fields — log said "preserved"
      // but the DB write disagreed. Skip logging for opaque syncs (expected
      // pattern — SYSTEM collect).
      const existing = await prisma.googleAdsAccount.findUnique({ where: { cid }, select: { workspaceId: true } });
      if (existing && opts.workspaceId != null && existing.workspaceId !== opts.workspaceId) {
        // §HF-SYNC-SILENT · TĂNG NGOÀI `if (!opts.opaque)` — đếm CẢ HAI ca
        // (opaque lẫn có xác thực). Bọc lại bên trong opaque-check = D203 vi
        // phạm (bất biến "nhận N, ghi M, N−M nhìn thấy được" mất vế opaque).
        skippedByCidCollision++;
        if (!opts.opaque) {
          await prisma.syncLog.create({
            data: {
              source: 'lpp-cid-collision',
              deviceId: `attempted-ws-${opts.workspaceId}→owned-ws-${existing.workspaceId}`,
              cid,
              status: 'warning',
              errorMessage: `CID ${cid} sync from workspace ${opts.workspaceId} rejected — CID owned by workspace ${existing.workspaceId}. Write skipped to preserve original owner's data. Contact SYSTEM to transfer ownership.`,
              recordsReceived: 0,
            },
          }).catch(() => {});
        }
        continue; // do not touch this item's data (campaigns/gmail/etc)
      }
      const account = await prisma.googleAdsAccount.upsert({
        where: { cid },
        update: { ...cleanData, computedStatus: computed },
        create: createData as Parameters<typeof prisma.googleAdsAccount.create>[0]['data'],
      });
      upsertedAccounts++;

      // money-backlog · M3 (2026-08-07) — INV-C + nhãn lạ warnings (SAU upsert
      // để đảm bảo write chính không phụ thuộc SyncLog fail). Cùng pattern INV-B.
      //   INV-C: |taxAmount + feeAmount − feesTotal| ≤ 0.01
      //   Lệch → SyncLog warning, KHÔNG chặn sync (giữ số hiện tại, đội rà tay).
      if (m3TaxNative != null && m3FeeNative != null) {
        const feesTotalCheck = num(ba?.feesTotal);
        if (feesTotalCheck != null) {
          const lhs = m3TaxNative + m3FeeNative;
          const delta = Math.abs(lhs - feesTotalCheck);
          if (delta > 0.01) {
            await prisma.syncLog.create({
              data: {
                source: 'fees-taxonomy-inv-c',
                deviceId: `cid-${cid}`,
                cid,
                status: 'warning',
                errorMessage: `INV-C lệch tại ${cid}: tax=${m3TaxNative} + fee=${m3FeeNative} = ${lhs} ≠ feesTotal=${feesTotalCheck} (delta=${delta.toFixed(6)}). Sync vẫn lưu — kiểm parser hoặc bảng nhãn D8.`,
                recordsReceived: 0,
              },
            }).catch(() => {});
          }
        }
      }
      // Nhãn lạ (ngoài bảng D8) — WARN để đội rà thêm keyword classifyFee.
      // VẪN LƯU (đã phân loại default → FEE khi nhãn không match TAX_RE).
      if (m3UnknownLabels.length > 0) {
        const uniq = Array.from(new Set(m3UnknownLabels));
        await prisma.syncLog.create({
          data: {
            source: 'fees-taxonomy',
            deviceId: `cid-${cid}`,
            cid,
            status: 'warning',
            errorMessage: `Nhãn phí chưa nằm bảng D8: ${uniq.join(', ')}. Đã phân default → FEE. Cập nhật classifyFee / KNOWN_LABEL_RE trong src/lib/fees-taxonomy.ts.`,
            recordsReceived: 0,
          },
        }).catch(() => {});
      }

      // L-4 accrual (2026-08-05, N2/N3/N5) — write billingAccounting into the
      // per-period archive by (cid, year, month) so T7 numbers survive T8 sync.
      // GoogleAdsAccount.periodYear/spendTotal/… keep receiving the latest value
      // (backward compat with readers not yet migrated); dashboards move to this
      // table in the query-axis change (V6, Phase B).
      // F-6 guard: skip write if the target row is already closedAt != null
      // (period locked, N3 close-book).
      const periodYearNum = num(ba?.period?.year);
      const periodMonthNum = num(ba?.period?.month);
      if (
        ba != null &&
        periodYearNum != null &&
        periodMonthNum != null &&
        periodYearNum > 0 &&
        periodMonthNum >= 1 &&
        periodMonthNum <= 12
      ) {
        const periodYear = Math.trunc(periodYearNum);
        const periodMonth = Math.trunc(periodMonthNum);
        const startingBal = num(ba.startingBalance);
        const periodSpend = num(ba.spendTotal);
        const periodAdj = num(ba.adjustmentTotal);
        const periodFees = num(ba.feesTotal);
        // CANON §3 · same normalization as the GoogleAdsAccount write above.
        const periodPayments = normalizePaymentsSign(num(ba.paymentsTotal));
        // endingBalance may arrive from Mức 1 sync-client field (backward-compat null).
        const endingBal = num((ba as { endingBalance?: unknown }).endingBalance);
        // money/B2 (2026-08-06 · CANON §2c/§4c).
        const periodOtherCost = num(ba.otherCost);
        const periodPaymentsGross = normalizePaymentsSign(num(ba.paymentsGross));
        const periodPaymentsRefunded = normalizePaymentsSign(num(ba.paymentsRefunded));
        const periodRate = accountData.convRateUsd as number | null;
        const periodRateAt = accountData.convRateAt as Date | null;
        const periodSpendUsd = periodSpend != null && periodRate != null
          ? Number((periodSpend * periodRate).toFixed(6))
          : null;
        // project-cockpit Phase B (2026-08-10 · DATA_CONTRACT §6b · root[6] · D14 (a)).
        // ═══════════════════════════════════════════════════════════════════
        // 🟥 N1 · null-omit UPDATE (fix 2026-08-10 sau Jason review khối B):
        //   Ext v1.0.214 (chưa reload) gửi billingAccounting KHÔNG có `campaigns`
        //   / `cards`. Nếu UPDATE ghi `Prisma.DbNull` → XOÁ dữ liệu mà v1.0.215
        //   vừa ghi. Suốt rollout, mỗi profile chưa reload là một lượt xoá →
        //   triệt tiêu lý do chọn D14 (a) vì dữ liệu KHÔNG backfill được.
        //   Fix: UPDATE dùng spread null-omit; CREATE giữ DbNull (row mới,
        //   không có prior data để bảo toàn). Tiền lệ: account-store.js:44-51
        //   saveDetail null-omit vì lý do y hệt.
        //
        // 🟨 N3 · `[]` (kỳ rỗng thật) vs undefined (ext cũ) — CỐ Ý phân biệt:
        //   - `undefined` → key vắng khỏi periodJsonUpdate → UPDATE giữ nguyên
        //   - `[]`        → key có mặt với `[]` → UPDATE ghi đè cột về `[]`
        //   Parser LPP trả `[]` khi Google trả 0 campaign (kỳ mới, chưa spend),
        //   khác undefined (ext cũ không có field). billingAccounting object
        //   chỉ được build khi `startingBalance != null || spendTotal != null`
        //   ⇒ nếu ba tới server thì parser đã chạy xong, `[]` là số THẬT.
        //
        // 🟨 N1-tx · vòng nhỏ 2026-08-10 · `transactions` cùng CƠ CHẾ, khác
        //   PREDICATE với campaigns/cards. Lý do bất đối xứng:
        //     · `transactions` là dữ liệu LỊCH SỬ (mỗi tx là 1 điểm sự kiện),
        //       không có bất biến canh như campaigns (Σcost === spendTotal).
        //       Ghi đè NULL/[] = xoá vĩnh viễn nếu kỳ đã trôi khỏi cửa sổ ~6
        //       tháng của Google (không backfill được).
        //     · LPP KHÔNG phân biệt được "kỳ rỗng thật" (0 tx cho kỳ chưa
        //       spend) với "RPC-hỏng trả []" (parser transactions-details.js:119
        //       fallback `[]` khi `root['16']` không phải array). LPP tự vệ ở
        //       sync-client.js:217 bằng `.length` guard — chỉ set
        //       `acc.transactions` khi mảng KHÔNG rỗng. Ngược lại campaigns/cards
        //       LPP bỏ `.length` (line 352-353) vì `[]` là số thật cho chúng.
        //     · Server nhận `payload.transactions = null` (ext cũ HOẶC RPC fail
        //       sau LPP defense) hoặc mảng thật. Chọn "thà không ghi còn hơn
        //       ghi đè nhầm": UPDATE null-omit, CREATE Prisma.DbNull. Cùng
        //       cơ chế N1 nhưng predicate `Array.isArray(...)` vẫn ok — nếu `[]`
        //       lỡ lọt qua LPP defense thì sẽ ghi `[]`, đối xứng với campaigns/cards.
        //   Mức độ thật: đo prod 2026-08-10 mat_tx=0/58 — bug CHƯA NỔ. Tự phục
        //   hồi ở sync kế tiếp chừng nào kỳ còn trong cửa sổ; mất VĨNH VIỄN chỉ
        //   khi lần xoá trùng lúc kỳ trôi khỏi cửa sổ 6 tháng.
        // ═══════════════════════════════════════════════════════════════════
        const rawPeriodCampaigns = (ba as { campaigns?: unknown }).campaigns;
        const rawPeriodCards = (ba as { cards?: unknown }).cards;
        const rawPeriodTransactions = item.transactions;
        const periodJsonUpdate: {
          campaigns?: Prisma.InputJsonValue;
          cards?: Prisma.InputJsonValue;
          transactions?: Prisma.InputJsonValue;
        } = {};
        if (Array.isArray(rawPeriodCampaigns)) {
          periodJsonUpdate.campaigns = rawPeriodCampaigns as Prisma.InputJsonValue;
        }
        if (Array.isArray(rawPeriodCards)) {
          periodJsonUpdate.cards = rawPeriodCards as Prisma.InputJsonValue;
        }
        if (Array.isArray(rawPeriodTransactions)) {
          // Giữ cap 100 (parity với jsonStr(item.transactions, 100) cũ).
          periodJsonUpdate.transactions = rawPeriodTransactions.slice(0, 100) as Prisma.InputJsonValue;
        }

        const existingPeriod = await prisma.accountStatementPeriod.findUnique({
          where: { cid_year_month: { cid, year: periodYear, month: periodMonth } },
          select: { id: true, closedAt: true },
        });
        if (existingPeriod?.closedAt != null) {
          // N3 · Locked period — skip write, leave frozen numbers intact.
          // status='skipped' is grep-distinct from OK/ERROR/warning/success.
          await prisma.syncLog.create({
            data: {
              source: 'l4-period-locked',
              deviceId: `cid-${cid}-period-${periodYear}-${periodMonth}`,
              cid,
              status: 'skipped',
              errorMessage: `AccountStatementPeriod(${cid},${periodYear}-${periodMonth}) is closedAt != null — sync skipped write per N3.`,
              recordsReceived: 0,
            },
          }).catch(() => {});
        } else {
          await prisma.accountStatementPeriod.upsert({
            where: { cid_year_month: { cid, year: periodYear, month: periodMonth } },
            update: {
              accountId: account.id,
              workspaceId: account.workspaceId,
              startingBalance: startingBal,
              spendTotal: periodSpend,
              adjustmentTotal: periodAdj,
              feesTotal: periodFees,
              paymentsTotal: periodPayments,
              endingBalance: endingBal,
              // money/B2 — 3 field additive.
              otherCost: periodOtherCost,
              paymentsGross: periodPaymentsGross,
              paymentsRefunded: periodPaymentsRefunded,
              // 🟥 N1 + N1-tx · null-omit (xem block chuẩn bị ở trên). Spread only when
              // field present — ext v1.0.214 vắng key ⇒ cột giữ dữ liệu cũ.
              // `transactions` đã nằm trong spread, KHÔNG ghi trực tiếp bên dưới nữa.
              ...periodJsonUpdate,
              convRateUsd: periodRate,
              convRateAt: periodRateAt,
              spendTotalUsd: periodSpendUsd,
              lastSyncAt: new Date(),
            },
            create: {
              accountId: account.id,
              workspaceId: account.workspaceId,
              cid,
              year: periodYear,
              month: periodMonth,
              startingBalance: startingBal,
              spendTotal: periodSpend,
              adjustmentTotal: periodAdj,
              feesTotal: periodFees,
              paymentsTotal: periodPayments,
              endingBalance: endingBal,
              otherCost: periodOtherCost,
              paymentsGross: periodPaymentsGross,
              paymentsRefunded: periodPaymentsRefunded,
              // CREATE: row mới, không có prior data ⇒ vắng field = SQL NULL
              // (Prisma.DbNull). `[]` từ parser vẫn ghi thành `[]`.
              campaigns: Array.isArray(rawPeriodCampaigns)
                ? (rawPeriodCampaigns as Prisma.InputJsonValue)
                : Prisma.DbNull,
              cards: Array.isArray(rawPeriodCards)
                ? (rawPeriodCards as Prisma.InputJsonValue)
                : Prisma.DbNull,
              // N1-tx · vòng nhỏ 2026-08-10 (xem block bất đối xứng ở trên).
              // Cùng shape với campaigns/cards ở CREATE; cap 100 parity với UPDATE spread.
              transactions: Array.isArray(rawPeriodTransactions)
                ? (rawPeriodTransactions.slice(0, 100) as Prisma.InputJsonValue)
                : Prisma.DbNull,
              convRateUsd: periodRate,
              convRateAt: periodRateAt,
              spendTotalUsd: periodSpendUsd,
              lastSyncAt: new Date(),
            },
          });

          // project-cockpit Phase B (2026-08-10 · DATA_CONTRACT §4.3 · root[6]).
          // INV-cockpit-B · Σ campaigns[].cost === spendTotal (±0.01).
          // Lệch → SyncLog cảnh báo, VẪN LƯU (không chặn sync — bài học INV-B/INV-C).
          // Chỉ chạy khi có periodCampaigns thật (mảng không rỗng) + spendTotal có mặt.
          // Kỳ rỗng thật (`[]`, length=0) skip: không có cost để sum, không cần so.
          if (Array.isArray(rawPeriodCampaigns) && rawPeriodCampaigns.length > 0 && periodSpend != null) {
            let sumCost = 0;
            let hasCost = false;
            for (const c of rawPeriodCampaigns) {
              if (!c || typeof c !== 'object') continue;
              const costRaw = (c as { cost?: unknown }).cost;
              const cost = num(costRaw);
              if (cost != null) { sumCost += cost; hasCost = true; }
            }
            if (hasCost) {
              const delta = Math.abs(sumCost - Number(periodSpend));
              if (delta > 0.01) {
                await prisma.syncLog.create({
                  data: {
                    source: 'cockpit-b-inv-campaigns-sum',
                    deviceId: `cid-${cid}-period-${periodYear}-${periodMonth}`,
                    cid,
                    status: 'warning',
                    errorMessage: `INV cockpit-B lệch tại (${cid},${periodYear}-${periodMonth}): Σ campaigns[].cost=${sumCost} ≠ spendTotal=${periodSpend} (delta=${delta.toFixed(6)}). Sync vẫn lưu — kiểm parser root[6] hoặc dữ liệu Google trả.`,
                    recordsReceived: 0,
                  },
                }).catch(() => {});
              }
            }
          }
        }

        // CANON §4c B13 · INV-B: |paymentsGross − paymentsRefunded| === |paymentsTotal|
        // (±0.01). Lệch → SyncLog warning, KHÔNG chặn sync. Chỉ chạy khi đủ 3 số
        // để tránh cảnh báo giả từ ext bản cũ chưa gửi gross/refunded.
        if (
          periodPaymentsGross != null &&
          periodPaymentsRefunded != null &&
          periodPayments != null
        ) {
          const lhs = periodPaymentsGross - periodPaymentsRefunded;
          const rhs = Math.abs(periodPayments);
          if (Math.abs(lhs - rhs) > 0.01) {
            await prisma.syncLog.create({
              data: {
                source: 'money-b2-inv-b',
                deviceId: `cid-${cid}-period-${periodYear}-${periodMonth}`,
                cid,
                status: 'warning',
                errorMessage: `INV-B lệch tại (${cid},${periodYear}-${periodMonth}): gross=${periodPaymentsGross} refunded=${periodPaymentsRefunded} → ${lhs} ≠ |paymentsTotal|=${rhs}. Sync vẫn lưu, kiểm parser hoặc refund matching.`,
                recordsReceived: 0,
              },
            }).catch(() => {});
          }
        }
      }

      // CANON §4c · cancelledAt = lần ĐẦU quan sát thấy trạng thái CANCELLED
      // hoặc DEACTIVE. COALESCE trong SQL: không đè lần sau. Nhãn UI phải là
      // "ghi nhận huỷ từ", KHÔNG "ngày huỷ" — GetDetails không có ngày huỷ
      // thật. Ngưỡng cảnh báo Refund due = ≥15 ngày kể từ cancelledAt.
      // C9 (2026-08-06): DEACTIVE cùng nghiệp vụ chờ hoàn tiền với CANCELLED
      // → phủ chung điều kiện. Biến `isRefundPending` (thay `isCancelled`) đọc
      // đúng nghĩa — đây là gate cho hàng đợi hoàn tiền, không chỉ "đã huỷ".
      const statusStr = str(acc.status);
      const isRefundPending =
        statusStr === 'CANCELLED' || statusStr === 'CANCELED' ||
        statusStr === 'DEACTIVE' || statusStr === 'DEACTIVATED' ||
        computed === 'CANCELLED' || computed === 'DEACTIVE';
      const isAliveAgain = statusStr === 'ACTIVE' || statusStr === 'ENABLED' || computed === 'OK';
      if (isRefundPending) {
        await prisma.$executeRaw`
          UPDATE "GoogleAdsAccount"
          SET "cancelledAt" = COALESCE("cancelledAt", NOW())
          WHERE "cid" = ${cid}
        `.catch(() => {});
      } else if (isAliveAgain) {
        // B3.3 · CID sống lại (unban / được reactivate) → reset cancelledAt = NULL
        // để chu kỳ cancel/refund kế tiếp đếm 15 ngày lại từ đầu (CANON §4c).
        // Nếu không reset, cancel lần sau sẽ tính từ ngày cancel LẦN TRƯỚC
        // → cờ "Refund due" trigger sai ngay ngày cancel mới.
        await prisma.$executeRaw`
          UPDATE "GoogleAdsAccount"
          SET "cancelledAt" = NULL
          WHERE "cid" = ${cid} AND "cancelledAt" IS NOT NULL
        `.catch(() => {});
      }

      // Phase A (2026-08-03) — closeBook reveal hook. Runs AFTER upsert +
      // AFTER the collision-guard `continue` above, so a rejected row never
      // gets revealed. Authenticated syncs only — opaque has no ws to reveal
      // to. Idempotent: array_append filtered through DISTINCT UNNEST +
      // COALESCE preserves first-close values on repeat.
      if (item.closeBook === true && !opts.opaque && opts.workspaceId != null) {
        try {
          await prisma.$executeRaw`
            UPDATE "GoogleAdsAccount"
            SET "sharedWorkspaces" = (
                  SELECT ARRAY(SELECT DISTINCT UNNEST("sharedWorkspaces" || ${opts.workspaceId}::int))
                ),
                "closedAt"       = COALESCE("closedAt", NOW()),
                "closedByUserId" = COALESCE("closedByUserId", ${opts.ownerUserId ?? null}::int)
            WHERE "cid" = ${cid}
          `;
          await prisma.syncLog.create({
            data: {
              cid,
              deviceId: `lpp:${opts.workspaceId}:${opts.ownerUserId ?? 'null'}`,
              source: 'lpp-close-book',
              endpoint: '/api/lpp/sync',
              status: 'success',
              recordsReceived: 1,
              errorMessage: null,
            },
          }).catch(() => {});
        } catch (revealErr) {
          errors.push(`reveal-failed:${cid}:${String((revealErr as Error).message).slice(0, 80)}`);
        }
      }

      // §CHOT-SO · PHA 2 (2026-08-26 · D271·D273·D203) — AccountStatementPeriod
      // lock/unlock. Gates trên `closeBookSource === 'manual'` (D237: chốt sổ
      // là tuyên bố NGƯỜI). Chốt máy ('auto') KHÔNG khoá kỳ, hành vi giữ
      // nguyên với hook `closeBook === true` ở trên. UNLOCK bảo D203 vế đối:
      // Mở lại bằng tay ở ext (close-book-un) xuyên xuống server. Pre-check
      // trong writer bảo assertion #6: CID chưa từng chốt ⇒ 0 lệnh ghi/xoá.
      // Cấp thang PHA 1 · lucky-player-ext:sync-client.js:293 gửi trường này.
      const periodAction = decideCloseBookPeriodAction({
        closeBookSource: item.closeBookSource,
        opaque: opts.opaque,
        workspaceId: opts.workspaceId,
      });
      if (periodAction && opts.workspaceId != null) {
        const res = await writeCloseBookPeriodAction({
          prisma,
          cid,
          workspaceId: opts.workspaceId,
          action: periodAction,
          ownerUserId: opts.ownerUserId ?? null,
        });
        if (res.error) errors.push(res.error);
      }

      // Upsert profile-account link (v2 only)
      if (gpmProfileRef) {
        const linkConf = await upsertProfileAccountLink(gpmProfileRef.id, account.id, gpmProfileRef.confidence);
        if (linkConf === 'LOW') lowConfidenceLinks++;
      }

      // v2.1 Gmail identity capture:
      // 1. Primary loginEmail seen in top-right chip (item.loginEmail)
      // 2. Optional extra accesses (item.gmailAccesses) — reserved for future multi-gmail scan.
      const primaryEmail = str(item.loginEmail);
      const primaryAuth = str(item.authuserIndex);
      if (primaryEmail) {
        const le = await upsertLoginEmail(primaryEmail, primaryAuth);
        if (le) {
          await upsertGmailAccountAccess(le.id, account.id, {
            authuserIndex: primaryAuth,
            permissionLevel: str(acc.permissionLevel),
            role: 'PRIMARY',
            isPrimary: true,
          });
          if (gpmProfileRef) {
            await upsertGpmProfileGmailLink(gpmProfileRef.id, le.id, primaryAuth, true);
          }
          // Backfill GoogleAdsAccount.loginEmailId if unset (canonical primary gmail)
          if (!account.loginEmailId) {
            await prisma.googleAdsAccount.update({
              where: { id: account.id },
              data: { loginEmailId: le.id },
            }).catch(() => {});
          }
        }
      }
      // v1.0.108 — auto-surface Google Ads diagnostic alerts.
      // When ext reports alertsTotal > 0 from InsightService/GetDiagnostics,
      // create/refresh a single deduplicated Alert row per CID so /alerts UI
      // surfaces the count. Reset when count drops to 0 or ext stops seeing it.
      const at = num(item.alertsTotal);
      if (at != null && at > 0) {
        await prisma.alert.upsert({
          where: { id: (await prisma.alert.findFirst({
            where: { type: 'GOOGLE_DIAGNOSTIC', relatedCid: cid, status: 'OPEN' },
            select: { id: true },
          }))?.id ?? -1 },
          update: {
            severity: at >= 3 ? 'HIGH' : 'MEDIUM',
            title: `${at} Google Ads diagnostic${at > 1 ? 's' : ''} on ${cid}`,
            message: `InsightService/GetDiagnostics báo ${at} alert`,
            lastSeenAt: new Date(),
            meta: JSON.stringify({ alertsTotal: at }),
          },
          create: {
            type: 'GOOGLE_DIAGNOSTIC',
            severity: at >= 3 ? 'HIGH' : 'MEDIUM',
            title: `${at} Google Ads diagnostic${at > 1 ? 's' : ''} on ${cid}`,
            message: `InsightService/GetDiagnostics báo ${at} alert`,
            relatedCid: cid,
            status: 'OPEN',
            meta: JSON.stringify({ alertsTotal: at }),
            ctaLabel: 'Xem trong Google Ads',
            ctaUrl: `https://ads.google.com/aw/overview?ocid=${cid.replace(/-/g, '')}`,
          },
        }).catch(() => { /* fallback if upsert race */ });
      } else if (at === 0) {
        // Auto-resolve when ext reports no alerts anymore
        await prisma.alert.updateMany({
          where: { type: 'GOOGLE_DIAGNOSTIC', relatedCid: cid, status: 'OPEN' },
          data: { status: 'RESOLVED', resolvedAt: new Date(), resolvedBy: 'auto:ext-sync' },
        }).catch(() => { /* ignore */ });
      }

      // Extra accesses (secondary gmails seen accessing this CID)
      if (Array.isArray(item.gmailAccesses)) {
        for (const ga of item.gmailAccesses) {
          if (!ga?.email) continue;
          const extra = await upsertLoginEmail(ga.email, ga.authuserIndex ?? null);
          if (!extra) continue;
          await upsertGmailAccountAccess(extra.id, account.id, {
            authuserIndex: ga.authuserIndex ?? null,
            permissionLevel: ga.permissionLevel ?? null,
            role: ga.role || 'STANDARD',
            isPrimary: !!ga.isPrimary,
          });
          if (gpmProfileRef) {
            await upsertGpmProfileGmailLink(gpmProfileRef.id, extra.id, ga.authuserIndex ?? null, !!ga.isPrimary);
          }
        }
      }

      if (
        accountData.balanceAmount != null ||
        accountData.currentThresholdAmount != null ||
        accountData.totalSpendAmount != null
      ) {
        // AU4 (2026-08-02) — freeze USD at snapshot creation time.
        // Rate + convRateAt come from the just-computed accountData (computeUsdFrozen ran above).
        // balanceAmountUsd already computed; totalSpendAmountUsd computed inline from totalSpendAmount × rate.
        const rate = accountData.convRateUsd as number | null;
        const nativeTotalSpend = accountData.totalSpendAmount as number | null;
        const totalSpendAmountUsd = (rate != null && nativeTotalSpend != null)
          ? Number((nativeTotalSpend * rate).toFixed(6))
          : null;
        // K8a · D31 (Jason 14/08 · L19) — snap netCostUsd đồng thời để
        // period-diff accrual cùng hệ 2 vế. Lấy từ chính `accountData.netCostUsd`
        // đã tính ở computeUsdFrozen (sync-upsert:109 = mul(netCost 4-vế)).
        // NULL propagates: netCost null → netCostUsd null (đối xứng col chính).
        const netCostUsdSnap = accountData.netCostUsd as number | null;
        // K10 · D31 · D83 (Jason 15/08 · L22) — snap paymentsTotalUsd đồng thời để
        // period-diff CASH cùng hệ 2 vế. Lấy từ chính `accountData.paymentsTotalUsd`
        // đã tính ở computeUsdFrozen (sync-upsert:105 = mul(native.paymentsTotal)).
        // NULL propagates: paymentsTotal null → paymentsTotalUsd null (đối xứng col chính).
        const paymentsTotalUsdSnap = accountData.paymentsTotalUsd as number | null;
        // HF-SNAPSHOT-DEDUPE (18/08 · L77 · D140·D141) — twin NATIVE cho
        // netCost + paymentsTotal, điều kiện để so bằng "giá trị TÀI KHOẢN"
        // (không phải "giá trị của lần chụp"). computeNetCostNative dùng
        // chung với computeUsdFrozen (RULE-3, một thân).
        const netCostSnap = computeNetCostNative({
          spendTotal:      accountData.spendTotal as number | null,
          otherCost:       accountData.otherCost as number | null | undefined,
          adjustmentTotal: accountData.adjustmentTotal as number | null,
          feesTotal:       accountData.feesTotal as number | null,
        });
        const paymentsTotalSnap = accountData.paymentsTotal as number | null;
        // Cửa ghi so 10 field NGHIỆP VỤ với snapshot mới nhất cùng CID.
        // Giống hệt ⇒ KHÔNG tạo dòng (169 lần sync/CID vô hại). Bỏ qua *Usd /
        // rate / capturedAt (Wise-frozen mỗi sync ⇒ dùng để dedupe = vô dụng).
        // Dòng cũ có `netCost`/`paymentsTotal` = NULL (do LPP chưa gửi lần đầu
        // sau migration) ⇒ latest.netCost/paymentsTotal null, incoming.netCost
        // có số ⇒ sameBusinessValues false ⇒ TẠO một dòng mới rồi mới ổn định.
        // Hành vi ĐÚNG · CẤM backfill (D79 · D141).
        const incoming = pickIncomingBusinessValues(accountData, netCostSnap);
        const latest = await prisma.billingSnapshot.findFirst({
          where: { accountId: account.id },
          orderBy: { capturedAt: 'desc' },
          select: {
            balanceAmount: true,
            currentThresholdAmount: true,
            hiddenLimitAmount: true,
            totalSpendAmount: true,
            netCost: true,
            paymentsTotal: true,
            paymentMethodType: true,
            paymentMethodLast4: true,
            paymentStatus: true,
            billingDate: true,
          },
        });
        if (!latest || !sameBusinessValues(latest, incoming)) {
          await prisma.billingSnapshot.create({
            data: {
              accountId: account.id,
              // 10 field NGHIỆP VỤ — nguồn `pickIncomingBusinessValues` để
              // writer và guard ĐỘ PHỦ đọc TỪ CÙNG một nơi (E13 · E21).
              balanceAmount:          incoming.balanceAmount as number | null,
              currentThresholdAmount: incoming.currentThresholdAmount as number | null,
              hiddenLimitAmount:      incoming.hiddenLimitAmount as number | null,
              totalSpendAmount:       incoming.totalSpendAmount as number | null,
              netCost:                incoming.netCost as number | null,
              paymentsTotal:          incoming.paymentsTotal as number | null,
              paymentMethodType:      incoming.paymentMethodType as string | null,
              paymentMethodLast4:     incoming.paymentMethodLast4 as string | null,
              paymentStatus:          incoming.paymentStatus as string | null,
              billingDate:            incoming.billingDate as string | null,
              // AU4 — frozen USD fields (không thuộc BUSINESS_FIELDS · KHÔNG
              // vào phép so, chỉ ghi kèm dòng mới):
              convRateUsd:         rate,
              convRateAt:          accountData.convRateAt as Date | null,
              balanceAmountUsd:    accountData.balanceAmountUsd as number | null,
              totalSpendAmountUsd: totalSpendAmountUsd,
              netCostUsd:          netCostUsdSnap,
              paymentsTotalUsd:    paymentsTotalUsdSnap,
            },
          });
        }
      }

      const campaigns = Array.isArray(item.campaigns) ? item.campaigns : [];
      const today = new Date().toISOString().slice(0, 10);
      const existingNames = new Set(
        (await prisma.campaign.findMany({ where: { accountId: account.id }, select: { campaignName: true } }))
          .map((c) => c.campaignName),
      );
      const newCampaignIds = new Set<number>();
      for (const c of campaigns) {
        const campaignName = str(c.campaignName);
        if (!campaignName) continue;
        const finalUrls = (c.finalUrls || c.final_urls) as unknown;
        const primaryDomain = (() => {
          const arr = Array.isArray(finalUrls) ? finalUrls : null;
          if (!arr || !arr[0]) return null;
          try { return new URL(String(arr[0])).hostname; } catch { return null; }
        })();
        const campaignData = {
          campaignId: str(c.campaignId),
          status: str(c.status),
          budgetAmount: num(c.budgetAmount),
          currency: str(c.currency) || (accountData.currency as string | null),
          clicks: num(c.clicks),
          impressions: num(c.impressions),
          ctr: num(c.ctr),
          avgCpc: num(c.avgCpc),
          cost: num(c.cost),
          actualCost: num(c.actualCost ?? c.cost),
          lastUpdatedAt: new Date(),
          // v2 additions:
          finalUrls: jsonStr(finalUrls, 20),
          primaryDomain,
          budgetAmountMicros: bigOrNull(c.budgetAmountMicros),
          biddingStrategyType: str(c.biddingStrategyType),
          channelType: str(c.channelType),
          startDate: str(c.startDate),
          endDate: str(c.endDate),
        };
        const campaign = await prisma.campaign.upsert({
          where: { accountId_campaignName: { accountId: account.id, campaignName } },
          update: campaignData,
          create: { accountId: account.id, campaignName, ...campaignData },
        });
        upsertedCampaigns++;
        if (!existingNames.has(campaignName)) newCampaignIds.add(campaign.id);
        await prisma.campaignDailyMetric.upsert({
          where: { campaignId_date: { campaignId: campaign.id, date: today } },
          update: {
            clicks: campaignData.clicks ?? undefined,
            impressions: campaignData.impressions ?? undefined,
            ctr: campaignData.ctr ?? undefined,
            avgCpc: campaignData.avgCpc ?? undefined,
            cost: campaignData.cost ?? undefined,
            actualCost: campaignData.actualCost ?? undefined,
            budgetAmount: campaignData.budgetAmount ?? undefined,
            currency: campaignData.currency ?? undefined,
          },
          create: {
            campaignId: campaign.id,
            date: today,
            clicks: campaignData.clicks,
            impressions: campaignData.impressions,
            ctr: campaignData.ctr,
            avgCpc: campaignData.avgCpc,
            cost: campaignData.cost,
            actualCost: campaignData.actualCost,
            budgetAmount: campaignData.budgetAmount,
            currency: campaignData.currency,
          },
        });
      }

      await prisma.syncLog.create({
        data: {
          deviceId,
          cid,
          source: item.source || body.source,
          status: 'OK',
          recordsReceived: 1 + campaigns.length,
        },
      });

      emitEvent({ type: 'sync-received', cid, deviceId, recordsReceived: 1 + campaigns.length });

      try {
        await evaluateAccount(account.id, { cid, newCampaignIds });
      } catch (err) {
        // §HF-ALERT-DROP · V1+V2 (D245) — trước khối này catch CHỈ đẩy chuỗi
        // vào `errors[]`, mà phiên opaque không đọc HTTP response ⇒ mù tuyệt
        // đối. Nay ghi thêm MỘT dòng SyncLog per lần ném (KHÁC khuôn V2 của
        // §HF-SYNC-SILENT: ở đó `cid:null` vì mỗi envelope có nhiều CID va
        // chạm ⇒ gộp tổng; ở đây engine ném là ca HIẾM và cần biết CID nào)
        // + tăng bộ đếm cho ô đếm cấp envelope. GIỮ `errors.push` nguyên xi —
        // đó là kênh HTTP response, không thay thế.
        // `status: 'ERROR'` — mượn khuôn item-level catch (~:1285), khác dòng
        // opaque tổng dùng `'skipped'` vì kia là "bỏ CÓ CHỦ Ý", còn ở đây là
        // "cố gắng nhưng ném". Comment ranh giới D141: engine catch KHÔNG
        // trong sub-record loop, ném là bất thường ⇒ không phá luật chống
        // ngập bảng.
        alertEngineErrors++;
        errors.push(`alert-engine ${cid}: ${(err as Error).message}`);
        await prisma.syncLog.create({
          data: {
            deviceId,
            cid,
            source: 'alert-engine-throw',
            status: 'ERROR',
            recordsReceived: 0,
            errorMessage: (err as Error).message,
          },
        }).catch(() => {});
      }
    } catch (err) {
      errors.push(`item ${cid}: ${(err as Error).message}`);
      await prisma.syncLog.create({
        data: { deviceId, cid, source: item.source, status: 'ERROR', errorMessage: (err as Error).message },
      }).catch(() => {});
    }
  }

  // §CHOT-SO-SERVER · D288 (2026-08-28) — RECORDS PATH (envelope.closeBookRecords[]).
  //
  // Chạy SAU vòng items — độc lập item, không phụ thuộc CID có snapshot pending
  // hay không. Backward-compat cứng: envelope thiếu trường ⇒ `?? []` ⇒ vòng 0
  // iteration, hành vi cũ không đổi.
  //
  // Precedence với items path (F3 · §6-CHAM): `manual`/`auto` KHÔNG bao giờ đi
  // qua đây (items path đã lo); records CHỈ chở `manual-reopen`. Nếu ext bản
  // sau vô ý gửi `manual` ở records ⇒ decideCloseBookReopen trả null, bỏ qua
  // (không double-lock).
  //
  // D288 cửa quyền: canClearCloseBookLock TRUE ⇒ writeCloseBookPeriodAction
  // (REUSE writer khối ② — assertion [E] ONE writer cho closedAt GIỮ) · FALSE
  // ⇒ logCloseBookUnlockDenied (đếm, không im — ARCH §8.2).
  for (const record of body.closeBookRecords ?? []) {
    const rawCid = normalizeCid(record?.cid);
    if (!rawCid) continue;
    // §CHOT-SO-SERVER · FIX-D rev4 (2026-08-28 · D289) — WORKSPACE LOOKUP.
    // Bug FIX-C rev3 (Jason KIEM_TAY QUICK PATH lần 2 phát hiện): writer 'lock'
    // bắn 58 lần nhưng bảng periods vẫn 0 rows `closedAt IS NOT NULL`. Diagnostic
    // SyncLog: deviceId `lpp:3:1` → writer chạy với ws=3, nhưng period CID Jason
    // bấm ở ws=1 (sync từ 26/08). `UPDATE ... WHERE cid=X AND workspaceId=3`
    // → 0 rows affected (period ở ws=1). `opts.workspaceId` từ ext-token KHÔNG
    // NHẤT THIẾT bằng workspaceId period thật; schema `@@unique([cid, year,
    // month])` cấm 2 period cho cùng (cid, tháng) khác ws — 1 CID có DUY NHẤT
    // 1 period per tháng, workspaceId của period là ws sở hữu GỐC (ws đầu sync).
    //
    // D289 vế 1: lookup từ period thật, không dùng opts.workspaceId. Nếu KHÔNG
    // có period nào cho CID ⇒ skip record (D289 GUARD: KHÔNG INSERT period mới
    // trong records loop).
    const existingPeriod = await prisma.accountStatementPeriod.findFirst({
      where: { cid: rawCid },
      select: { workspaceId: true },
    });
    if (!existingPeriod) continue;
    const targetWorkspaceId = existingPeriod.workspaceId;

    // §CHOT-SO-SERVER · FIX-C rev3 (2026-08-28) — records path VẾ LOCK ĐỐI XỨNG.
    // Bug PHA B: panel Chốt sổ bấm CID KHÔNG có snapshot pending ⇒ items path
    // miss. Records path xử `manual` bắn writer 'lock' — cùng writer khối ②,
    // COALESCE first-lock-wins idempotent với items path.
    //
    // D289 vế 2 (FIX-D): gate `canClearCloseBookLock` ĐỐI XỨNG cho lock (rev3
    // không gate — chấp nhận trên giả định "ext chỉ hiển thị CID token owner",
    // nhưng bug ws mismatch chứng minh giả định đó không đủ + tương lai STAFF/
    // LEADER cần scope). Gate dùng `targetWorkspaceId` (từ period), không dùng
    // `opts.workspaceId`.
    const lockAction = decideCloseBookLockRecord({
      source: record?.source,
      opaque: opts.opaque,
      workspaceId: opts.workspaceId,
    });
    if (lockAction === 'lock-request') {
      if (opts.ownerUserId == null) {
        // opaque narrowed (decideCloseBookLockRecord đã trả null) — belt-and-suspenders.
        continue;
      }
      let allowedLock = false;
      try {
        allowedLock = await canClearCloseBookLock({
          prisma,
          userId: opts.ownerUserId,
          workspaceId: targetWorkspaceId, // D289 · dùng ws của period, KHÔNG ws ext-token
          cid: rawCid,
          employeeId: null,
        });
      } catch (err) {
        errors.push(`close-book-lock-check ${rawCid}: ${(err as Error).message}`);
        continue;
      }
      if (!allowedLock) {
        try {
          await logCloseBookLockDenied({
            prisma,
            cid: rawCid,
            workspaceId: targetWorkspaceId,
            ownerUserId: opts.ownerUserId ?? null,
          });
        } catch { /* non-fatal */ }
        continue;
      }
      try {
        const res = await writeCloseBookPeriodAction({
          prisma,
          cid: rawCid,
          workspaceId: targetWorkspaceId, // D289
          action: 'lock',
          ownerUserId: opts.ownerUserId ?? null,
        });
        if (res.error) errors.push(res.error);
      } catch (err) {
        errors.push(`close-book-lock-record ${rawCid}: ${(err as Error).message}`);
      }
      continue;
    }
    const reopenAction = decideCloseBookReopen({
      source: record?.source,
      opaque: opts.opaque,
      workspaceId: opts.workspaceId,
    });
    if (reopenAction !== 'unlock-request') continue;
    // D289: dùng targetWorkspaceId thay opts.workspaceId cho unlock nhánh cũ.
    // D288 GUARD vế 3 — opaque KHÔNG BAO GIỜ tới đây. Cửa quyền đọc userId
    // từ token phía route đã resolve.
    if (opts.ownerUserId == null) {
      try {
        await logCloseBookUnlockDenied({
          prisma,
          cid: rawCid,
          workspaceId: targetWorkspaceId, // D289
          ownerUserId: null,
        });
      } catch { /* non-fatal */ }
      continue;
    }
    let allowed = false;
    try {
      allowed = await canClearCloseBookLock({
        prisma,
        userId: opts.ownerUserId,
        workspaceId: targetWorkspaceId, // D289
        cid: rawCid,
        employeeId: null,
      });
    } catch (err) {
      errors.push(`close-book-reopen-check ${rawCid}: ${(err as Error).message}`);
      continue;
    }
    if (!allowed) {
      try {
        await logCloseBookUnlockDenied({
          prisma,
          cid: rawCid,
          workspaceId: targetWorkspaceId, // D289
          ownerUserId: opts.ownerUserId ?? null,
        });
      } catch { /* non-fatal */ }
      continue;
    }
    // TRUE ⇒ REUSE writer khối ② action 'unlock' — cùng pre-check existsLocked,
    // cùng SET closedAt=NULL + closedByUserId=NULL, cùng syncLog audit.
    try {
      const res = await writeCloseBookPeriodAction({
        prisma,
        cid: rawCid,
        workspaceId: targetWorkspaceId, // D289
        action: 'unlock',
        ownerUserId: opts.ownerUserId ?? null,
      });
      if (res.error) errors.push(res.error);
    } catch (err) {
      errors.push(`close-book-reopen-write ${rawCid}: ${(err as Error).message}`);
    }
  }

  // Dashboard v1 patch P13 · LPP sync batch (and close-book reveal hook,
  // which lives inside this same envelope loop) touches CID counts / spend /
  // reveal-set → invalidate broad dashboard cache so next dashboard read
  // reflects the new state without waiting for the 5-min TTL.
  if (upsertedAccounts > 0 || upsertedCampaigns > 0) {
    invalidateDashboardBroad();
  }

  // §HF-SYNC-SILENT · V2 · MỘT dòng SyncLog TỔNG cho envelope opaque khi có
  // CID bị nhánh va chạm workspace bỏ qua. Khuôn `status='skipped'` mượn từ
  // nhánh `l4-period-locked` (line ~824). Ghi 1 dòng cho cả envelope (KHÔNG
  // mỗi CID một dòng — 89 envelope opaque / 24h × N CID = ngập bảng, đúng lo
  // ngại D141). Nhánh per-CID cho phiên CÓ XÁC THỰC (`lpp-cid-collision`) giữ
  // nguyên hành vi — không đè, không đổi, không kèm vào chỗ này.
  if (opts.opaque && skippedByCidCollision > 0) {
    await prisma.syncLog.create({
      data: {
        source: 'lpp-cid-collision-opaque',
        deviceId: `envelope:${deviceId}`,
        cid: null,
        status: 'skipped',
        recordsReceived: skippedByCidCollision,
        errorMessage: `Envelope opaque: ${skippedByCidCollision} CID bị bỏ vì đã thuộc workspace khác. Nguyên nhân thường là token LPP bị thu hồi hoặc thiếu ⇒ cấp lại token LPP rồi sync lại.`,
      },
    }).catch(() => {});
  }

  // §K3a-ACT-CORE · D308 (2026-08-29) — ACTIVITY EVENTS PATH (envelope.activityEvents[]).
  //
  // Chạy SAU vòng items + closeBookRecords + SyncLog TỔNG. Backward-compat cứng:
  // envelope thiếu trường ⇒ `?? []` ⇒ 0 iteration, hành vi cũ không đổi.
  //
  // D308 GUARD d (opaque skip parity với closeBookRecords vế 3): opaque=SYSTEM
  // sync (D243 stealth) ⇒ SKIP TOÀN BỘ activity events, count → return. KHÔNG
  // ghi activity cho stealth (source='lpp' authenticated là điều kiện cứng).
  //
  // D308 GUARD b (actor LOOKUP server-side · ARCH §2.3 luật ÂM tối thượng):
  // actorUserId = opts.ownerUserId (LppToken.userId resolved ở route.ts trước
  // khi gọi upsertEnvelope · khuôn D289). CẤM lấy từ payload event. Nếu
  // ownerUserId null (dev-time bug) ⇒ skip all events, log error (không ghi
  // activity với actor=null từ LPP path — chỉ system-generated LKCRM hooks
  // được phép actor=null).
  //
  // D308 GUARD a (workspaceId từ opts, không từ payload): opts.workspaceId
  // resolved từ LppToken.workspaceId (route.ts D109 khuôn). Nếu null ⇒ skip.
  //
  // Cap ACTIVITY_EVENTS_PER_ENVELOPE_CAP (P5 flood defense · D141 khuôn).
  const activityEventsInput = body.activityEvents ?? [];
  if (opts.opaque) {
    activitySkippedOpaque = activityEventsInput.length;
  } else if (activityEventsInput.length > 0) {
    // Authenticated path — validate opts trước khi loop (fail-fast).
    if (opts.workspaceId == null || opts.ownerUserId == null) {
      // Không đúng contract authenticated ingest → skip all + note error.
      errors.push(`activity-events skip: opts.workspaceId=${opts.workspaceId} opts.ownerUserId=${opts.ownerUserId} (authenticated ingest cần cả hai · D308 GUARD a+b)`);
      activitySkippedInvalidKind = 0; // giữ 0 (không phải invalid kind, là contract lỗi)
    } else {
      // Cap: cắt ngang tại CAP, đếm phần vượt (P5 · D141).
      const eventsToProcess = activityEventsInput.slice(0, ACTIVITY_EVENTS_PER_ENVELOPE_CAP);
      activitySkippedCap = Math.max(0, activityEventsInput.length - eventsToProcess.length);
      const targetWorkspaceId = opts.workspaceId;
      const targetActorUserId = opts.ownerUserId;
      for (const evt of eventsToProcess) {
        // D308 GUARD c: kind whitelist (chống sáng tác kind ngoài ACTIVITY_KINDS
        // · chống dual-write cho sự kiện quyền đã có audit()).
        if (!isActivityKind(evt?.type)) {
          activitySkippedInvalidKind++;
          continue;
        }
        // Payload cap size (P5). Ext có thể gửi payload lớn (chi tiết campaign),
        // cắt tại đây trước khi ghi.
        const rawPayload = typeof evt.payloadJson === 'string' ? evt.payloadJson : null;
        if (rawPayload != null && Buffer.byteLength(rawPayload, 'utf8') > PAYLOAD_JSON_CAP_BYTES) {
          activitySkippedPayloadSize++;
          continue;
        }
        const dedupeKey = typeof evt.dedupeKey === 'string' && evt.dedupeKey.length > 0
          ? evt.dedupeKey
          : `lpp:${evt.type}:${evt.targetRef ?? '-'}:${Date.now()}`; // fallback nếu ext bug
        const extTime = typeof evt.extTime === 'string' ? new Date(evt.extTime) : null;
        try {
          await prisma.activityEvent.create({
            data: {
              workspaceId: targetWorkspaceId,       // D308 GUARD a · từ opts
              actorUserId: targetActorUserId,        // D308 GUARD b · từ opts (KHÔNG payload)
              source: 'lpp',                         // D308 GUARD parity · envelope path luôn 'lpp'
              type: evt.type,
              targetKind: typeof evt.targetKind === 'string' ? evt.targetKind : null,
              targetRef: typeof evt.targetRef === 'string' ? evt.targetRef : null,
              payloadJson: rawPayload,
              serverTime: new Date(),                // Server authoritative (khuôn D289 vế "server holds truth")
              extTime: extTime != null && !isNaN(extTime.getTime()) ? extTime : null,
              dedupeKey,
            },
            select: { id: true },
          });
          activityIngested++;
        } catch (err) {
          if ((err as { code?: unknown })?.code === 'P2002') {
            // D141 khuôn: duplicate dedupeKey → skip + count (không throw).
            activitySkippedDuplicate++;
          } else {
            errors.push(`activity-event ${evt.type}: ${(err as Error).message}`);
          }
        }
      }
    }
  }

  return {
    upsertedAccounts,
    upsertedCampaigns,
    lowConfidenceLinks,
    // §HF-SYNC-SILENT · số CID bị nhánh va chạm workspace bỏ qua trong envelope
    // này. Route `/api/lpp/sync` spread `...result` ⇒ tự lộ ở JSON response +
    // caller/bề mặt đọc được mà route giữ 0 delta (RULE-0).
    skippedByCidCollision,
    // §HF-ALERT-DROP · số lần `evaluateAccount` ném trong envelope này. Cùng
    // đường lộ (route `...result`, 0 delta). Bề mặt tiêu thụ: chuông sync-health
    // đọc SyncLog `source='alert-engine-throw'` qua `readSyncAlerts24h` (D245).
    alertEngineErrors,
    // §K3a-ACT-CORE · D308 (2026-08-29) — activity counters. Route spread
    // `...result` ⇒ tự lộ ở JSON response, RULE-0 giữ 0 delta.
    activityIngested,
    activitySkippedOpaque,
    activitySkippedDuplicate,
    activitySkippedInvalidKind,
    activitySkippedCap,
    activitySkippedPayloadSize,
    envelopeVersion: body.envelopeVersion || 1,
    gpmProfileBound: !!gpmProfileRef,
    errors,
  };
}

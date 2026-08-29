import { NextResponse } from 'next/server';
import { checkApiRole } from '@/lib/auth';
import { writeWorkspaceId } from '@/lib/ws-scope';
import { prisma } from '@/lib/db';
import { createHash } from 'crypto';
import { rateLimitCheck, ipFromHeaders } from '@/lib/rate-limit';
import { visibleCidList } from '@/lib/access';
// K3a-ACT-CORE · D308 (2026-08-29) — nhật ký COMMISSION_ENTRY_CREATE.
import { emitActivity } from '@/lib/activity/emit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// POST /api/commission/manual
// L-4 v9 (2026-08-05) · One-off commission entry from the UI form.
// Body JSON:
//   { offerName, network?, grossAmount, currency, matchedCid?, notes?,
//     earnedMonth, receivedAt, status }
// status ∈ { PENDING | APPROVED | DECLINED | RECEIVED }
// earnedMonth = "YYYY-MM" (required)
// receivedAt  = "YYYY-MM-DD" (required — used both as entryDate and receivedAt)
//
// Design choice: manual rows have importSource='MANUAL' + importBatchId built
// from (workspace, offer, month, hash of amount + cid + user timestamp) so
// double-submits from the UI stay idempotent within a small window but
// legitimate multiple rows on the same day still land as separate entries
// (hash includes a fresh Date.now-derived salt bucketed per second).

const VALID_STATUSES = new Set(['PENDING', 'APPROVED', 'DECLINED', 'RECEIVED']);

type ManualBody = {
  // IA/N1a (2026-08-12) — offerId? mới: có ⇒ dùng thẳng, KHÔNG find-or-create
  // theo tên (chặn vòi đẻ offer rác với landingDomain=''). offerName GIỮ để
  // tương thích ngược cho consumer chưa bump (v1 picker + commission-import
  // XLSX — Jason chốt 12/08 không chặn file đối tác).
  offerId?: number;
  offerName?: string;
  network?: string | null;
  grossAmount?: number;
  currency?: string;
  matchedCid?: string | null;
  notes?: string | null;
  earnedMonth?: string;
  receivedAt?: string;
  // K4a-REMIND (2026-08-30) · NGÀY DỰ KIẾN nhận · tuỳ chọn. Omit ⇒ NULL persist.
  expectedAt?: string;
  status?: string;
};

export async function POST(req: Request) {
  // L-4 MED-1 (2026-08-05) · Manual commission entry writes money numbers +
  // sets createdById audit — restrict to LEADER+. STAFF can still
  // import XLSX (that path stays checkApiRole('STAFF')) but not fabricate
  // one-off rows. See CommissionClient.tsx canManualEntry prop for UI hide.
  const s = await checkApiRole('LEADER');
  if (s instanceof Response) return s;

  // L-4 FIX-2 (2026-08-05) · Rate limit BEFORE body parse so a spammer can't
  // burn parse cycles. Key on session.sub AND ip so a single compromised session
  // from multiple IPs still hits the same bucket, and a single IP with rotating
  // sessions also gets clamped. 30 writes/60s ≫ any realistic manual-entry pace.
  const ip = ipFromHeaders(req);
  const rl = rateLimitCheck(
    `commission-manual|${s.sub}|${ip}`,
    { limit: 30, windowMs: 60_000 },
  );
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: 'rate-limited', resetInSec: Math.ceil(rl.resetIn / 1000) },
      { status: 429, headers: { 'Retry-After': String(Math.ceil(rl.resetIn / 1000)) } },
    );
  }

  const body = (await req.json().catch(() => null)) as ManualBody | null;
  if (!body) return NextResponse.json({ ok: false, error: 'invalid-json' }, { status: 400 });

  const offerIdInput = typeof body.offerId === 'number' && Number.isFinite(body.offerId) && body.offerId > 0
    ? body.offerId
    : null;
  const offerName = String(body.offerName || '').trim();
  const network = body.network ? String(body.network).trim() : null;
  const grossAmount = Number(body.grossAmount);
  // K3b V2 · D89 · Bỏ `.slice(0, 3)` — đơn vị = dữ liệu, không hằng regex.
  // `USDT` bị cắt còn `USD` là giả mạo — mất phân biệt nơi giữ (Payoneer ↔ ví crypto).
  // Validate qua bảng `Currency` (SoT), 400 nếu không có (V2: "nhập tay ⇒ từ chối").
  const currency = String(body.currency || 'USD').trim().toUpperCase();
  const matchedCid = body.matchedCid ? String(body.matchedCid).trim() : null;
  const notes = body.notes ? String(body.notes).trim() : null;
  const earnedMonth = String(body.earnedMonth || '').trim();
  const receivedAt = String(body.receivedAt || '').trim();
  // K4a-REMIND · optional · rỗng/undefined ⇒ NULL persist. Validate YYYY-MM-DD only when present.
  const expectedAt = body.expectedAt ? String(body.expectedAt).trim() : '';
  const status = String(body.status || 'RECEIVED').trim().toUpperCase();

  // IA/N1a (2026-08-12) — offerId? có ⇒ bỏ qua yêu cầu offerName; không thì
  // giữ nhánh cũ (offerName bắt buộc, find-or-create). Tương thích ngược.
  if (offerIdInput == null && !offerName) {
    return NextResponse.json({ ok: false, error: 'missing-offerId-or-offerName' }, { status: 400 });
  }
  if (!Number.isFinite(grossAmount) || grossAmount === 0) {
    return NextResponse.json({ ok: false, error: 'invalid-grossAmount' }, { status: 400 });
  }
  // K3b V2 · Currency SoT = bảng, KHÔNG regex `[A-Z]{3}` (E8 · loại đơn vị 4-6 ký tự
  // như USDT/USDC bị lọt). Chấp nhận mã trong Currency table + active.
  if (!currency) {
    return NextResponse.json({ ok: false, error: 'missing-currency' }, { status: 400 });
  }
  const currencyRow = await prisma.currency.findFirst({
    where: { code: currency, active: true },
    select: { id: true, code: true },
  });
  if (!currencyRow) {
    return NextResponse.json({
      ok: false,
      error: `invalid-currency (không có trong bảng Currency: ${currency})`,
    }, { status: 400 });
  }
  if (!/^\d{4}-\d{2}$/.test(earnedMonth)) {
    return NextResponse.json({ ok: false, error: 'earnedMonth must be YYYY-MM' }, { status: 400 });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(receivedAt)) {
    return NextResponse.json({ ok: false, error: 'receivedAt must be YYYY-MM-DD' }, { status: 400 });
  }
  // K4a-REMIND · expectedAt optional; validate ONLY when non-empty (empty ⇒ NULL persist).
  if (expectedAt && !/^\d{4}-\d{2}-\d{2}$/.test(expectedAt)) {
    return NextResponse.json({ ok: false, error: 'expectedAt must be YYYY-MM-DD when provided' }, { status: 400 });
  }
  if (!VALID_STATUSES.has(status)) {
    return NextResponse.json({ ok: false, error: `invalid-status (allowed: ${[...VALID_STATUSES].join('|')})` }, { status: 400 });
  }
  // Sanity guard — earnedMonth cannot be in the future beyond receivedAt.
  // A commission received 20/08 for kỳ 09/2026 = data-entry error caught at form.
  if (earnedMonth > receivedAt.slice(0, 7)) {
    return NextResponse.json({
      ok: false,
      error: `earnedMonth (${earnedMonth}) later than receivedAt (${receivedAt}) — data entry check?`,
    }, { status: 400 });
  }

  const workspaceId = await writeWorkspaceId(s);

  // L-4 FIX-1 (2026-08-05) · IDOR guard — matchedCid must be visible to the
  // caller under the SAME rules the dashboard uses (visibleAccountsFilter →
  // visibleCidList). Skipping this lets a compromised LEADER-in-ws-A stamp a
  // commission row against a CID owned by ws-B, poisoning that ws's rollup.
  //   visible = null → session has full visibility (SYSTEM or unconstrained
  //                    LEADER in their ws) → skip guard, LEADER can point at
  //                    any CID they can see including bịa (guard is anti-IDOR
  //                    only, NOT a "does CID exist" validator).
  //   visible = []   → nothing visible → always 403.
  //   visible = [_]  → 403 unless matchedCid ∈ list.
  if (matchedCid) {
    const visible = await visibleCidList(s);
    if (visible !== null && !visible.includes(matchedCid)) {
      return NextResponse.json(
        { ok: false, error: 'cid-not-visible' },
        { status: 403 },
      );
    }
  }

  // IA/N1a (2026-08-12) — 2 nhánh resolve offer:
  //   (a) offerId có ⇒ verify thuộc workspace (IDOR guard) → dùng thẳng.
  //       Không đẻ mới ⇒ chặn vòi "landingDomain=''" khi UI mới (V1b picker) gọi.
  //   (b) offerId vắng ⇒ giữ nhánh find-or-create theo offerName (tương thích
  //       ngược cho CommissionClient cũ + commission-import XLSX).
  let offer: { id: number } | null;
  if (offerIdInput != null) {
    offer = await prisma.affiliateOffer.findFirst({
      where: { id: offerIdInput, workspaceId },
      select: { id: true },
    });
    if (!offer) {
      return NextResponse.json(
        { ok: false, error: 'offer-not-visible' },
        { status: 400 },
      );
    }
  } else {
    offer = await prisma.affiliateOffer.findFirst({
      where: { workspaceId, offerName },
      select: { id: true },
    });
    if (!offer) {
      offer = await prisma.affiliateOffer.create({
        data: {
          workspaceId,
          offerName,
          affiliateNetwork: network,
          landingDomain: '',
          refCode: null,
          defaultCurrency: currency,
          payoutModel: 'CPA',
          status: 'ACTIVE',
        },
        select: { id: true },
      });
    }
  }

  // Batch id + row hash — allows same-second dedup but not aggressive.
  const bucketSec = Math.floor(Date.now() / 1000);
  const batchId = `MANUAL-${bucketSec}`;
  const dedupKey = createHash('sha256')
    .update(`${batchId}|${offer.id}|${receivedAt}|${grossAmount}|${matchedCid || ''}|${earnedMonth}`)
    .digest('hex').slice(0, 16);
  const rowKey = `${batchId}-${dedupKey}`;

  try {
    const created = await prisma.commissionEntry.create({
      data: {
        workspaceId,
        affiliateOfferId: offer.id,
        entryDate: receivedAt,
        grossAmount,
        currency,
        // K3b V1 · currencyId = SoT (song song `currency` legacy) — cùng khuôn CampaignTopup.
        currencyId: currencyRow.id,
        matchedCid,
        importSource: 'MANUAL',
        importBatchId: rowKey,
        notes,
        earnedMonth,
        receivedAt: new Date(receivedAt),
        // K4a-REMIND · undefined ⇒ Prisma omits ⇒ column stays NULL (feedback_prisma_json_null_omit_update khuôn).
        expectedAt: expectedAt ? new Date(expectedAt) : undefined,
        status,
        // Explicit user input — never a backfill.
        backfilled: false,
        // L-4 MED-1 (2026-08-05) · Audit trail — who fabricated this row.
        // Soft FK pattern (see 7 sibling models in schema.prisma) so deleting
        // the user does NOT cascade-delete the money row (accounting rule).
        createdById: s.sub,
      },
    });
    // K3a-ACT-CORE · D308 — actor từ session (s.sub, D308 GUARD b) · workspaceId
    // đã resolve server-side. Payload whitelist: gross+currency+earnedMonth+status
    // — CẤM notes (có thể chứa thông tin cá nhân · EV-02).
    try {
      await emitActivity(s, {
        workspaceId,
        kind: 'COMMISSION_ENTRY_CREATE',
        targetKind: 'commission',
        targetRef: String(created.id),
        payload: { grossAmount, currency, earnedMonth, status },
      });
    } catch { /* non-fatal */ }
    return NextResponse.json({ ok: true, entryId: created.id });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: String((err as Error).message) },
      { status: 500 },
    );
  }
}

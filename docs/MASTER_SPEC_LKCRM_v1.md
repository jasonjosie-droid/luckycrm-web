# MASTER SPEC — LuckyCRM v1 (LKCRM) + Lucky Player Pro Sync

> Ngày viết: 2026-07-28 · Deadline user: 31/07/2026 (đã push back → đề xuất 08/08 cho FULL, 31/07 cho MVP-CUT).
> Compiled bởi Claude sau brainstorm session 2026-07-28.
> **File này là canonical spec. Không sửa code trước khi user ký duyệt spec.**

---

## 0. Executive summary

Xây dashboard LKCRM tại `aff.luckycrm.net` gom data từ `LuckyPlayerPro` (LPP) v1.0.90 chạy trên hàng trăm profile GPM Login. Attribution theo Profile name của Antidetect Browser. Filter/report đa chiều. AI 3 provider selectable. RBAC 5 tier gồm MASTERMIND. Deploy DO SGP1 $33/tháng self-hosted Postgres.

**Feature markers trong spec:**
- 🟢 **MVP-CUT** — ship 31/07 (scope cắt)
- 🔵 **FULL-MVP** — ship 08/08 (full scope)
- ⚪ **v2+** — hoãn

---

## 1. Kiến trúc tổng thể

```
┌─────────────────────────────────────────────────────────┐
│  GPM Login (Antidetect Browser)                         │
│  localhost:19995 (Old) / localhost:9495 (Global)        │
│  Profile P1  Profile P2  ...  Profile Pn (100-500)      │
│     │           │                  │                    │
│  ┌──▼───────────▼──────────────────▼──┐                │
│  │  LPP v1.0.90+ Chrome Extension MV3 │                │
│  │  Options + Sidepanel + Popup       │                │
│  │  chrome.storage.local (canonical)  │                │
│  └──┬─────────────────────────────────┘                │
│     │  POST /api/extension/sync/google-ads (v2 env)    │
└─────┼───────────────────────────────────────────────────┘
      │
      ▼  HTTPS Cloudflare (proxied ☁)
┌─────────────────────────────────────────────────────────┐
│  DO Droplet SGP1  ubuntu-24.04                          │
│  ├── Caddy 2 (443/80 reverse proxy)                     │
│  ├── Docker Compose:                                    │
│  │   ├── luckycrm-web (Next.js 15 standalone :3000)     │
│  │   ├── postgres:16 (volume ~/pgdata)                  │
│  │   ├── pgbouncer :6432 (Prisma pooling)               │
│  │   └── redis:7 (cache + BullMQ queue)                 │
│  ├── ufw + fail2ban + auto-security-updates             │
│  └── Backup daily → DO Spaces (30-day retention)        │
└─────────────────────────────────────────────────────────┘
      ▲
      │  AI API calls: Claude / Gemini / OpenAI
      └── AiInsight cache (30-min TTL, promptHash key)
```

**Stack lock:**
- Runtime: Node 20 LTS · Next.js 15 · React 19 · TS 5.7
- DB: Postgres 16 · Redis 7 · Prisma 5.22
- Queue: BullMQ (Redis) — sync ingest, rollup nightly
- AI SDK: `@anthropic-ai/sdk` + `@google/generative-ai` + `openai`
- Cloudflare Pages cho landing `luckycrm.net` (free)
- Caddy 2 tự Let's Encrypt auto-renew

---

## 2. Phased delivery plan

### 🟢 MVP-CUT scope (deadline 31/07 — 4 ngày)

| Phase | Nội dung | Estimate |
|---|---|---|
| **P1** | Prisma migrate SQLite→Postgres · Money→Decimal · 5 model mới · partition | 1.5d |
| **P2** | Sync API v2 · GPM profile attribution · confirmation UI | 2d |
| **P5** | Deploy DO + Cloudflare + CI/CD + backup + smoke test | 1d |
| — | Dashboard giữ nguyên existing widget (không nâng cấp) | 0 |
| — | AI provider giữ nguyên Claude+Gemini hiện có, không thêm OpenAI | 0 |

**31/07 anh có:** `aff.luckycrm.net` HTTPS live, LPP push được, xem list account + filter cơ bản, chưa affiliate KPI, chưa AI upgrade.

### 🔵 FULL-MVP scope (deadline 08/08 — 11 ngày)

| Phase | Nội dung | Estimate |
|---|---|---|
| **P1** | + Prisma migrate + Money + model mới + partition | 1.5d |
| **P2** | + Sync v2 + GPM profile + confirmation UI + rollup jobs | 2.5d |
| **P3** | + Affiliate KPI engine + XLSX/Sheets ingest + Report endpoints | 2.5d |
| **P4** | + Dashboard UI v2 + AI 3 provider streaming | 3d |
| **P5** | + Deploy + CI/CD + backup + smoke | 1.5d |

Mỗi phase ship deployable — anh có thể pause bất kỳ đâu.

---

## 3. Data model — migration v1

### 3.1 Money field migration (P1, 🟢+🔵)

**Vấn đề:** Prisma schema hiện dùng `Float` cho mọi money field (balanceAmount, cost, budgetAmount…). Float rounding error khi cộng dồn triệu row.

**Fix:** migrate sang `Decimal @db.Decimal(18, 6)`.
- 18 digit tổng, 6 sau dấu chấm = dư sức chứa 999,999,999,999.999999 VND/USD
- Prisma runtime map sang `Decimal.js` type — cần convert `.toNumber()` hoặc format ở API boundary
- Migration script chuyển Float → Decimal cast (Postgres tự làm được)

**Field cần migrate:** `hiddenLimitAmount`, `currentThresholdAmount`, `balanceAmount`, `totalSpendAmount`, `paymentThresholdAmount`, `lastPaymentAmount`, `currentMonthNetCost`, `overdueBalanceAmount`, `campaignsCtr`, `campaignsAvgCpc`, `campaignsCost` trên `GoogleAdsAccount`. Tương tự trên `Campaign`, `CampaignDailyMetric`, `BillingSnapshot`, `Payroll`.

### 3.2 Model mới (P1, 🟢+🔵)

```prisma
model GpmProfile {
  id             Int      @id @default(autoincrement())
  workspaceId    Int?
  profileName    String   @unique
  gpmProfileId   String?  // GPM API profile UUID
  gpmVersion     String   // 'OLD' | 'GLOBAL'
  ownerEmployeeId Int?
  owner          Employee? @relation(fields: [ownerEmployeeId], references: [id])
  notes          String?
  status         String   @default("ACTIVE") // ACTIVE, ARCHIVED
  lastSeenAt     DateTime?
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt
  links          GpmProfileAccountLink[]

  @@index([workspaceId, status])
  @@index([ownerEmployeeId])
}

model GpmProfileAccountLink {
  id                 Int      @id @default(autoincrement())
  gpmProfileId       Int
  gpmProfile         GpmProfile @relation(fields: [gpmProfileId], references: [id], onDelete: Cascade)
  googleAdsAccountId Int
  account            GoogleAdsAccount @relation(fields: [googleAdsAccountId], references: [id], onDelete: Cascade)
  firstSeenAt        DateTime @default(now())
  lastSeenAt         DateTime @default(now())
  timesSeen          Int      @default(1)
  confidence         String   @default("HIGH")  // HIGH | LOW (confirmation needed)
  confirmedAt        DateTime?
  confirmedById      Int?

  @@unique([gpmProfileId, googleAdsAccountId])
  @@index([googleAdsAccountId])
  @@index([confidence])
}

model AffiliateOffer {
  id                Int      @id @default(autoincrement())
  workspaceId       Int?
  offerName         String
  affiliateNetwork  String?  // 'Impact' | 'CJ' | 'PartnerStack' | 'Direct' | ...
  landingDomain     String   // primary domain match
  defaultCurrency   String   @default("USD")
  payoutModel       String   @default("CPA") // CPA | RevShare | Hybrid
  payoutAmount      Decimal? @db.Decimal(18, 6)
  payoutPct         Decimal? @db.Decimal(6, 3)
  status            String   @default("ACTIVE")
  notes             String?
  createdAt         DateTime @default(now())
  updatedAt         DateTime @updatedAt
  commissions       CommissionEntry[]
  campaignMaps      CampaignOfferMap[]

  @@unique([workspaceId, offerName])
  @@index([landingDomain])
}

model CommissionEntry {
  id                Int      @id @default(autoincrement())
  workspaceId       Int?
  affiliateOfferId  Int
  offer             AffiliateOffer @relation(fields: [affiliateOfferId], references: [id])
  entryDate         String   // YYYY-MM-DD
  grossAmount       Decimal  @db.Decimal(18, 6)
  currency          String
  matchedCid        String?  // FK loose to GoogleAdsAccount.cid
  matchedCampaignId Int?
  importSource      String   // 'XLSX' | 'SHEETS' | 'MANUAL' | 'API'
  importBatchId     String?  // dedupe key khi re-upload
  notes             String?
  createdAt         DateTime @default(now())

  @@index([workspaceId, entryDate])
  @@index([affiliateOfferId, entryDate])
  @@index([matchedCid])
}

model CampaignOfferMap {
  id                Int      @id @default(autoincrement())
  campaignId        Int      @unique
  campaign          Campaign @relation(fields: [campaignId], references: [id], onDelete: Cascade)
  affiliateOfferId  Int
  offer             AffiliateOffer @relation(fields: [affiliateOfferId], references: [id])
  matchConfidence   Int      @default(100) // 0-100
  matchSource       String   @default("auto") // auto | manual
  createdAt         DateTime @default(now())
  updatedAt         DateTime @updatedAt

  @@index([affiliateOfferId])
}

model DailyRollup {
  id               Int      @id @default(autoincrement())
  workspaceId      Int
  date             String   // YYYY-MM-DD
  gpmProfileId     Int?
  employeeId       Int?
  currency         String
  clicks           Int      @default(0)
  impressions      Int      @default(0)
  cost             Decimal  @default(0) @db.Decimal(18, 6)
  costUsd          Decimal  @default(0) @db.Decimal(18, 6)  // dùng convRateUsd
  activeCampaigns  Int      @default(0)
  activeAlerts     Int      @default(0)
  commissionAmount Decimal  @default(0) @db.Decimal(18, 6)
  commissionUsd    Decimal  @default(0) @db.Decimal(18, 6)
  createdAt        DateTime @default(now())
  updatedAt        DateTime @updatedAt

  @@unique([workspaceId, date, gpmProfileId, employeeId, currency])
  @@index([workspaceId, date])
}

model DailyRollupByOffer {
  id               Int      @id @default(autoincrement())
  workspaceId      Int
  date             String
  affiliateOfferId Int
  currency         String
  cost             Decimal  @default(0) @db.Decimal(18, 6)
  costUsd          Decimal  @default(0) @db.Decimal(18, 6)
  clicks           Int      @default(0)
  commissionAmount Decimal  @default(0) @db.Decimal(18, 6)
  commissionUsd    Decimal  @default(0) @db.Decimal(18, 6)
  roi              Decimal? @db.Decimal(10, 4)  // commission/cost
  createdAt        DateTime @default(now())

  @@unique([workspaceId, date, affiliateOfferId, currency])
  @@index([affiliateOfferId, date])
}
```

### 3.3 Extend model hiện tại (P1, 🟢+🔵)

```prisma
model User {
  role  String  @default("STAFF")  // OLD Role → NEW: MASTERMIND, OWNER, MANAGER, MEDIA_BUYER, VIEWER, STAFF
  // ... existing
}

model GoogleAdsAccount {
  // Existing + add:
  primaryGpmProfileId     Int?
  primaryGpmProfile       GpmProfile? @relation(...)
  businessName            String?
  addressLines            String?  // JSON array
  transactions            String?  // JSON array, cap 100 latest
  topAds                  String?  // JSON array
  uniqueDomains           String?  // JSON array
  finalUrls               String?  // JSON array

  // Billing accounting cluster
  startingBalance         Decimal? @db.Decimal(18, 6)
  spendTotal              Decimal? @db.Decimal(18, 6)
  adjustmentTotal         Decimal? @db.Decimal(18, 6)
  feesTotal               Decimal? @db.Decimal(18, 6)
  paymentsTotal           Decimal? @db.Decimal(18, 6)
  periodYear              Int?
  periodMonth             Int?

  // AwSM blob fields
  convRateUsd             Decimal? @db.Decimal(12, 6)
  minSpendBudget          Decimal? @db.Decimal(18, 6)
  accountAnchorDate       String?
  primaryAccountType      Int?
  createdMs               BigInt?

  // AI-agnostic future
  platform                String   @default("google")  // google | facebook | tiktok

  @@index([workspaceId, primaryGpmProfileId])
  @@index([workspaceId, assignedEmployeeId])
  @@index([platform])
}

model Campaign {
  // Existing + add:
  finalUrls           String?  // JSON array
  primaryDomain       String?  // extracted for filter/index
  budgetAmountMicros  BigInt?
  biddingStrategyType String?
  channelType         String?  // search | display | video
  startDate           String?
  endDate             String?
  platform            String   @default("google")

  @@index([primaryDomain])
  @@index([accountId, status])
}

model Alert {
  ctaLabel  String?
  ctaUrl    String?
}
```

### 3.4 Partition CampaignDailyMetric (P1, 🔵)

Postgres 16 declarative range partition theo `date` (kiểu YYYY-MM):

```sql
-- Migration: convert CampaignDailyMetric thành partitioned table
CREATE TABLE campaign_daily_metric_partitioned (LIKE "CampaignDailyMetric" INCLUDING ALL)
  PARTITION BY RANGE (date);

CREATE TABLE campaign_daily_metric_2026_07 PARTITION OF campaign_daily_metric_partitioned
  FOR VALUES FROM ('2026-07-01') TO ('2026-08-01');
-- ... 12 partition/năm

INSERT INTO campaign_daily_metric_partitioned SELECT * FROM "CampaignDailyMetric";
DROP TABLE "CampaignDailyMetric";
ALTER TABLE campaign_daily_metric_partitioned RENAME TO "CampaignDailyMetric";

-- Cron auto-create partition tương lai (script node hoặc pg_partman)
```

Prisma raw SQL trong migration, model không đổi.

**🟢 MVP-CUT**: SKIP partition, làm sau. Chỉ index đủ dùng đến 5M row.

---

## 4. GPM Profile detection (P2)

### 4.1 Extension changes

**Manifest v2 add `host_permissions`:**
```json
"host_permissions": [
  "https://ads.google.com/*",
  "https://docs.google.com/*",
  "https://payments.google.com/*",
  "https://merchants.google.com/*",
  "http://localhost:19995/*",
  "http://localhost:9495/*"
]
```

### 4.2 Detection algorithm

```
1. Extension SW on install/startup:
   a. Try GET http://localhost:19995/api/v1/profiles/active   → success? → save profileName
   b. Try GET http://localhost:9495/api/v1/profiles/active    → success? → save profileName
   c. Both fail → check if GPM API has other identify endpoint (RECON TASK)
   d. Fallback: prompt user "Chọn profile hiện tại" (dropdown từ /profiles list)

2. Save vào chrome.storage.local['lp_gpm_profile'] = {
     name, id, version: 'OLD'|'GLOBAL', boundAt, confidence: 'HIGH'|'LOW'
   }

3. Mỗi sync envelope kèm:
   {
     gpmProfile: { name, id, version, confidence },
     ...
   }

4. Re-verify mỗi 24h (chrome.alarms). Nếu GPM API trả name khác → confidence downgrade LOW.
```

**RECON TASK Phase 2.1 (30 phút thực địa trên máy anh):**
- Test `GET http://localhost:19995/api/v1/profiles/active` — có endpoint này không?
- Test `GET http://localhost:19995/api/v1/profiles/current` — endpoint alias?
- Kiểm tra header hoặc query GPM gửi khi launch profile.
- Kiểm tra window property, localStorage, cookies mà GPM inject vào profile mới.

Nếu KHÔNG endpoint identify current profile, fallback: **prompt dropdown 1 lần khi extension mới load lần đầu trên profile**. 1 click, xong.

### 4.3 LKCRM confirmation UI (P2, 🟢+🔵)

Route mới: `/dashboard/profile-review`

**Trigger:** khi sync envelope có `gpmProfile.confidence === 'LOW'` HOẶC 1 CID có links[] với nhiều profile khác nhau.

**UI:**
```
┌─ CID cần xác nhận profile ───────────────────┐
│ CID 462-052-5754 (Arcads Main)              │
│ Đang gắn: [Profile-Ops-01 ▼]                │
│ Đề xuất: Profile-Ops-01 (LOW conf)          │
│ Candidates: Profile-Ops-01, Profile-Ops-05  │
│ [Confirm this profile] [Choose different]   │
└──────────────────────────────────────────────┘
```

Sau confirm → `GpmProfileAccountLink.confidence = 'HIGH'`, `confirmedById = user.id`, `confirmedAt = now()`. Extension lần sau tự bind, không re-prompt.

### 4.4 Override profile (P2, 🟢+🔵)

Trên trang detail CID: nút `[Override profile]` → dropdown chọn profile khác → confirm.

---

## 5. Sync API v2 (P2)

### 5.1 Endpoint

`POST /api/extension/sync/google-ads` (giữ path cũ, envelope v2 backward-compat với v1)

**Auth:** header `X-Extension-Device-Id` + `X-Extension-Device-Token` (đã có ExtensionDevice model).

**Rate limit:** 🔵 wire stub → build sau (như user chốt).

### 5.2 Envelope v2 shape

```jsonc
{
  "envelopeVersion": 2,
  "deviceId": "abc-123",
  "extensionVersion": "1.0.91",
  "syncedAt": "2026-07-28T14:00:00Z",
  "source": "options-page-full-refresh",
  "gpmProfile": {
    "name": "Profile-Ops-05",
    "id": "uuid-...",
    "version": "GLOBAL",
    "confidence": "HIGH"
  },
  "items": [
    {
      "cid": "462-052-5754",
      "source": "batch-refresh",
      "updatedAt": "2026-07-28T13:59:50Z",
      "sources": ["rpc", "blob"],
      "account": { /* all extended fields */ },
      "overview": { /* stats */ },
      "campaigns": [ /* extended */ ],
      "topAds": [ /* new */ ],
      "transactions": [ /* new */ ],
      "billingAccounting": {
        "startingBalance": 100,
        "spendTotal": 250,
        "adjustmentTotal": -5,
        "feesTotal": 25,
        "paymentsTotal": 300,
        "period": { "year": 2026, "month": 7 }
      },
      "businessName": "GALAXY GROUP SA 10",
      "addressLines": ["...", "..."],
      "domains": [ /* existing v1 */ ],
      "finalUrls": [ /* new */ ],
      "convRateUsd": 0.000821,
      "fieldSource": { /* per-field HIGH/LOW confidence — optional */ }
    }
  ]
}
```

### 5.3 Ingest pipeline

```
POST → Next.js route handler
  ↓
enqueue BullMQ job "sync-envelope"
  ↓ (return 202 Accepted with jobId)
Worker consumer:
  1. Upsert ExtensionDevice
  2. Upsert GpmProfile (by profileName) → HIGH if new
  3. For each item:
     a. Upsert GoogleAdsAccount (null-omit merge — as per feedback_ui_upgrade_playbook Rule 1.4)
     b. Upsert GpmProfileAccountLink (increment timesSeen, update lastSeenAt)
        - If existing link with different confidence → mark LOW
     c. Insert BillingSnapshot (if billing changed)
     d. Upsert Campaign + CampaignDailyMetric
     e. Insert AffiliateOffer if new domain (auto-detect)
     f. Insert CampaignOfferMap if match confidence >= 70
     g. Emit event: sync-received
     h. Trigger alert engine
  4. Insert SyncLog
```

**Backward compat:** nếu envelope không có `envelopeVersion` → treat as v1, ingest old path.

**🟢 MVP-CUT:** SKIP BullMQ, ingest inline trong route handler (fine cho <50 concurrent push). Wire BullMQ sau.

---

## 6. Affiliate KPI Engine (P3, 🔵 only)

### 6.1 Auto-match Campaign → Offer

```
For each new Campaign:
  1. Extract primaryDomain từ finalUrls[0]
  2. Find AffiliateOffer WHERE landingDomain = primaryDomain
  3. If found → CampaignOfferMap {confidence: 90, source: 'auto'}
  4. If not found → auto-create AffiliateOffer {offerName: primaryDomain, ...defaults}
     then map with confidence: 60
  5. User can manual-override via UI
```

### 6.2 Nightly rollup job

BullMQ cron `0 3 * * *` (3am):

```
For each workspace:
  For each date in last 7 days (idempotent re-compute):
    a. Query CampaignDailyMetric JOIN Campaign JOIN GoogleAdsAccount
       GROUP BY (gpmProfileId, employeeId, currency)
    b. Upsert DailyRollup
    c. GROUP BY (affiliateOfferId, currency) with CommissionEntry aggregation
    d. Compute ROI = commission / cost
    e. Upsert DailyRollupByOffer
    f. Trigger AnomalyBaseline update (existing)
```

Manual trigger button trong dashboard for on-demand recompute.

### 6.3 KPI formulas (canonical — dùng cho UI + AI shape)

**Layer 1 — Traffic health (no commission needed):**

```
CTR_deviation      = (day.ctr - baseline.mean) / baseline.stddev
CPC_deviation      = (day.avgCpc - baseline.mean) / baseline.stddev
Spend_velocity     = day.cost / avg(last_7d_cost)
Budget_pacing      = day.cost / (budget * elapsed_hours_of_day / 24)
Wasted_spend_pct   = sum(cost WHERE status IN ('PAUSED','REMOVED')) / sum(cost)
Domain_concentration = sum(cost of top-3 domains) / sum(all cost)
```

**Layer 2 — Commission-driven:**

```
Effective_CPA   = spend / count(commission entries)
EPC             = commission / clicks
PnL_margin      = (commission - spend) / commission
Payback_ratio   = commission / spend           -- > 1.0 = profitable
BE_CPC          = payout * est_CVR             -- user config target
Hit_rate        = count(profitable_campaigns) / count(all_active)
```

**Layer 3 — Blended:**

```
Offer_blended_ROI    = Σ commission_offer / Σ spend_offer  (across all campaigns → offer)
Currency_norm_ROI    = uses convRateUsd from awsm blob
Cohort_ROI_by_week   = ROI of accounts by launch_week (createdMs → week bucket)
```

**Layer 4 — Anomaly (uses existing `AnomalyBaseline` + `AnomalyDetection`):**

```
For each account/metric:
  z = (today - baseline.mean) / baseline.stddev
  if |z| >= 2.5 → severity WATCH
  if |z| >= 3.5 → severity ACTION
  if |z| >= 5.0 → severity URGENT
  Insert AnomalyDetection + Alert (existing engine)
```

### 6.4 Commission ingest — XLSX + Google Sheets (P3, 🔵)

**XLSX upload:**
- Route `/dashboard/commission/import`
- Server accepts `.xlsx` (max 10MB), parse with `xlsx` npm
- Expected columns: `date, offer_name, network, gross_amount, currency, matched_cid?, notes?`
- Preview grid → confirm → batch insert `CommissionEntry` with `importSource='XLSX'`
- Dedupe key: hash(date + offer_name + gross_amount + matched_cid)

**Google Sheets sync:**
- Setup: OAuth consent (Google) → user paste Sheet ID + range (e.g. `Sheet1!A2:G`)
- Cron every 15 min pull → same parser → upsert
- Store OAuth refresh_token trong `WorkspaceIntegration` table (new, small)

**🟢 MVP-CUT:** SKIP.

---

## 7. Reporting endpoints (P3, 🔵)

### 7.1 Query API

```
GET /api/reports/summary?
  workspace=1
  &dateFrom=2026-07-01&dateTo=2026-07-28
  &granularity=day|week|month|year
  &groupBy=profile|employee|offer|currency|domain|campaign
  &filter.profiles=1,5,7
  &filter.currencies=USD,VND
  &filter.employees=3,4
```

Response: paginated aggregate rows (default page size 100).

### 7.2 Cache strategy

- Redis key: `report:hash(query)`
- TTL: 5 min for real-time, 1h for historical (last month closed)
- Invalidate on new sync + on commission import

### 7.3 Query execution plan

Hit order:
1. `DailyRollup` / `DailyRollupByOffer` cho aggregate mặc định (95% queries) — <100ms
2. Fallback `CampaignDailyMetric` khi drill-down (5%) — <500ms nhờ partition + index

---

## 8. Dashboard UI (P4, 🔵)

### 8.1 Layout mới `/dashboard`

```
┌─ Filter bar ─────────────────────────────────┐
│ [Profile ▼] [Employee ▼] [Currency ▼]        │
│ [Date range] [Preset: 7d/30d/MTD/YTD]       │
└──────────────────────────────────────────────┘

┌─ Row 1: 4 KPI Tiles (existing StatCard) ────┐
│ [💰 Cost + Balance] [📊 Clicks + CPC]        │
│ [🎯 ROI blended] [🚨 Open alerts]            │
└──────────────────────────────────────────────┘

┌─ Row 2: 2 charts (existing TrendChart) ──────┐
│ [Cost trend 14d]  [ROI trend 14d]           │
└──────────────────────────────────────────────┘

┌─ Row 3: AI Analysis Panel (NEW) ─────────────┐
│ Provider: [Claude ▼]  Model: [Opus 4.7 ▼]   │
│ Focus: [Financial|Ads|ROI|Free-form]         │
│ ┌───────────────────────────────────────────┐│
│ │ Textarea question (optional)              ││
│ └───────────────────────────────────────────┘│
│ [🔍 Analyze] → streaming markdown card       │
└──────────────────────────────────────────────┘

┌─ Row 4: Alert stream ────────────────────────┐
│ (existing Alert model, top 5 urgent)         │
└──────────────────────────────────────────────┘
```

**Component reuse (existing → dùng lại, KHÔNG rebuild):**
- `StatCard.tsx` cho KPI tiles
- `TrendChart.tsx` cho charts
- `InsightBadge.tsx` cho status pill
- `Widget.tsx` framework cho grid
- `NotificationBell.tsx` cho alert count

**Palette:** strict white/gray/black + green/red (theo feedback_lucky_player_palette).

### 8.2 Component NEW

- `AiAnalysisPanel.tsx` — provider/model dropdown + focus preset + streaming
- `ProfileReviewList.tsx` — confirmation UI cho low-confidence CID
- `CommissionImportWizard.tsx` — XLSX upload + preview + confirm

---

## 9. AI integration (P4, 🔵)

### 9.1 Provider adapter

```ts
// lib/ai/providers.ts (NEW)
export type AiProvider = 'claude' | 'gemini' | 'openai';
export interface AiAdapter {
  name: AiProvider;
  listModels(): string[];
  analyzeStream(prompt: string, model: string): AsyncIterable<string>;
}

// lib/ai/claude.ts   (extend existing)
// lib/ai/gemini.ts   (extend existing)
// lib/ai/openai.ts   (NEW — install `openai` pkg)
```

### 9.2 Model list (as of 2026-07)

```
Claude:  claude-opus-4-8, claude-sonnet-5, claude-haiku-4-5, claude-opus-4-7
Gemini:  gemini-3, gemini-2.5-pro, gemini-2.5-flash, gemini-2.5-flash-lite
OpenAI:  gpt-5, gpt-4o, gpt-4o-mini
```

**No default** — dropdown state = "chưa chọn" prompt user pick.

### 9.3 Prompt shape (canonical, DRY)

```ts
type AnalysisContext = {
  workspace: string;
  userRole: string;
  dateRange: { from: string; to: string };
  currencyDisplay: string;
  focus: 'financial' | 'ads' | 'roi' | 'freeform';
  kpis: Record<string, number>;
  topN: {
    accountsBySpend: Array<{ cid, name, cost, roi? }>;
    offersBySpend: Array<{ name, cost, commission?, roi? }>;
    anomalies: Array<{ cid, metric, zScore, severity }>;
    activeAlerts: Array<{ type, cid, message }>;
  };
  userQuestion?: string;
};
```

### 9.4 Prompt templates (extend `lib/ai/prompts.ts`)

```
financialAdvisorPrompt(ctx)   → cash flow, payment risk, currency exposure
adsPerfPrompt(ctx)            → CPC anomaly, wasted spend, campaign to pause
blendedRoiPrompt(ctx)         → offer-level ROI, hit rate, top winners/losers
freeformAskPrompt(ctx, q)     → Q&A với full context
```

Vietnamese-first output (user prefers VN comments/output).

### 9.5 Cache

- Key: `ai:hash(provider+model+promptHash)` → 30-min TTL
- Save mỗi call vào `AiInsight` table (đã có model)
- User có thể view history + re-run

---

## 10. RBAC — 5-tier + Mastermind (P2, 🟢+🔵)

### 10.1 Role tier

```
MASTERMIND    → bypass workspace filter, see ALL workspaces + audit log toàn hệ thống
OWNER         → full quyền 1 workspace
MANAGER       → department-scoped, see employees thuộc dept + accounts của họ
MEDIA_BUYER   → only assigned accounts (assignedEmployeeId = self)
VIEWER        → read-only theo assignment
STAFF         → alias MEDIA_BUYER (backward compat)
```

### 10.2 Enforcement pattern

```ts
// lib/access.ts (extend existing)
export function getScopedWhere(user: SessionUser): Prisma.GoogleAdsAccountWhereInput {
  if (user.role === 'MASTERMIND') return {}; // no filter, audit log
  if (user.role === 'OWNER')      return { workspaceId: user.workspaceId };
  if (user.role === 'MANAGER')    return {
    workspaceId: user.workspaceId,
    assignedEmployee: { departmentId: user.departmentId }
  };
  if (['MEDIA_BUYER','STAFF'].includes(user.role))
    return { workspaceId: user.workspaceId, assignedEmployeeId: user.employeeId };
  return { id: -1 }; // deny
}

// Every list/query endpoint:
const accounts = await prisma.googleAdsAccount.findMany({
  where: { ...getScopedWhere(user), ...userFilter }
});
```

### 10.3 Mastermind safeguards

- `role='MASTERMIND'` KHÔNG được set qua UI. Chỉ seed script hoặc DB direct.
- Session require TOTP 2FA (existing `totpEnabled` + `totpSecret`)
- Every read of scoped data → auto-insert `AuditLog { action: 'MASTERMIND.READ', target, targetId, meta }`
- Có endpoint `/api/audit/mastermind` để review chính anh xem gì (self-audit).

---

## 11. Deployment runbook (P5, 🟢+🔵)

### 11.1 DO Droplet spec

**Create Droplet:**
- Region: **Singapore SGP1**
- Image: **Ubuntu 24.04 (LTS) x64**
- Size: **Basic Premium AMD, 4 GB RAM / 2 vCPU / 80 GB NVMe** ($28/mo)
- Backups: **enable** (+$5.6/mo — highly recommend)
- Add SSH key (tạo mới nếu chưa có)
- Hostname: `luckycrm-prod-sgp1`

**Add-ons:**
- DO Spaces (SGP1): `luckycrm-backups` ($5/mo, 250 GB + 1 TB transfer)

**Tổng dự trù MVP:** $28 (droplet) + $5.6 (backup) + $5 (Spaces) = **~$39/mo**.

### 11.2 Cloudflare DNS setup

```
DNS zone luckycrm.net:
  A       aff        → <droplet_ip>         Proxied ☁
  CNAME   www        → luckycrm.net         Proxied ☁
  A       @          → 192.0.2.1 (dummy)    Proxied ☁  (Pages sẽ override)

SSL/TLS: Full (strict)
Always Use HTTPS: ON
Auto Minify: JS/CSS/HTML
Brotli: ON
```

Cloudflare Pages (free) cho landing `luckycrm.net` — deploy sau, không blocker.

### 11.3 Server setup script (idempotent)

File `scripts/provision-droplet.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail

# 1. Basic hardening
apt update && apt upgrade -y
apt install -y ufw fail2ban unattended-upgrades curl gnupg ca-certificates
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable
dpkg-reconfigure -plow unattended-upgrades

# 2. Docker + Compose
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
  https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo $VERSION_CODENAME) stable" \
  > /etc/apt/sources.list.d/docker.list
apt update
apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

# 3. App user
useradd -m -s /bin/bash lucky
usermod -aG docker lucky
mkdir -p /opt/luckycrm /opt/luckycrm/pgdata /opt/luckycrm/redis-data
chown -R lucky:lucky /opt/luckycrm

# 4. Fail2ban jail cho SSH
cat >/etc/fail2ban/jail.d/sshd.local <<'EOF'
[sshd]
enabled = true
maxretry = 3
findtime = 10m
bantime = 1h
EOF
systemctl restart fail2ban

# 5. Backup cron placeholder (spec §11.6)
mkdir -p /opt/luckycrm/scripts
```

### 11.4 Docker Compose

File `/opt/luckycrm/docker-compose.yml`:

```yaml
version: "3.9"
services:
  postgres:
    image: postgres:16-alpine
    restart: unless-stopped
    environment:
      POSTGRES_USER: luckycrm
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: luckycrm
    volumes:
      - ./pgdata:/var/lib/postgresql/data
    ports:
      - "127.0.0.1:5432:5432"

  pgbouncer:
    image: edoburu/pgbouncer:1.22.1
    restart: unless-stopped
    environment:
      DATABASE_URL: postgres://luckycrm:${POSTGRES_PASSWORD}@postgres:5432/luckycrm
      POOL_MODE: transaction
      MAX_CLIENT_CONN: 200
      DEFAULT_POOL_SIZE: 25
    depends_on: [postgres]
    ports:
      - "127.0.0.1:6432:6432"

  redis:
    image: redis:7-alpine
    restart: unless-stopped
    command: ["redis-server", "--appendonly", "yes"]
    volumes:
      - ./redis-data:/data
    ports:
      - "127.0.0.1:6379:6379"

  web:
    image: ghcr.io/${GITHUB_USER}/luckycrm-web:latest  # từ CI/CD
    restart: unless-stopped
    env_file: .env.production
    depends_on: [pgbouncer, redis]
    ports:
      - "127.0.0.1:3000:3000"
    environment:
      DATABASE_URL: postgres://luckycrm:${POSTGRES_PASSWORD}@pgbouncer:6432/luckycrm
      REDIS_URL: redis://redis:6379
```

### 11.5 Caddyfile (production, dùng `Caddyfile.production` có sẵn làm base)

```caddyfile
aff.luckycrm.net {
  reverse_proxy 127.0.0.1:3000
  encode gzip zstd
  header {
    Strict-Transport-Security "max-age=31536000; includeSubDomains; preload"
    X-Content-Type-Options nosniff
    Referrer-Policy strict-origin-when-cross-origin
    X-Frame-Options DENY
  }
  log {
    output file /var/log/caddy/aff-access.log
  }
}
```

Caddy tự Let's Encrypt HTTPS certs.

### 11.6 Backup script

Cron `0 3 * * *`:
```bash
#!/usr/bin/env bash
set -euo pipefail
DATE=$(date +%Y%m%d-%H%M)
docker exec luckycrm_postgres_1 pg_dump -U luckycrm luckycrm | \
  gzip > /tmp/luckycrm-$DATE.sql.gz
s3cmd put /tmp/luckycrm-$DATE.sql.gz s3://luckycrm-backups/postgres/
rm /tmp/luckycrm-$DATE.sql.gz
# Retention: 30 days
s3cmd ls s3://luckycrm-backups/postgres/ | \
  awk '$1 < "'"$(date -d '30 days ago' +%Y-%m-%d)"'"' | \
  xargs -r -n1 s3cmd del
```

### 11.7 CI/CD — GitHub Actions

File `.github/workflows/deploy-web.yml`:
```yaml
name: Deploy LuckyCRM Web
on:
  push:
    branches: [main]
    paths: ['lucky-crm/**']
jobs:
  build-push:
    runs-on: ubuntu-latest
    permissions: { contents: read, packages: write }
    steps:
      - uses: actions/checkout@v4
      - uses: docker/setup-buildx-action@v3
      - uses: docker/login-action@v3
        with: { registry: ghcr.io, username: ${{ github.actor }}, password: ${{ secrets.GITHUB_TOKEN }} }
      - uses: docker/build-push-action@v5
        with:
          context: ./lucky-crm
          push: true
          tags: ghcr.io/${{ github.repository_owner }}/luckycrm-web:latest
  deploy:
    needs: build-push
    runs-on: ubuntu-latest
    steps:
      - uses: appleboy/ssh-action@v1
        with:
          host: ${{ secrets.DROPLET_HOST }}
          username: lucky
          key: ${{ secrets.DROPLET_SSH_KEY }}
          script: |
            cd /opt/luckycrm
            docker compose pull web
            docker compose up -d web
            docker image prune -af
```

### 11.8 Environment `.env.production`

Trên droplet `/opt/luckycrm/.env.production`:
```
DATABASE_URL=postgres://luckycrm:XXXX@pgbouncer:6432/luckycrm
REDIS_URL=redis://redis:6379
NEXTAUTH_SECRET=<random 32 bytes>
NEXTAUTH_URL=https://aff.luckycrm.net
CLAUDE_API_KEY=<user>
GEMINI_API_KEY=<user>
OPENAI_API_KEY=<user>
EXTENSION_SHARED_SECRET=<random 32 bytes>
POSTGRES_PASSWORD=<random 32 bytes>
```

---

## 12. Git workflow + GitHub setup (P0, làm ngay khi user approve)

### 12.1 Repository structure

Đề xuất **2 repository riêng biệt trên GitHub (private)**:

| Repo | Path local | Content |
|---|---|---|
| `luckycrm-web` | `lucky-crm/` | Next.js app + Prisma schema + Caddyfile + Docker |
| `luckyplayer-ext` | `lucky-player-ext/` | Chrome extension MV3 |

Root workspace directory `k:\CBC\CODE\LuckyCRM and LuckyPlayer\` **KHÔNG phải git repo** — chỉ là workspace holder. Files như `PROJECT_HANDOFF.md`, `MASTER_SPEC_LKCRM_v1.md`, `Caddyfile.production` sẽ chuyển vào `luckycrm-web/` để version cùng.

### 12.2 .gitignore chuẩn

**`lucky-crm/.gitignore`:**
```
node_modules
.next
out
build
dist
*.log
.env
.env.local
.env.*.local
prisma/dev.db
prisma/dev.db-journal
.DS_Store
playwright-report
test-results
```

**`lucky-player-ext/.gitignore`:**
```
node_modules
dist
*.crx
*.zip
.DS_Store
```

**Root workspace `.gitignore` (nếu init):**
```
resource/         # KHÔNG push resource folder — user chốt
lucky-crm/.next
lucky-crm/node_modules
lucky-player-ext/node_modules
*.log
.DS_Store
```

### 12.3 Bước setup GitHub (anh làm — tôi guide)

**Bước 1: Tạo Personal Access Token (nếu chưa có)**
- Vào https://github.com/settings/tokens?type=beta
- "Generate new token (fine-grained)"
- Name: `LuckyCRM Push Access`
- Expiration: 90 days
- Repository access: "All repositories" hoặc chọn 2 repo sau khi tạo
- Permissions: `Contents: Read/Write`, `Metadata: Read`, `Packages: Write` (cho ghcr.io)
- Copy token — dán vào bước 3.

**Bước 2: Tạo 2 repo trên GitHub**
- https://github.com/new
- Repo 1: `luckycrm-web` · **Private** · KHÔNG init README/gitignore/license (mình push nội dung có sẵn)
- Repo 2: `luckyplayer-ext` · **Private** · KHÔNG init gì cả

**Bước 3: Copy 2 URL SSH của repo:**
```
git@github.com:<your-username>/luckycrm-web.git
git@github.com:<your-username>/luckyplayer-ext.git
```

**Bước 4: Setup SSH key (nếu chưa có):**
```powershell
# PowerShell
ssh-keygen -t ed25519 -C "duykhoakimnga@gmail.com" -f $HOME\.ssh\id_ed25519_luckycrm
# Enter (không passphrase cho automation) hoặc set passphrase
Get-Content $HOME\.ssh\id_ed25519_luckycrm.pub | Set-Clipboard
```
Dán key vào https://github.com/settings/keys → New SSH key → Title `LuckyCRM dev machine`

**Bước 5: Cấu hình SSH config**
File `$HOME\.ssh\config`:
```
Host github-luckycrm
  HostName github.com
  User git
  IdentityFile ~/.ssh/id_ed25519_luckycrm
```

**Bước 6: Báo tôi khi anh xong bước 2 + username GitHub.** Tôi sẽ chạy các lệnh init + push.

### 12.4 Push sequence (tôi sẽ chạy khi anh xong bước 6)

**Repo `luckyplayer-ext` (đã có git local, chỉ add remote + push):**
```bash
cd "k:/CBC/CODE/LuckyCRM and LuckyPlayer/lucky-player-ext"
git remote add origin git@github-luckycrm:<username>/luckyplayer-ext.git
git branch -M main
# Kiểm tra .gitignore hiện có — nếu thiếu file trên list § 12.2 → add
git status  # verify không kèm secret
git push -u origin main
```

**Repo `luckycrm-web` (chưa init):**
```bash
cd "k:/CBC/CODE/LuckyCRM and LuckyPlayer/lucky-crm"
git init
git branch -M main
# Tạo .gitignore theo § 12.2
git add .gitignore
git add .
# KIỂM TRA git status — chắc chắn KHÔNG có .env, dev.db, node_modules
git status
git commit -m "chore: initial commit — LuckyCRM MVP baseline"
git remote add origin git@github-luckycrm:<username>/luckycrm-web.git
git push -u origin main
```

**Branch strategy:**
- `main` — production ready, auto-deploy qua CI/CD
- `feature/<phase>-<summary>` — mỗi phase 1 branch, PR merge vào main
- Ví dụ: `feature/p1-money-decimal`, `feature/p2-gpm-attribution`

---

## 13. Auto-loop Test-Fix-Build strategy

### 13.1 Per-phase auto-loop matrix

| Phase | Auto-loop? | Reason |
|---|---|---|
| P1 (schema/migrate) | ⚠️ Semi | Migration bằng script, verify bằng Prisma studio + smoke test |
| P2 (sync API) | ✅ Auto | Playwright + Prisma test + k6 load test |
| P3 (KPI engine) | ✅ Auto | Vitest unit test cho formulas + rollup idempotency test |
| P4 (dashboard + AI) | ⚠️ Semi | Playwright visual test — AI output cần human sample |
| P5 (deploy) | ✅ Auto | Health check curl + smoke test suite |

### 13.2 Test toolchain

- **Vitest** cho unit test (KPI formulas, sync-upsert, RBAC scope)
- **Playwright** cho e2e (auth, sync flow, dashboard filter, AI panel — hiện đã có `playwright.config.ts`)
- **k6** cho load test sync endpoint (100 concurrent push, 1 min sustained)
- **chrome-devtools skill** cho visual regression dashboard screenshots

### 13.3 Loop trigger

- Sau mỗi phase commit: CI chạy toàn bộ test suite trên GitHub Actions
- Fail → tạo `.claude/failures.md` với summary
- Auto-loop skill re-invoke với fix prompt cho tới khi green
- Cap 3 iterations per phase — quá thì escalate cho anh review manual

---

## 14. Risk register + mitigation

| # | Risk | Impact | Mitigation |
|---|---|---|---|
| R1 | GPM API không có endpoint identify current profile | High — profile attribution fail | Fallback dropdown prompt 1 lần / profile. Ship khi recon Phase 2.1 xong. |
| R2 | Postgres partition migration lỗi trên data hiện có | Medium — mất data dev | 🟢 skip partition, 🔵 backup trước migrate + test trên staging |
| R3 | Float→Decimal migration khớp sai với UI format | Low | E2E test dashboard render trước+sau migration |
| R4 | Extension push burst 100+ profile concurrent | Medium — API overload | BullMQ queue + rate limit stub. 🟢 handle inline test qua k6. |
| R5 | AI API cost blow up khi user free-form nhiều | Low — user chốt build sau | Rate-limit stub only, log cost per call |
| R6 | Cloudflare Pages xung đột DNS root domain | Low | Setup DNS Cloudflare trước, verify apex A record dummy |
| R7 | GitHub token secret leak vào commit | High — repo private nhưng vẫn nguy hiểm | `.env` trong .gitignore, git-secrets scan pre-commit hook |
| R8 | Timeline 4 ngày không đủ full MVP | High — chất lượng compromise | Đề xuất 2 track: 🟢 MVP-CUT ship 31/07, 🔵 FULL ship 08/08 |

---

## 15. Success criteria

### 🟢 MVP-CUT (31/07)
- [ ] `aff.luckycrm.net` HTTPS live với dashboard cơ bản
- [ ] LPP v1.0.91+ push data về, thấy CID trong list account
- [ ] GPM profile hiển thị bên cạnh mỗi CID (dù chỉ HIGH conf)
- [ ] Filter theo profile/employee/date range work
- [ ] Postgres running production với backup daily
- [ ] Money field Decimal migration verified

### 🔵 FULL-MVP (08/08)
Tất cả trên PLUS:
- [ ] Confirmation UI cho LOW confidence profile-CID mapping
- [ ] AI 3 provider selectable + streaming markdown output
- [ ] Affiliate KPI engine với Blended ROI + Hit Rate
- [ ] XLSX + Google Sheets commission import
- [ ] Rollup jobs nightly + on-demand
- [ ] MASTERMIND role + audit log
- [ ] CI/CD auto-deploy on push main
- [ ] Load test 100 concurrent sync <2s p95

---

## 16. Open questions (anh chốt để tôi bắt tay)

1. **Timeline:** 🟢 MVP-CUT (31/07) hay 🔵 FULL (08/08)? — **Deal-breaker**.
2. **GitHub username** để tôi build URL push (§12.3 bước 6).
3. **DO account** đã có chưa? Cần tôi hướng dẫn signup step-by-step không?
4. **Existing dev.db** trong `lucky-crm/prisma/` — có data quan trọng không? (Nếu có, tôi backup trước migrate.)
5. **AI provider keys**: anh đã có Claude/Gemini/OpenAI API key chưa? Chưa có thì list các provider nào cần đăng ký trước ngày deploy.

---

## 17. Appendix — file cần đọc kèm

- `PROJECT_HANDOFF.md` — bối cảnh + kiến trúc extraction 4-tier
- `lucky-player-ext/AUDIT_EXTRACTION.md` — ethics + roadmap extraction
- `lucky-player-ext/FORMULA_EXTRACTION.md` — 4-tier stability pyramid
- `DEPLOY_LUCKYCRM.md` — runbook cũ (sẽ update trong P5)
- `Caddyfile.production` — Caddy base (update §11.5)
- Memory files trong `C:\Users\TGC\.claude\projects\...\memory\` — feedback + project state

---

**End of MASTER_SPEC_LKCRM_v1.md** — chờ user ký duyệt trước khi bắt tay code.

# Prisma Migration P1 — LKCRM v1 (draft, NOT APPLIED)

> Draft 2026-07-28 · **KHÔNG apply cho đến khi user duyệt file này**
> User đã chốt: wipe dev.db + seed lại từ `seed.mjs` khi migrate Postgres → migration đơn giản, không cần export/import data.

---

## 1. Datasource change

```diff
 datasource db {
-  provider = "sqlite"
+  provider = "postgresql"
   url      = env("DATABASE_URL")
 }
```

Local dev `DATABASE_URL`: `postgresql://luckycrm:luckycrm@localhost:5432/luckycrm_dev`
Production `DATABASE_URL`: injected via `.env.production`.

---

## 2. Money field: Float → Decimal(18, 6)

**Field cần convert** (tổng 22 field, 4 model):

**GoogleAdsAccount:**
- `hiddenLimitAmount`, `currentThresholdAmount`, `balanceAmount`, `totalSpendAmount`
- `paymentThresholdAmount`, `lastPaymentAmount`, `currentMonthNetCost`, `overdueBalanceAmount`
- `campaignsCtr` (float 0-100), `campaignsAvgCpc`, `campaignsCost`

**Campaign:**
- `budgetAmount`, `ctr`, `avgCpc`, `cost`, `actualCost`

**CampaignDailyMetric:**
- `ctr`, `avgCpc`, `cost`, `actualCost`, `budgetAmount`

**BillingSnapshot:**
- `balanceAmount`, `currentThresholdAmount`, `hiddenLimitAmount`, `totalSpendAmount`

**Payroll:**
- `baseSalary`, `workedHours`, `expectedHours`, `hourlyRate`, `bonus`, `deduction`, `totalPay`

**Goal:** `targetValue`

**AnomalyBaseline:** `mean`, `stddev`, `minValue`, `maxValue`

**AnomalyDetection:** `observedValue`, `baselineMean`, `baselineStddev`, `zScore`

**Decimal precision chọn:**
- `Decimal(18, 6)` — 12 digit integer + 6 decimal, dư sức cho VND/KRW (không có decimal) và USD/EUR (2 decimal).
- Ratio/pct field như `campaignsCtr`, `zScore`, `hourlyRate` cũng dùng cùng precision cho nhất quán.

**Prisma runtime lưu ý:**
- `Decimal` map sang `Prisma.Decimal` (import từ `@prisma/client/runtime/library`).
- Serialize JSON: cần `.toNumber()` hoặc `.toString()` — bug trap.
- Recommend helper `lib/format.ts` đã có → thêm `decimalToNumber()` centralize.

---

## 3. Model MỚI (7 model)

Đầy đủ trong `MASTER_SPEC_LKCRM_v1.md` §3.2. Tóm tắt:

1. `GpmProfile` — canonical profile registry
2. `GpmProfileAccountLink` — many-to-many CID ↔ Profile với confidence gate
3. `AffiliateOffer` — offer/program metadata (used P3+)
4. `CommissionEntry` — commission thực tế (used P3+)
5. `CampaignOfferMap` — auto/manual match campaign ↔ offer (used P3+)
6. `DailyRollup` — pre-aggregate report cache (used P3+)
7. `DailyRollupByOffer` — offer-level rollup (used P3+)

**Ship P1 tất cả 7 model** (empty tables) — P3+ chỉ populate, không migrate schema lại. Tránh refactor sau này.

---

## 4. Extend model hiện tại (backward compat)

Tất cả field nullable → không phá code cũ.

**User:**
```diff
+ Role thêm giá trị 'MASTERMIND'  (comment only, String field không cần migrate)
```

**GoogleAdsAccount thêm 15 field:**
```
primaryGpmProfileId Int?    (@relation to GpmProfile)
businessName        String?
addressLines        String? (JSON)
transactions        String? (JSON, cap 100 latest)
topAds              String? (JSON)
uniqueDomains       String? (JSON)
finalUrls           String? (JSON)
startingBalance     Decimal? @db.Decimal(18,6)
spendTotal          Decimal? @db.Decimal(18,6)
adjustmentTotal     Decimal? @db.Decimal(18,6)
feesTotal           Decimal? @db.Decimal(18,6)
paymentsTotal       Decimal? @db.Decimal(18,6)
periodYear          Int?
periodMonth         Int?
convRateUsd         Decimal? @db.Decimal(12,6)
minSpendBudget      Decimal? @db.Decimal(18,6)
accountAnchorDate   String?
primaryAccountType  Int?
createdMs           BigInt?
platform            String  @default("google")
```

**Campaign thêm 7 field:**
```
finalUrls           String?  (JSON)
primaryDomain       String?  (indexed)
budgetAmountMicros  BigInt?
biddingStrategyType String?
channelType         String?
startDate           String?
endDate             String?
platform            String  @default("google")
```

**Alert thêm 2 field:**
```
ctaLabel  String?
ctaUrl    String?
```

**GpmProfile relation trên Employee** (thêm 1 field @relation ngược):
```
Employee.gpmProfilesOwned  GpmProfile[]  @relation
```

---

## 5. Index new (performance critical)

```prisma
model GoogleAdsAccount {
  ...
  @@index([workspaceId, primaryGpmProfileId])
  @@index([workspaceId, assignedEmployeeId])
  @@index([platform])
}

model Campaign {
  ...
  @@index([primaryDomain])
  @@index([accountId, status])
}

model CampaignDailyMetric {
  ...
  @@index([campaignId, date])  // đã có unique, index thêm cho range query
}
```

---

## 6. Postgres partition (defer to P1.2 optional)

MVP-CUT: **SKIP partition**. Chỉ apply nếu data volume >5M row (không xảy ra trong 31/07-08/08 test env).

FULL-MVP (post-08/08): apply theo §3.4 spec.

---

## 7. Execution steps (P1 sẽ chạy — 29/07)

```
Prerequisite:
  - Postgres 16 running local (Docker: docker run -d --name pg16 -p 5432:5432 \
      -e POSTGRES_USER=luckycrm -e POSTGRES_PASSWORD=luckycrm \
      -e POSTGRES_DB=luckycrm_dev postgres:16-alpine)

Step 1: Backup current state
  - dev.db backup ĐÃ CÓ trong scratchpad (2026-07-28)
  - Copy schema.prisma → schema.prisma.pre-p1.bak

Step 2: Edit schema.prisma
  - Change provider sqlite → postgresql
  - Convert all 22 Float money → Decimal @db.Decimal(18,6)
  - Add 7 new models
  - Extend 4 existing models
  - Add indexes new

Step 3: Verify schema syntax
  npx prisma format
  npx prisma validate

Step 4: Reset + create fresh migration
  # KHÔNG cần export data (user chốt wipe)
  rm -rf prisma/migrations
  npx prisma migrate dev --name p1_lkcrm_v1_baseline

Step 5: Seed
  npm run seed

Step 6: Verify
  npx prisma studio  # inspect tables
  # Test API existing endpoint /api/extension/sync/google-ads với sample envelope v1
  # Confirm sync-upsert.ts vẫn work (chưa update sync-upsert cho v2 field mới — sẽ làm P2)

Step 7: Commit
  git add prisma/schema.prisma prisma/migrations/
  git commit -m "P1: Postgres migrate + Decimal money + 7 new models + schema extensions"
```

---

## 8. Rollback plan

Nếu P1 fail:
```
# Local dev
docker stop pg16 && docker rm pg16
rm -rf prisma/migrations
cp prisma/schema.prisma.pre-p1.bak prisma/schema.prisma
cp <scratchpad>/backups/dev.db.pre-p1.*.bak prisma/dev.db
git checkout prisma/
npm install  # regenerate Prisma client from old schema
```

---

## 9. Impact on existing code (non-breaking)

**File cần update tối thiểu để Postgres compat:**
- `lib/db.ts` — Prisma client init (không đổi API surface)
- `.env` — `DATABASE_URL` (dev) đổi format
- `next.config.mjs` — không đổi
- `sync-upsert.ts` — hàm `num()` cần return `Decimal` hoặc leave to Prisma auto-cast (Prisma nhận Number → tự convert Decimal)

**File KHÔNG được đụng trong P1** (respect [[feedback_lkcrm_no_touch_modules]]):
- Lucky Player extension: **KHÔNG** đụng.
- API endpoints existing: KHÔNG rename, KHÔNG break contract.

---

## 10. Verification checklist trước khi mark P1 done

- [ ] `npx prisma migrate dev` chạy clean, không error
- [ ] `npx prisma studio` mở được, thấy 7 model mới + field extend
- [ ] `npm run seed` chạy clean
- [ ] Endpoint `/api/extension/sync/google-ads` accept envelope v1 mẫu (curl test) trả 200 OK
- [ ] Endpoint `/api/dashboard/*` render không lỗi (existing dashboard vẫn work)
- [ ] Playwright existing suite pass
- [ ] Prisma client generated với Decimal type — không có TypeScript error

---

**End of PRISMA_MIGRATION_P1.md** — chờ user duyệt để apply thực tế trong P1.

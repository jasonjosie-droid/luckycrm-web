---
id: mask-foundation
title: Mask foundation — `maskFields` 1 nguồn thuần
layer: [lib]
mechanism: pure
owns_files:
  - lucky-crm/src/lib/permissions/mask.ts
  - lucky-crm/src/lib/offers/mask.ts
  - lucky-crm/src/lib/cockpit/mask.ts
invariants:
  - "VẾ 1 · helper `maskFields` tại `src/lib/permissions/mask.ts` — pure fn, immutable, type-safe generic (D170 · D175)"
  - "VẾ 2 · mọi `src/lib/**/mask.ts` là thin wrapper — CẤM chép loop `for (const k of KEYS/FIELDS) ... = null` (D202 · D203)"
  - "Field list thuộc miền — `STAFF_MASKED_OFFER_FIELDS` ở `offers/constants.ts`, `STAFF_MASKED_KEYS` ở `cockpit/mask.ts` (§5 NHÀ CHUNG)"
  - "Helper KHÔNG đọc `hasPermission` — caller quyết `visible` (D170 · β3-b đã nối)"
  - "β3-b · 3 caller (offers/list.ts · dashboard/fetch-data.ts · cockpit/fetch-data.ts) tính `showMoney`/`moneyVisible` = `await hasPermission(session, 'commission')` CỬA 1 (D171 · wsId TỪ PHIÊN · CẤM hard-code role check cho biến money)"
sealed: false
related: [permission-console]
---

# Mask foundation — `maskFields`

Foundation cho `§K6-β3` (gom mask + migrate ledger + che số server). Đóng nợ **2 nguồn sự thật** phát hiện tại `23a3027` (SAMPLE-first D167 · MASTER đo K6-β2b-CUT):

- `src/lib/offers/mask.ts` (27 dòng) — `maskOfferForMember(row, showMoney)` · loop 4 field
- `src/lib/cockpit/mask.ts` (113 dòng) — `maskMoneyRow(row, moneyVisible)` + 4 wrapper · loop 10 field

Logic hai bên IDENTIC: `if (visible) return row; const out = { ...row }; for (const k of KEYS) if (k in out) out[k] = null; return out;` ⇒ Vi phạm D175 (hai nguồn sự thật).

## Hình học

```
src/lib/permissions/mask.ts    ← FOUNDATION — maskFields<T>(row, fields, visible)
  └─ pure fn · immutable (spread) · 0 import
  └─ 21 dòng

src/lib/offers/mask.ts         ← WRAPPER THIN
  └─ import { maskFields } from '@/lib/permissions/mask'
  └─ import { STAFF_MASKED_OFFER_FIELDS } from './constants'
  └─ maskOfferForMember(row, showMoney) → return maskFields(row, STAFF_MASKED_OFFER_FIELDS, showMoney)

src/lib/cockpit/mask.ts        ← WRAPPER THIN cho maskMoneyRow
  └─ import { maskFields } from '@/lib/permissions/mask'
  └─ STAFF_MASKED_KEYS + MemberMaskedKey type GIỮ NGUYÊN vị trí (miền cockpit)
  └─ maskMoneyRow(row, moneyVisible) → return maskFields(row, STAFF_MASKED_KEYS, moneyVisible)
  └─ maskProjectHeader / maskRefRow / maskCidRow · GIỮ (wrapper cho maskMoneyRow)
  └─ maskLoginEmail · GIỮ (email pattern khác money pattern)
  └─ maskPayload · GIỮ (gom-tại-1-chỗ · bên trong chảy qua maskMoneyRow mới)
```

## Ranh giới (CẤM hai nguồn sự thật · D175 · D202 · D203)

**VẾ 1 · HELPER** — `maskFields` là hàm thuần I/O-free, immutable-by-spread, không đọc `hasPermission` (caller quyết `visible`).

**VẾ 2 · CONSUMER** — mọi `src/lib/**/mask.ts` PHẢI import `maskFields`, KHÔNG chép loop `for (const k of KEYS/FIELDS) ... = null`. Guard test U-8 file-wide scan.

**CẤM đọc `hasPermission`** trong khối này — β3-a chỉ refactor logic; nối `hasPermission` là §K6-β3-b.

## Thừa kế (D148 vế 2 · §7 câu nghiệm thu)

Route/hàm khác cần mask theo danh sách field mới:

```ts
import { maskFields } from '@/lib/permissions/mask';
const masked = maskFields(row, MY_FIELDS, visible);
```

- **IMPORT gì:** `maskFields` từ `@/lib/permissions/mask`
- **TỪ ĐÂU:** `src/lib/permissions/mask.ts` — public entry, single source of truth
- **KHAI DANH TÍNH gì:** không có — hàm thuần, caller quyết `visible` từ resolver phía server (β3-b nối `hasPermission`)
- **BỊ TỪ CHỐI KHI NÀO:** không (hàm thuần); `visible=true` trả input nguyên (identity `===`); `fields` rỗng trả `{ ...row }` (shallow-copy giữ immutable contract); field không tồn tại trong `row` KHÔNG được thêm vào out (`if (k in out)`)

## Khối kế thừa hạ nguồn

- **§K6-β3-b · ĐÃ SHIP (23/08)** — 3 caller đọc `await hasPermission(session, 'commission')` CỬA 1 · D171 · wsId TỪ PHIÊN qua `getEffectiveRole`:
  - `src/lib/offers/list.ts:150` — `showMoney` (thay `hasWsRole('LEADER')`)
  - `src/lib/dashboard/fetch-data.ts:160` — `moneyVisible` (thay `role !== 'STAFF'`)
  - `src/lib/cockpit/fetch-data.ts:131 · :683` — `moneyVisible` × 2 (buildContext + workspace summary path)
  - Signature `maskFields`/`maskOfferForMember`/`maskMoneyRow` β3-a **GIỮ NGUYÊN 0 delta**.
  - Wire cover cluster field mask HIỆN TẠI (14 field · commission-direct + commission-derivable · `STAFF_MASKED_OFFER_FIELDS` 4 + `STAFF_MASKED_KEYS` 10).
- **§K6-β3-b-2 · CHỜ Jason chốt design** — 7 permKey Metrics còn lại (`totalPay·totalAds·totalBonus·expense·fund·payroll·perCid`) HIỆN chưa có field mask tương ứng. HF-1 (23/08 · D207 vế ②) đã chốt cho `totalAds`: gate γ TopProjects (`adsSpendAccrualUsd`) — user không có tick ⇒ figure null. 6 permKey còn lại vẫn chờ Jason chốt (STAFF có perm sẽ thấy? hay FOUNDER-only?).
- **§K6-β3-c** — che số server-side ở các endpoint còn lại chưa gọi mask (grep audit).

## Test guard

`tests/kt-k6b3a-mask-foundation.test.mjs` (β3-a foundation) + `tests/kt-k6b3b-mask-permission-wire.test.mjs` (β3-b caller wire) — cùng bộ D203 balanced-coverage.

β3-a 10 sàn:
- U-1/U-2 · VẾ 1 DƯƠNG (file + signature)
- U-3/U-4/U-5 · VẾ 1 hành vi (mask · passthrough · immutable) qua `new Function()` runtime
- U-6/U-7 · VẾ 2 DƯƠNG (2 consumer thin wrapper)
- U-8 · VẾ 2 ÂM (file-wide scan loop mask ngoài permissions/mask.ts = 0)
- U-9 · chống XANH RỖNG (regex TỪ CHỐI đột biến ⓓ)
- U-10 · card này tồn tại + owns_files đủ 3 file

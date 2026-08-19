# K14_LAU_a — Ứng viên 🟥 LẬU rổ A (khảo sát cạnh 9 miền K14a)

**Commit khảo sát:** `18bcdaf` (K14-doors-FIX-1 · atlas ổn định)
**Worker:** K14a
**Ngày:** 2026-08-19
**Nguồn atlas:** `lucky-crm/src/lib/pandora/atlas-edges.ndjson` (1183 cạnh · tại HEAD)
**Nguồn doors:** `lucky-crm/plans/20260814-kien-toan-lkcrm/K14_DOORS_VERDICTS.ndjson` (197 cửa)
**Rổ A · 9 miền:** `page:analytics-hub` · `page:settings` · `page:affiliate-offers` · `page:treasury` · `src/lib/cockpit` · `src/lib/treasury` · `src/lib/sync-upsert.ts` · `src/lib/aos-sheet` · `src/lib/crawlers`
**Cạnh khảo sát:** 379 (255 import · 96 db · 28 http · 0 boundary · 0 event · 27 typeOnly)

---

## KẾT QUẢ: **0 LẬU** (máy-flag) · **12 ỨNG VIÊN** — toàn bộ đã có kết luận D149

Máy quét thấy **12 cạnh** có đích là `helper-under-labeled` (đúng lớp ỨNG VIÊN theo §3.2 — chỉ 12/28 cạnh `http` chạm 12 cửa khác nhau). Sau khi đối chiếu **`K14_LAU_doors.md` (K14-doors DoD)**, cả 12 cửa đích đều thuộc **76 cửa `helper-under-labeled` = nợ scanner-whitelist**, KHÔNG phải lỗ quyền:

> `K14_LAU_doors.md` §PHÂN BỐ: **`lau` = 0/197 (0.00%)**. **76 cửa `helper-under-labeled`** = *"scanner-limitation, không phải cửa hở"* — 5 helper cưỡng chế thật (`checkSystemApi` · `requireApiKey` · `checkCrawlApiRole` · `checkFeatureApi` · `checkCronToken`) chưa nằm trong whitelist §2.3 của bộ quét. Cửa vẫn gác đúng khi chạy thật.

⇒ **KHÔNG NỘP LẬU** cho MASTER triage. Tuân §3.2 câu 3: *"Đầu ra của phép trừ máy là ỨNG VIÊN LẬU, không phải LẬU. Chủ cửa mở cửa thật đọc rồi mới xác nhận."* — K14-doors đã đọc 197/197, xác nhận 0 LẬU. K14a chỉ nhắc lại kết luận cho rổ A và **KHÔNG mở kênh báo động thứ hai**.

---

## 12 ỨNG VIÊN — bảng đối chiếu

| # | Cạnh (from → to) | doors verdict | expected · current | Ghi chú |
|---|---|---|---|---|
| 1 | `/affiliate-offers/[id]` → `/api/offers/[id]` | `helper-under-labeled` | expected `[authn,role,ws]` · current `[authn,ws]` | scanner miss `role` inline (`await require*`) — nợ K14z |
| 2 | `/affiliate-offers/new` → `/api/offers` | `helper-under-labeled` | expected `[authn,role,ws]` · current `[authn,ws]` | như (1) |
| 3 | `/analytics-hub` → `/api/analytics-hub/export` | `helper-under-labeled` | expected `[authn,role,ws]` · current `[ws]` | ca NEO K14-doors DoD #3 (Fable P0 vòng 1) — thân có `getSession` + `LEADER+` inline, scanner chỉ đếm `withWorkspaceScope` |
| 4 | `/settings/catalog` → `/api/admin/currencies` | `helper-under-labeled` | expected `[authn,role]` · current `[authn]` | scanner miss `role` inline |
| 5 | `/settings/catalog` → `/api/admin/taxonomy` | `helper-under-labeled` | expected `[authn,role,ws]` · current `[authn,ws]` | như (4) |
| 6 | `/settings/feature-access` → `/api/admin/feature-grants` | `helper-under-labeled` | expected `[authn,role]` · current `[authn]` | admin gate inline |
| 7 | `/settings/founder-powers` → `/api/admin/founder-powers` | `helper-under-labeled` | expected `[authn,role]` · current `[authn]` | FOUNDER gate inline (`requireFounderPower` — nằm trong §2.3 whitelist, verdict `helper-under-labeled` do khai locks chưa đủ) |
| 8 | `/settings/pandora` → `/api/pandora/drafts` | `helper-under-labeled` | expected `[authn,role]` · current `[authn]` | như (6) |
| 9 | `/settings` → `/api/health` | `helper-under-labeled` | expected `[authn]` · current `[]` | `/api/health` là **infra ping**; đọc source (`src/app/api/health/route.ts`) → có `checkSystemApi` inline (helper ngoài §2.3 whitelist — nợ scanner) |
| 10 | `/treasury/fund` → `/api/treasury/expense` | `helper-under-labeled` | expected `[authn,role,ws]` · current `[authn,ws]` | scanner miss `role` inline |
| 11 | `/treasury/fund` → `/api/treasury/fund` | `helper-under-labeled` | expected `[authn,role,ws]` · current `[authn,ws]` | như (10) |
| 12 | `/treasury/fund` → `/api/treasury/profit-split` | `helper-under-labeled` | expected `[authn,role,ws]` · current `[authn,ws]` | như (10) |

*Đối chiếu N3 (§K14a/b/c ba neo): 70/76 `helper-under-labeled` là nợ scanner-whitelist. Cả 12 cửa đích của K14a đều thuộc nhóm 70 nợ — 0 lỗ quyền thật.*

---

## VÌ SAO KHÔNG PHẢI LẬU (đo được)

### 1. K14-doors đã đọc source 197/197 → 0 hole

`K14_LAU_doors.md` (5b39193 — K14-doors) đọc thân 197 cửa và tuyên bố:
- `helper-under-labeled: 76` → **nợ scanner-whitelist** (5 helper thật chưa nằm trong §2.3 whitelist).
- `helper-correct: 64`, `inline-actual-gated: 39`, `cron-secret-ok: 10`, `public-ok: 6`, `exempt-listed: 2` → 197/197 khớp.
- `lau: 0`, `unclassified: 0`.

Đây là **chủ cửa đọc thật đã kết luận** — phép trừ máy của K14a chỉ tạo ứng viên, không được thay chủ cửa phán.

### 2. §3.2 câu 3 — kênh 🟥 LẬU phải giữ được uy tín

> *"36/197 route không chứa tên helper gate nào ⇒ máy sẽ ghi `locks: []` cho chúng; đổ thẳng vào kênh LẬU là vài chục báo động oan ngay lần chạy đầu — kênh chết trước khi kịp sống."*

Nộp 12 báo động oan cho MASTER trong khi K14-doors đã đóng nợ = **giết kênh** cho vòng cook kế. K14a KHÔNG lặp lại phép trừ máy.

### 3. Ba lối ra ĐÓNG (§3.2 câu 2) — không có "mở khối" cho ca này

| Lối ra | Áp không? |
|---|---|
| Mở khối hotfix | ❌ 0 hole thật · không có gì để hotfix |
| Ghi vào sổ miễn trừ §2.4 / baseline §3.3 | ❌ scanner-nợ đã có cơ chế **K14z bump `HELPER_LOCKS`** (§K14z pending) |
| Hạ cấp kèm lý do viết ra | ✅ **đây là lối ra hiện tại** — hạ cấp 12 ứng viên xuống `hop-le` (verdict trong NDJSON = `hop-le`) kèm lý do: doors verdict = `helper-under-labeled` = nợ scanner, cửa gác đúng khi chạy thật |

---

## NỢ CHO K14z (đã trùng nợ K14-doors — không mở nợ mới)

K14a KHÔNG mở thêm nợ nào cho K14z. Nợ đã ghi trong `K14_LAU_doors.md §NỢ CHO K14z`:

> **Mở rộng whitelist §2.3** để scanner nhận thêm 5 helper (`checkSystemApi`, `requireApiKey`, `checkCrawlApiRole`, `checkFeatureApi`, `checkCronToken`) ⇒ 76 cửa tự nhảy sang `helper-correct` mà không sửa mã handler nào.

Khi K14z làm việc này, 12 ứng viên K14a sẽ tự khử. Nếu K14z chọn không bump (đắt hơn — rename ~50 helper), thì 12 ứng viên K14a vẫn ở `hop-le` với lý do "cửa gác đúng, nhãn scanner chưa cập nhật".

---

## KẾT LUẬN

**0 LẬU nộp cho MASTER.** 12 ứng viên máy-flag đều đã có kết luận từ K14-doors: **nợ scanner-whitelist, KHÔNG phải lỗ quyền**. Verdict NDJSON của 12 cạnh = `hop-le` với lý do trỏ tới sổ K14-doors.

Nếu sau vòng K14-audit MASTER phát hiện cửa mới thật sự hở, khai ngay vào file này (§3.2 — *"báo NGAY, không đợi cuối phiên"*).

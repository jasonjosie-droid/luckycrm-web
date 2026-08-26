# K14_LAU_b — ỨNG VIÊN LẬU rổ b · HEAD 18bcdaf

- Rổ K14b · 26 miền · 436 cạnh scan (kind ≠ boundary)
- Ứng viên LẬU máy-flag: **11** cạnh (unique target: 10)

> **Giao thức §3.2:** đầu ra của phép trừ máy là ỨNG VIÊN LẬU, KHÔNG phải LẬU. Chủ cửa mở cửa thật đọc rồi mới xác nhận. Đối chiếu memory `project_kt_k14_doors_shipped` (N3): 70/76 `helper-under-labeled` là scanner-nợ (K14z bump `HELPER_LOCKS`), 6 là lỗ THẬT. Danh sách 6 lỗ nằm ở `K14_LAU_doors.md` workspace-root (ngoài worktree cook) — MASTER triage.

## Ứng viên (nhóm theo cửa đích)

### 1. `/api/accounts/bulk`

- **Doors verdict:** `helper-under-labeled`
- **expectedLocks:** `["authn","role","ws"]`
- **currentLocks:** `["authn","ws"]`
- **Doors reason:** Scanner ghi ["authn","ws"]; thân handler còn role qua inline (await\s+require,scopeWorkspaceI).
- **Số cạnh chỉ vào cửa này (rổ K14b):** 1
- **Nguồn (mẫu):**
  - `/accounts` (page) → `/api/accounts/bulk` — src/app/(dash)/accounts/page.tsx:59

- **Hậu quả cụ thể nếu bị khai thác (§3.2):**
  - Nếu cửa `/api/accounts/bulk` là 1 trong 6 lỗ THẬT (K14-doors) mà không gác đủ ["authn","role","ws"] ⇒ caller trong rổ b (page/lib/script) có thể gọi thẳng, bỏ qua kiểm role/ws đáng lẽ. Trường hợp xấu nhất: rò rỉ dữ liệu workspace khác, hoặc leo thang từ STAFF sang FOUNDER/SYSTEM.
  - Nếu cửa là scanner-nợ (70/76) ⇒ 0 ảnh hưởng runtime; K14z bump `HELPER_LOCKS` là đủ.

- **Cần MASTER triage — ba lối ra §3.2:**
  - (a) mở hotfix K14-hf-<x>: bổ sung helper cưỡng chế cho cửa
  - (b) ghi vào sổ miễn trừ §2.4 (kèm D-number)
  - (c) hạ cấp: cập nhật `HELPER_LOCKS` scanner (K14z)

### 2. `/api/attendance`

- **Doors verdict:** `helper-under-labeled`
- **expectedLocks:** `["authn","role"]`
- **currentLocks:** `["authn"]`
- **Doors reason:** Scanner ghi ["authn"]; thân handler còn role qua inline (await\s+require).
- **Số cạnh chỉ vào cửa này (rổ K14b):** 1
- **Nguồn (mẫu):**
  - `/attendance` (page) → `/api/attendance` — src/app/(dash)/attendance/AttendanceClient.tsx:42

- **Hậu quả cụ thể nếu bị khai thác (§3.2):**
  - Nếu cửa `/api/attendance` là 1 trong 6 lỗ THẬT (K14-doors) mà không gác đủ ["authn","role"] ⇒ caller trong rổ b (page/lib/script) có thể gọi thẳng, bỏ qua kiểm role/ws đáng lẽ. Trường hợp xấu nhất: rò rỉ dữ liệu workspace khác, hoặc leo thang từ STAFF sang FOUNDER/SYSTEM.
  - Nếu cửa là scanner-nợ (70/76) ⇒ 0 ảnh hưởng runtime; K14z bump `HELPER_LOCKS` là đủ.

- **Cần MASTER triage — ba lối ra §3.2:**
  - (a) mở hotfix K14-hf-<x>: bổ sung helper cưỡng chế cho cửa
  - (b) ghi vào sổ miễn trừ §2.4 (kèm D-number)
  - (c) hạ cấp: cập nhật `HELPER_LOCKS` scanner (K14z)

### 3. `/api/settings/view-mode`

- **Doors verdict:** `helper-under-labeled`
- **expectedLocks:** `["authn","role"]`
- **currentLocks:** `[]`
- **Doors reason:** Scanner miss helper cưỡng chế: checkSystemApi — nằm ngoài whitelist §2.3.
- **Số cạnh chỉ vào cửa này (rổ K14b):** 2
- **Nguồn (mẫu):**
  - `/dashboard` (page) → `/api/settings/view-mode` — src/app/(dash)/dashboard/SystemLensBanner.tsx:19
  - `src/components/shell/ViewModeSwitcher.tsx` (component) → `/api/settings/view-mode` — src/components/shell/ViewModeSwitcher.tsx:18

- **Hậu quả cụ thể nếu bị khai thác (§3.2):**
  - Nếu cửa `/api/settings/view-mode` là 1 trong 6 lỗ THẬT (K14-doors) mà không gác đủ ["authn","role"] ⇒ caller trong rổ b (page/lib/script) có thể gọi thẳng, bỏ qua kiểm role/ws đáng lẽ. Trường hợp xấu nhất: rò rỉ dữ liệu workspace khác, hoặc leo thang từ STAFF sang FOUNDER/SYSTEM.
  - Nếu cửa là scanner-nợ (70/76) ⇒ 0 ảnh hưởng runtime; K14z bump `HELPER_LOCKS` là đủ.

- **Cần MASTER triage — ba lối ra §3.2:**
  - (a) mở hotfix K14-hf-<x>: bổ sung helper cưỡng chế cho cửa
  - (b) ghi vào sổ miễn trừ §2.4 (kèm D-number)
  - (c) hạ cấp: cập nhật `HELPER_LOCKS` scanner (K14z)

### 4. `/api/employees`

- **Doors verdict:** `helper-under-labeled`
- **expectedLocks:** `["authn","role"]`
- **currentLocks:** `["authn"]`
- **Doors reason:** Scanner ghi ["authn"]; thân handler còn role qua inline (await\s+require).
- **Số cạnh chỉ vào cửa này (rổ K14b):** 1
- **Nguồn (mẫu):**
  - `/employees` (page) → `/api/employees` — src/app/(dash)/employees/EmployeesClient.tsx:27

- **Hậu quả cụ thể nếu bị khai thác (§3.2):**
  - Nếu cửa `/api/employees` là 1 trong 6 lỗ THẬT (K14-doors) mà không gác đủ ["authn","role"] ⇒ caller trong rổ b (page/lib/script) có thể gọi thẳng, bỏ qua kiểm role/ws đáng lẽ. Trường hợp xấu nhất: rò rỉ dữ liệu workspace khác, hoặc leo thang từ STAFF sang FOUNDER/SYSTEM.
  - Nếu cửa là scanner-nợ (70/76) ⇒ 0 ảnh hưởng runtime; K14z bump `HELPER_LOCKS` là đủ.

- **Cần MASTER triage — ba lối ra §3.2:**
  - (a) mở hotfix K14-hf-<x>: bổ sung helper cưỡng chế cho cửa
  - (b) ghi vào sổ miễn trừ §2.4 (kèm D-number)
  - (c) hạ cấp: cập nhật `HELPER_LOCKS` scanner (K14z)

### 5. `/api/badges`

- **Doors verdict:** `helper-under-labeled`
- **expectedLocks:** `["authn","role"]`
- **currentLocks:** `["authn"]`
- **Doors reason:** Scanner ghi ["authn"]; thân handler còn role qua inline (await\s+require).
- **Số cạnh chỉ vào cửa này (rổ K14b):** 1
- **Nguồn (mẫu):**
  - `/gamification` (page) → `/api/badges` — src/app/(dash)/gamification/GamificationClient.tsx:25

- **Hậu quả cụ thể nếu bị khai thác (§3.2):**
  - Nếu cửa `/api/badges` là 1 trong 6 lỗ THẬT (K14-doors) mà không gác đủ ["authn","role"] ⇒ caller trong rổ b (page/lib/script) có thể gọi thẳng, bỏ qua kiểm role/ws đáng lẽ. Trường hợp xấu nhất: rò rỉ dữ liệu workspace khác, hoặc leo thang từ STAFF sang FOUNDER/SYSTEM.
  - Nếu cửa là scanner-nợ (70/76) ⇒ 0 ảnh hưởng runtime; K14z bump `HELPER_LOCKS` là đủ.

- **Cần MASTER triage — ba lối ra §3.2:**
  - (a) mở hotfix K14-hf-<x>: bổ sung helper cưỡng chế cho cửa
  - (b) ghi vào sổ miễn trừ §2.4 (kèm D-number)
  - (c) hạ cấp: cập nhật `HELPER_LOCKS` scanner (K14z)

### 6. `/api/gamification/award`

- **Doors verdict:** `helper-under-labeled`
- **expectedLocks:** `["authn","role"]`
- **currentLocks:** `["authn"]`
- **Doors reason:** Scanner ghi ["authn"]; thân handler còn role qua inline (await\s+require).
- **Số cạnh chỉ vào cửa này (rổ K14b):** 1
- **Nguồn (mẫu):**
  - `/gamification` (page) → `/api/gamification/award` — src/app/(dash)/gamification/GamificationClient.tsx:134

- **Hậu quả cụ thể nếu bị khai thác (§3.2):**
  - Nếu cửa `/api/gamification/award` là 1 trong 6 lỗ THẬT (K14-doors) mà không gác đủ ["authn","role"] ⇒ caller trong rổ b (page/lib/script) có thể gọi thẳng, bỏ qua kiểm role/ws đáng lẽ. Trường hợp xấu nhất: rò rỉ dữ liệu workspace khác, hoặc leo thang từ STAFF sang FOUNDER/SYSTEM.
  - Nếu cửa là scanner-nợ (70/76) ⇒ 0 ảnh hưởng runtime; K14z bump `HELPER_LOCKS` là đủ.

- **Cần MASTER triage — ba lối ra §3.2:**
  - (a) mở hotfix K14-hf-<x>: bổ sung helper cưỡng chế cho cửa
  - (b) ghi vào sổ miễn trừ §2.4 (kèm D-number)
  - (c) hạ cấp: cập nhật `HELPER_LOCKS` scanner (K14z)

### 7. `/api/gamification/xp`

- **Doors verdict:** `helper-under-labeled`
- **expectedLocks:** `["authn","role"]`
- **currentLocks:** `["authn"]`
- **Doors reason:** Scanner ghi ["authn"]; thân handler còn role qua inline (await\s+require).
- **Số cạnh chỉ vào cửa này (rổ K14b):** 1
- **Nguồn (mẫu):**
  - `/gamification` (page) → `/api/gamification/xp` — src/app/(dash)/gamification/GamificationClient.tsx:156

- **Hậu quả cụ thể nếu bị khai thác (§3.2):**
  - Nếu cửa `/api/gamification/xp` là 1 trong 6 lỗ THẬT (K14-doors) mà không gác đủ ["authn","role"] ⇒ caller trong rổ b (page/lib/script) có thể gọi thẳng, bỏ qua kiểm role/ws đáng lẽ. Trường hợp xấu nhất: rò rỉ dữ liệu workspace khác, hoặc leo thang từ STAFF sang FOUNDER/SYSTEM.
  - Nếu cửa là scanner-nợ (70/76) ⇒ 0 ảnh hưởng runtime; K14z bump `HELPER_LOCKS` là đủ.

- **Cần MASTER triage — ba lối ra §3.2:**
  - (a) mở hotfix K14-hf-<x>: bổ sung helper cưỡng chế cho cửa
  - (b) ghi vào sổ miễn trừ §2.4 (kèm D-number)
  - (c) hạ cấp: cập nhật `HELPER_LOCKS` scanner (K14z)

### 8. `/api/goals`

- **Doors verdict:** `helper-under-labeled`
- **expectedLocks:** `["authn","role"]`
- **currentLocks:** `["authn"]`
- **Doors reason:** Scanner ghi ["authn"]; thân handler còn role qua inline (await\s+require).
- **Số cạnh chỉ vào cửa này (rổ K14b):** 1
- **Nguồn (mẫu):**
  - `/kpi` (page) → `/api/goals` — src/app/(dash)/kpi/GoalsClient.tsx:18

- **Hậu quả cụ thể nếu bị khai thác (§3.2):**
  - Nếu cửa `/api/goals` là 1 trong 6 lỗ THẬT (K14-doors) mà không gác đủ ["authn","role"] ⇒ caller trong rổ b (page/lib/script) có thể gọi thẳng, bỏ qua kiểm role/ws đáng lẽ. Trường hợp xấu nhất: rò rỉ dữ liệu workspace khác, hoặc leo thang từ STAFF sang FOUNDER/SYSTEM.
  - Nếu cửa là scanner-nợ (70/76) ⇒ 0 ảnh hưởng runtime; K14z bump `HELPER_LOCKS` là đủ.

- **Cần MASTER triage — ba lối ra §3.2:**
  - (a) mở hotfix K14-hf-<x>: bổ sung helper cưỡng chế cho cửa
  - (b) ghi vào sổ miễn trừ §2.4 (kèm D-number)
  - (c) hạ cấp: cập nhật `HELPER_LOCKS` scanner (K14z)

### 9. `/api/reports`

- **Doors verdict:** `helper-under-labeled`
- **expectedLocks:** `["authn","role","ws"]`
- **currentLocks:** `["authn","ws"]`
- **Doors reason:** Scanner ghi ["authn","ws"]; thân handler còn role qua inline (await\s+require,scopeWorkspaceI).
- **Số cạnh chỉ vào cửa này (rổ K14b):** 1
- **Nguồn (mẫu):**
  - `/reports` (page) → `/api/reports` — src/app/(dash)/reports/ReportsClient.tsx:58

- **Hậu quả cụ thể nếu bị khai thác (§3.2):**
  - Nếu cửa `/api/reports` là 1 trong 6 lỗ THẬT (K14-doors) mà không gác đủ ["authn","role","ws"] ⇒ caller trong rổ b (page/lib/script) có thể gọi thẳng, bỏ qua kiểm role/ws đáng lẽ. Trường hợp xấu nhất: rò rỉ dữ liệu workspace khác, hoặc leo thang từ STAFF sang FOUNDER/SYSTEM.
  - Nếu cửa là scanner-nợ (70/76) ⇒ 0 ảnh hưởng runtime; K14z bump `HELPER_LOCKS` là đủ.

- **Cần MASTER triage — ba lối ra §3.2:**
  - (a) mở hotfix K14-hf-<x>: bổ sung helper cưỡng chế cho cửa
  - (b) ghi vào sổ miễn trừ §2.4 (kèm D-number)
  - (c) hạ cấp: cập nhật `HELPER_LOCKS` scanner (K14z)

### 10. `/api/departments`

- **Doors verdict:** `helper-under-labeled`
- **expectedLocks:** `["authn","role"]`
- **currentLocks:** `["authn"]`
- **Doors reason:** Scanner ghi ["authn"]; thân handler còn role qua inline (await\s+require).
- **Số cạnh chỉ vào cửa này (rổ K14b):** 1
- **Nguồn (mẫu):**
  - `scripts/lib/k14-classify-core.mjs` (script) → `/api/departments` — scripts/lib/k14-classify-core.mjs:262

- **Hậu quả cụ thể nếu bị khai thác (§3.2):**
  - Nếu cửa `/api/departments` là 1 trong 6 lỗ THẬT (K14-doors) mà không gác đủ ["authn","role"] ⇒ caller trong rổ b (page/lib/script) có thể gọi thẳng, bỏ qua kiểm role/ws đáng lẽ. Trường hợp xấu nhất: rò rỉ dữ liệu workspace khác, hoặc leo thang từ STAFF sang FOUNDER/SYSTEM.
  - Nếu cửa là scanner-nợ (70/76) ⇒ 0 ảnh hưởng runtime; K14z bump `HELPER_LOCKS` là đủ.

- **Cần MASTER triage — ba lối ra §3.2:**
  - (a) mở hotfix K14-hf-<x>: bổ sung helper cưỡng chế cho cửa
  - (b) ghi vào sổ miễn trừ §2.4 (kèm D-number)
  - (c) hạ cấp: cập nhật `HELPER_LOCKS` scanner (K14z)

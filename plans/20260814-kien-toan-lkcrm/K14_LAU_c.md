# K14_LAU_c — ỨNG VIÊN LẬU rổ c · sinh lại tại HEAD hiện tại

- Rổ K14c · complement(K14a ∪ K14b) · 117 miền · 489 cạnh scan (kind ≠ boundary)
- Ứng viên LẬU máy-flag: **8** cạnh (unique target: 8)

> **Giao thức §3.2:** đầu ra của phép trừ máy là ỨNG VIÊN LẬU, KHÔNG phải LẬU. Chủ cửa mở cửa thật đọc rồi mới xác nhận. Đối chiếu memory `project_kt_k14_doors_shipped` (N3): 70/76 `helper-under-labeled` là scanner-nợ (K14z bump `HELPER_LOCKS`), 6 là lỗ THẬT. Danh sách 6 lỗ nằm ở `K14_LAU_doors.md` workspace-root (ngoài worktree cook) — MASTER triage.

## Ứng viên (nhóm theo cửa đích)

### 1. `/api/alerts/run`

- **Doors verdict:** `helper-under-labeled`
- **expectedLocks:** `["authn","role"]`
- **currentLocks:** `[]`
- **Doors reason:** Scanner miss helper cưỡng chế: checkSystemApi,requireSystem — nằm ngoài whitelist §2.3.
- **Số cạnh chỉ vào cửa này (rổ K14c):** 1
- **Nguồn (mẫu):**
  - `/alerts` (page) → `/api/alerts/run` — src/app/(dash)/alerts/AlertsClient.tsx:86

- **Hậu quả cụ thể nếu bị khai thác (§3.2):**
  - Nếu cửa `/api/alerts/run` là 1 trong 6 lỗ THẬT (K14-doors) mà không gác đủ ["authn","role"] ⇒ caller trong rổ c (page/lib/component) có thể gọi thẳng, bỏ qua kiểm role/ws đáng lẽ. Trường hợp xấu nhất: rò rỉ dữ liệu workspace khác, hoặc leo thang từ STAFF sang FOUNDER/SYSTEM.
  - Nếu cửa là scanner-nợ (70/76) ⇒ 0 ảnh hưởng runtime; K14z bump `HELPER_LOCKS` là đủ.

- **Cần MASTER triage — ba lối ra §3.2:**
  - (a) mở hotfix K14-hf-<x>: bổ sung helper cưỡng chế cho cửa
  - (b) ghi vào sổ miễn trừ §2.4 (kèm D-number)
  - (c) hạ cấp: cập nhật `HELPER_LOCKS` scanner (K14z)

### 2. `/api/backups`

- **Doors verdict:** `helper-under-labeled`
- **expectedLocks:** `["authn","role"]`
- **currentLocks:** `[]`
- **Doors reason:** Scanner miss helper cưỡng chế: checkSystemApi — nằm ngoài whitelist §2.3.
- **Số cạnh chỉ vào cửa này (rổ K14c):** 1
- **Nguồn (mẫu):**
  - `/backups` (page) → `/api/backups` — src/app/(dash)/backups/BackupsClient.tsx:27

- **Hậu quả cụ thể nếu bị khai thác (§3.2):**
  - Nếu cửa `/api/backups` là 1 trong 6 lỗ THẬT (K14-doors) mà không gác đủ ["authn","role"] ⇒ caller trong rổ c (page/lib/component) có thể gọi thẳng, bỏ qua kiểm role/ws đáng lẽ. Trường hợp xấu nhất: rò rỉ dữ liệu workspace khác, hoặc leo thang từ STAFF sang FOUNDER/SYSTEM.
  - Nếu cửa là scanner-nợ (70/76) ⇒ 0 ảnh hưởng runtime; K14z bump `HELPER_LOCKS` là đủ.

- **Cần MASTER triage — ba lối ra §3.2:**
  - (a) mở hotfix K14-hf-<x>: bổ sung helper cưỡng chế cho cửa
  - (b) ghi vào sổ miễn trừ §2.4 (kèm D-number)
  - (c) hạ cấp: cập nhật `HELPER_LOCKS` scanner (K14z)

### 3. `/api/departments`

- **Doors verdict:** `helper-under-labeled`
- **expectedLocks:** `["authn","role"]`
- **currentLocks:** `["authn"]`
- **Doors reason:** Scanner ghi ["authn"]; thân handler còn role qua inline (await\s+require).
- **Số cạnh chỉ vào cửa này (rổ K14c):** 1
- **Nguồn (mẫu):**
  - `/departments` (page) → `/api/departments` — src/app/(dash)/departments/DepartmentsClient.tsx:22

- **Hậu quả cụ thể nếu bị khai thác (§3.2):**
  - Nếu cửa `/api/departments` là 1 trong 6 lỗ THẬT (K14-doors) mà không gác đủ ["authn","role"] ⇒ caller trong rổ c (page/lib/component) có thể gọi thẳng, bỏ qua kiểm role/ws đáng lẽ. Trường hợp xấu nhất: rò rỉ dữ liệu workspace khác, hoặc leo thang từ STAFF sang FOUNDER/SYSTEM.
  - Nếu cửa là scanner-nợ (70/76) ⇒ 0 ảnh hưởng runtime; K14z bump `HELPER_LOCKS` là đủ.

- **Cần MASTER triage — ba lối ra §3.2:**
  - (a) mở hotfix K14-hf-<x>: bổ sung helper cưỡng chế cho cửa
  - (b) ghi vào sổ miễn trừ §2.4 (kèm D-number)
  - (c) hạ cấp: cập nhật `HELPER_LOCKS` scanner (K14z)

### 4. `/api/import/json`

- **Doors verdict:** `helper-under-labeled`
- **expectedLocks:** `["authn","role"]`
- **currentLocks:** `["authn"]`
- **Doors reason:** Scanner ghi ["authn"]; thân handler còn role qua inline (await\s+require).
- **Số cạnh chỉ vào cửa này (rổ K14c):** 1
- **Nguồn (mẫu):**
  - `/import` (page) → `/api/import/json` — src/app/(dash)/import/ImportClient.tsx:53

- **Hậu quả cụ thể nếu bị khai thác (§3.2):**
  - Nếu cửa `/api/import/json` là 1 trong 6 lỗ THẬT (K14-doors) mà không gác đủ ["authn","role"] ⇒ caller trong rổ c (page/lib/component) có thể gọi thẳng, bỏ qua kiểm role/ws đáng lẽ. Trường hợp xấu nhất: rò rỉ dữ liệu workspace khác, hoặc leo thang từ STAFF sang FOUNDER/SYSTEM.
  - Nếu cửa là scanner-nợ (70/76) ⇒ 0 ảnh hưởng runtime; K14z bump `HELPER_LOCKS` là đủ.

- **Cần MASTER triage — ba lối ra §3.2:**
  - (a) mở hotfix K14-hf-<x>: bổ sung helper cưỡng chế cho cửa
  - (b) ghi vào sổ miễn trừ §2.4 (kèm D-number)
  - (c) hạ cấp: cập nhật `HELPER_LOCKS` scanner (K14z)

### 5. `/api/payroll/compute`

- **Doors verdict:** `helper-under-labeled`
- **expectedLocks:** `["authn","role"]`
- **currentLocks:** `["authn"]`
- **Doors reason:** Scanner ghi ["authn"]; thân handler còn role qua inline (await\s+require).
- **Số cạnh chỉ vào cửa này (rổ K14c):** 1
- **Nguồn (mẫu):**
  - `/payroll` (page) → `/api/payroll/compute` — src/app/(dash)/payroll/PayrollClient.tsx:37

- **Hậu quả cụ thể nếu bị khai thác (§3.2):**
  - Nếu cửa `/api/payroll/compute` là 1 trong 6 lỗ THẬT (K14-doors) mà không gác đủ ["authn","role"] ⇒ caller trong rổ c (page/lib/component) có thể gọi thẳng, bỏ qua kiểm role/ws đáng lẽ. Trường hợp xấu nhất: rò rỉ dữ liệu workspace khác, hoặc leo thang từ STAFF sang FOUNDER/SYSTEM.
  - Nếu cửa là scanner-nợ (70/76) ⇒ 0 ảnh hưởng runtime; K14z bump `HELPER_LOCKS` là đủ.

- **Cần MASTER triage — ba lối ra §3.2:**
  - (a) mở hotfix K14-hf-<x>: bổ sung helper cưỡng chế cho cửa
  - (b) ghi vào sổ miễn trừ §2.4 (kèm D-number)
  - (c) hạ cấp: cập nhật `HELPER_LOCKS` scanner (K14z)

### 6. `/api/telegram`

- **Doors verdict:** `helper-under-labeled`
- **expectedLocks:** `["authn","role","ws"]`
- **currentLocks:** `["authn","ws"]`
- **Doors reason:** Scanner ghi ["authn","ws"]; thân handler còn role qua inline (await\s+require,scopeWorkspaceI).
- **Số cạnh chỉ vào cửa này (rổ K14c):** 1
- **Nguồn (mẫu):**
  - `/telegram` (page) → `/api/telegram` — src/app/(dash)/telegram/TelegramClient.tsx:21

- **Hậu quả cụ thể nếu bị khai thác (§3.2):**
  - Nếu cửa `/api/telegram` là 1 trong 6 lỗ THẬT (K14-doors) mà không gác đủ ["authn","role","ws"] ⇒ caller trong rổ c (page/lib/component) có thể gọi thẳng, bỏ qua kiểm role/ws đáng lẽ. Trường hợp xấu nhất: rò rỉ dữ liệu workspace khác, hoặc leo thang từ STAFF sang FOUNDER/SYSTEM.
  - Nếu cửa là scanner-nợ (70/76) ⇒ 0 ảnh hưởng runtime; K14z bump `HELPER_LOCKS` là đủ.

- **Cần MASTER triage — ba lối ra §3.2:**
  - (a) mở hotfix K14-hf-<x>: bổ sung helper cưỡng chế cho cửa
  - (b) ghi vào sổ miễn trừ §2.4 (kèm D-number)
  - (c) hạ cấp: cập nhật `HELPER_LOCKS` scanner (K14z)

### 7. `/api/webhooks`

- **Doors verdict:** `helper-under-labeled`
- **expectedLocks:** `["authn","role","ws"]`
- **currentLocks:** `["authn","ws"]`
- **Doors reason:** Scanner ghi ["authn","ws"]; thân handler còn role qua inline (await\s+require,scopeWorkspaceI).
- **Số cạnh chỉ vào cửa này (rổ K14c):** 1
- **Nguồn (mẫu):**
  - `/webhooks` (page) → `/api/webhooks` — src/app/(dash)/webhooks/WebhooksClient.tsx:24

- **Hậu quả cụ thể nếu bị khai thác (§3.2):**
  - Nếu cửa `/api/webhooks` là 1 trong 6 lỗ THẬT (K14-doors) mà không gác đủ ["authn","role","ws"] ⇒ caller trong rổ c (page/lib/component) có thể gọi thẳng, bỏ qua kiểm role/ws đáng lẽ. Trường hợp xấu nhất: rò rỉ dữ liệu workspace khác, hoặc leo thang từ STAFF sang FOUNDER/SYSTEM.
  - Nếu cửa là scanner-nợ (70/76) ⇒ 0 ảnh hưởng runtime; K14z bump `HELPER_LOCKS` là đủ.

- **Cần MASTER triage — ba lối ra §3.2:**
  - (a) mở hotfix K14-hf-<x>: bổ sung helper cưỡng chế cho cửa
  - (b) ghi vào sổ miễn trừ §2.4 (kèm D-number)
  - (c) hạ cấp: cập nhật `HELPER_LOCKS` scanner (K14z)

### 8. `/api/treasury/expense`

- **Doors verdict:** `helper-under-labeled`
- **expectedLocks:** `["authn","role","ws"]`
- **currentLocks:** `["authn","ws"]`
- **Doors reason:** Scanner ghi ["authn","ws"]; thân handler còn role qua inline (await\s+require,scopeWorkspaceI).
- **Số cạnh chỉ vào cửa này (rổ K14c):** 1
- **Nguồn (mẫu):**
  - `src/components/treasury/ledger/ExpenseLedger.tsx` (component) → `/api/treasury/expense` — src/components/treasury/ledger/ExpenseLedger.tsx:169

- **Hậu quả cụ thể nếu bị khai thác (§3.2):**
  - Nếu cửa `/api/treasury/expense` là 1 trong 6 lỗ THẬT (K14-doors) mà không gác đủ ["authn","role","ws"] ⇒ caller trong rổ c (page/lib/component) có thể gọi thẳng, bỏ qua kiểm role/ws đáng lẽ. Trường hợp xấu nhất: rò rỉ dữ liệu workspace khác, hoặc leo thang từ STAFF sang FOUNDER/SYSTEM.
  - Nếu cửa là scanner-nợ (70/76) ⇒ 0 ảnh hưởng runtime; K14z bump `HELPER_LOCKS` là đủ.

- **Cần MASTER triage — ba lối ra §3.2:**
  - (a) mở hotfix K14-hf-<x>: bổ sung helper cưỡng chế cho cửa
  - (b) ghi vào sổ miễn trừ §2.4 (kèm D-number)
  - (c) hạ cấp: cập nhật `HELPER_LOCKS` scanner (K14z)

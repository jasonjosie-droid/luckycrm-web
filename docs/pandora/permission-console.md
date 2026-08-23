---
id: permission-console
title: Permission Console (PC v2) — LEADER+
layer: [feature]
mechanism: derived
owns_routes:
  - /settings/permissions
  - /api/permissions
owns_files:
  - lucky-crm/src/app/(dash)/settings/permissions/page.tsx
  - lucky-crm/src/app/(dash)/settings/permissions/PermissionConsoleClient.tsx
  - lucky-crm/src/app/api/permissions/route.ts
  - lucky-crm/src/lib/permissions/registry.ts
  - lucky-crm/src/lib/permissions/defaults.ts
  - lucky-crm/src/lib/permissions/server.ts
  - lucky-crm/src/lib/permissions/redact.mjs
  - lucky-crm/src/lib/permissions/delegation.mjs
  - lucky-crm/src/lib/permissions/seed.mjs
  - lucky-crm/src/lib/permissions/seed-writer.ts
invariants:
  - "Gate LEADER+ (D44) · STAFF không thấy (D179/L36)"
  - "UI chỉ hiển thị thứ server trả (D175/D184 · CẤM hai nguồn sự thật)"
  - "callerRole = danh tính phiên máy chủ phân giải (§2.3 · CẤM caller-supplied)"
  - "Cột Tầng 1 = vai caller quản được · SUY từ canDelegateToRole + ROLES_LADDER (D179 · B3 · 0 mảng gõ cứng)"
  - "visibleKeySet derive từ data.permKeys server (D202 · D187)"
sealed: false
related: [playbook.debug]
---

# Permission Console (PC v2)

Bề mặt phân quyền hai tầng cho LEADER trở lên (D44 · D179 hình A′ · L36):

- **Tầng 1 · Bảng vai (xem)** — HÀNG = 21 quyền (nhóm 3 Metrics/Tools/Features · nguồn `PERMISSION_META`) × CỘT = **đúng những vai caller quản được**. Số cột **suy** từ `canDelegateToRole(data.callerRole, ...)` — LEADER thấy 1 cột STAFF · FOUNDER thấy 2 (LEADER · STAFF) · SYSTEM thấy 3.
- **Tầng 2 · Panel per-người** — chọn 1 người trong `members[]` server trả → 21 hàng + toggle. Mỗi ô ghi *"mặc định theo vai"* (source `default`) hoặc *"&lt;ai&gt; cấp"* (source `grant` · dùng `grantedBy`).

## Hình học · KHÔNG CUỘN NGANG (D178 · L35)

- Cột tầng 1 tối đa **3** (bậc vai · ít và cố định) — vừa mọi cỡ workspace, kể cả 20 người.
- HÀNG cuộn dọc (tự nhiên) — 21 quyền chia nhóm 3.
- Nhãn quyền hiển thị trên MỘT dòng, không bẻ chữ dọc, không cắt `…` (E17 mặt dương).

## Ranh giới (CẤM hai nguồn sự thật · D175/D184)

Server (`redact` β2a) đã cắt DÒNG (D75) và Ô (D62) theo caller thật. UI **CHỈ RENDER** thứ server trả (`members`/`permKeys`/`cells`) — **CẤM** tự lọc lại, **CẤM** dựng ô khoá cho thứ server đã cắt. `visibleKeySet` client PHẢI derive từ `data.permKeys` server (D187/D202 · khoá bằng test U-10).

## Delegation chain

Ghi trong `POST`/`DELETE /api/permissions`:
- **delegation-scope** (D44 · theo QUYỀN) — caller chỉ cấp được thứ chính mình có.
- **ladder-scope** (D180 · D179 · §3.3 · theo BẬC) — caller chỉ chạm được bậc THẤP HƠN HẲN mình (`canDelegateToRole` strict `>`).

## §K6-β2b-CUT (23/08 · D188)

Hạ tầng "xem-như" (sidecar helper thuần · query param · field response · state client + thanh 3-nút bar · callback + useMemo options) ĐÃ GỠ hoàn toàn. Jason chốt: đây là công cụ duyệt mockup demo R2, không phải feature sản phẩm. Cả hình (a) 3-nút chọn góc vai lẫn (b) MASTERMIND xem như một người cụ thể đều cắt. GIỮ `callerRole` (§2.3 · danh tính phiên) — cột Tầng 1 nay đổi nguồn từ field xem-như sang `data.callerRole`. Shape D179 hình A′ giữ nguyên.

## Chuỗi K6 đóng

`K6-α` registry + rbac-gate (D44·D71·D168b·D169) → `K6-β1` Permission model + hasPermission HAI CỬA (D170·D171·D172·D173·D174) → `K6-β2a` redact hàm thuần siết D62/D75 (D175·D176·D177) → `HF-DELEG-LADDER` (D179/L36·D180·D181·D182) → `HF-GRANT-MODEL` seed thay default runtime (D183·D184·D185) → `K6-β2b-2` UI hình A′ (D178·D179) → `§K6-β2b-2-FIX-1` khoá visibleKeySet derive từ server (D187·D202) → **`§K6-β2b-CUT`** gỡ "xem-như" toàn bộ, Tầng 1 dùng callerRole (D188 · D203 · khối này).

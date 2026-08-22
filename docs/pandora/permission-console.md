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
  - lucky-crm/src/lib/permissions/view-as.mjs
  - lucky-crm/src/lib/permissions/seed.mjs
  - lucky-crm/src/lib/permissions/seed-writer.ts
invariants:
  - "Gate LEADER+ (D44) · STAFF không thấy (D179/L36)"
  - "UI chỉ hiển thị thứ server trả (D175/D184 · CẤM hai nguồn sự thật)"
  - "viewAs chỉ HẠ, không NÂNG · kẹp trần bằng danh tính phiên (D186 · §2.3)"
  - "POST/DELETE ghi theo vai THẬT · không đọc viewAs (D186)"
sealed: false
related: [playbook.debug]
---

# Permission Console (PC v2)

Bề mặt phân quyền hai tầng cho LEADER trở lên (D44 · D179 hình A′ · L36):

- **Tầng 1 · Bảng vai (xem)** — HÀNG = 21 quyền (nhóm 3 Metrics/Tools/Features · nguồn `PERMISSION_META`) × CỘT = **đúng những vai caller quản được**. Số cột **suy** từ `canDelegateToRole` — LEADER thấy 1 cột STAFF · FOUNDER thấy 2 (LEADER · STAFF) · SYSTEM thấy 3.
- **Tầng 2 · Panel per-người** — chọn 1 người trong `members[]` server trả → 21 hàng + toggle. Mỗi ô ghi *"mặc định theo vai"* (source `default`) hoặc *"&lt;ai&gt; cấp"* (source `grant` · dùng `grantedBy`).
- **View-as** — 3 nút gọi lại `GET ?viewAs=<vai>`. Trạng thái nút đọc `viewAsEffective` server trả (không state cục bộ · D186 nút phản ánh sự thật).

## Hình học · KHÔNG CUỘN NGANG (D178 · L35)

- Cột tầng 1 tối đa **3** (bậc vai · ít và cố định) — vừa mọi cỡ workspace, kể cả 20 người.
- HÀNG cuộn dọc (tự nhiên) — 21 quyền chia nhóm 3.
- Nhãn quyền hiển thị trên MỘT dòng, không bẻ chữ dọc, không cắt `…` (E17 mặt dương).

## Ranh giới (CẤM hai nguồn sự thật · D175/D184)

Server (`redact` β2a + `resolveViewAs` β2b-1) đã cắt DÒNG (D75) và Ô (D62) theo caller thật + viewAs kẹp trần. UI **CHỈ RENDER** thứ server trả (`members`/`permKeys`/`cells`) — **CẤM** tự lọc lại, **CẤM** dựng ô khoá cho thứ server đã cắt.

## Delegation chain

Ghi trong `POST`/`DELETE /api/permissions`:
- **delegation-scope** (D44 · theo QUYỀN) — caller chỉ cấp được thứ chính mình có.
- **ladder-scope** (D180 · D179 · §3.3 · theo BẬC) — caller chỉ chạm được bậc THẤP HƠN HẲN mình (`canDelegateToRole` strict `>`).

## Chuỗi K6 đóng

`K6-α` registry + rbac-gate (D44·D71·D168b·D169) → `K6-β1` Permission model + hasPermission HAI CỬA (D170·D171·D172·D173·D174) → `K6-β2a` redact hàm thuần siết D62/D75 (D175·D176·D177) → `HF-DELEG-LADDER` (D179/L36·D180·D181·D182) → `HF-GRANT-MODEL` seed thay default runtime (D183·D184·D185) → `K6-β2b-1` view-as chỉ hạ không nâng (D186) → **`K6-β2b-2`** bề mặt UI (khối này · D178·D179 hình A′).

# Auth Contract — 14 năng lực public (SINH RA · D148 §5 · CẤM gõ tay)

> Nguồn: `src/lib/auth-contract.ts` · Sinh bằng: `node scripts/gen-contract.mjs --source auth`
> Cập nhật: chỉnh `AUTH_CONTRACTS` trong `.ts` rồi chạy lại lệnh trên. **CẤM sửa tay file này.**

## Bảng hợp đồng

| # | Muốn gì | Gọi cái nào | Khai danh tính | Nhận lại | Bị từ chối khi nào | Locks | M (server/client) |
|---|---------|-------------|----------------|----------|--------------------|-------|-------------------|
| 1 | Cưỡng chế phiên đăng nhập cho RSC page (redirect /login nếu vắng) | `requireSession() => Promise<Session>` · `src/lib/auth.ts` | server: session-cookie · client: none | Session · ok: Session · fail: redirect("/login") · throws never (framework navigation) | 302 · /login (cookie session vắng hoặc jwt invalid) | authn | M2/M3 |
| 2 | Cưỡng chế bậc vai WS tối thiểu cho RSC page (redirect /dashboard nếu không đủ) | `requireRole(min: Role) => Promise<Session>` · `src/lib/auth.ts` | server: session-cookie+role-tier · client: none | Session · ok: Session (đã pass hasWsRole(session, min)) · fail: redirect("/login") nếu vắng session · redirect("/dashboard") nếu vai không đủ | 302 · /login (cookie session vắng) · 302 · /dashboard (WS role hiệu dụng < min (SYSTEM bypass)) | authn, ws, role | M2/M3 |
| 3 | Cưỡng chế bậc vai WS cho API endpoint (401/403 JSON opaque) | `checkApiRole(min: Role) => Promise<Session \| Response>` · `src/lib/auth.ts` | server: session-cookie+role-tier · client: none | Session \| Response · ok: Session (đã pass hasWsRole) · fail: Response 401 {ok:false,error:"unauthorized"} · Response 403 {ok:false,error:"forbidden",need:min} | 401 · unauthorized (cookie session vắng) · 403 · forbidden (WS role hiệu dụng < min (SYSTEM bypass)) | authn, ws, role | M2/M3 |
| 4 | Cưỡng chế bậc vai WS cho API endpoint có wsId TỪ URL param (không phải WS hiệu dụng) | `checkApiRoleForWorkspace(wsIdFromUrl: number, min: Role) => Promise<Session \| Response>` · `src/lib/auth.ts` | server: session-cookie+role-tier · client: none | Session \| Response · ok: Session (đã pass Membership.role tại wsIdFromUrl >= min) · fail: Response 401 {error:"unauthorized"} · Response 403 {error:"forbidden",need:min} | 401 · unauthorized (cookie session vắng) · 403 · forbidden (không có Membership tại wsIdFromUrl hoặc role < min (SYSTEM bypass)) | authn, ws, role | M2/M3 |
| 5 | Cưỡng chế SYSTEM identity cho RSC page (404 opaque + access-alert probe) | `requireSystem(label?: string) => Promise<Session>` · `src/lib/auth.ts` | server: session-cookie · client: none | Session · ok: Session (isSystem=true, elevation window còn hạn) · fail: notFound() → Next 404 · trước đó recordProbe cho non-SYSTEM | 302 · /login (cookie session vắng) · 404 · not-found (opaque · access-alert emitted) (session.isSystem !== true (bao gồm elevation hết hạn)) | authn, role | M2/M3 |
| 6 | Cưỡng chế SYSTEM identity cho API endpoint (404 opaque + access-alert probe) | `checkSystemApi(label?: string) => Promise<Session \| Response>` · `src/lib/auth.ts` | server: session-cookie · client: none | Session \| Response · ok: Session (isSystem=true) · fail: Response 404 {ok:false,error:"not-found"} · recordProbe cho non-SYSTEM logged-in | 404 · not-found (opaque · access-alert emitted nếu logged-in) (session vắng hoặc !isSystem) | authn, role | M2/M3 |
| 7 | Đọc Session từ cookie (không throw · null nếu vắng · dedupe intra-request React.cache) | `getSession() => Promise<Session \| null>` · `src/lib/auth.ts` | server: session-cookie · client: none | Session \| null · ok: Session (SYSTEM elevation auto-downgrade nếu _elevExp < Date.now()) · fail: null (cookie vắng hoặc jwtVerify catch) | 200 · null returned (caller quyết định) (cookie vắng hoặc jwt invalid — CẤM throw) | authn | M2/M3 |
| 8 | Đọc WS role hiệu dụng của session (dedupe intra-request React.cache · nguồn HF-WS-SOURCE) | `getEffectiveRole(session: Session) => Promise<{ wsId: number \| null; wsRole: string \| null }>` · `src/lib/auth.ts` | server: session-cookie · client: none | { wsId: number \| null; wsRole: string \| null } · ok: { wsId, wsRole } — resolveEffectiveWorkspaceId (system-root lọc cho non-SYSTEM) · fail: { wsId: null, wsRole: null } — không có Membership hoặc SYSTEM không active WS | 200 · {wsId:null,wsRole:null} (caller fail-safe) (không có Membership hiệu dụng — CẤM throw) | authn, ws | M2/M3 |
| 9 | Kiểm bậc vai WS >= min (SYSTEM bypass · dedupe intra-request React.cache · nguồn getEffectiveRole) | `hasWsRole(session: Session, min: Role) => Promise<boolean>` · `src/lib/auth.ts` | server: session-cookie+role-tier · client: none | Promise<boolean> · ok: true (SYSTEM bypass HOẶC wsRole >= min) · fail: false (không có wsRole hoặc wsRole < min) | 200 · false returned (caller quyết định gate/filter) (không có Membership hoặc role < min (fail-safe)) | authn, ws, role | M2/M3 |
| 10 | So bậc vai theo thang K11 (STAFF < LEADER < FOUNDER < SYSTEM · pure) | `hasAtLeast(role: string, min: Role \| "SYSTEM") => boolean` · `src/lib/auth.ts` | server: none · client: none | boolean · ok: true (rank(role) >= rank(min)) · fail: false | 200 · false returned (role string không hợp lệ ⇒ rank không tìm được ⇒ false (fail-safe)) | (pure — no lock) | M2/M2 |
| 11 | Kiểm vai >= STAFF (được ghi dữ liệu · pure) | `canWrite(role: string) => boolean` · `src/lib/auth.ts` | server: none · client: none | boolean · ok: true (STAFF+) · fail: false (< STAFF) | 200 · false returned (role < STAFF) | (pure — no lock) | M2/M2 |
| 12 | Kiểm vai >= LEADER (quản lý người trong WS · pure) | `canManageUsers(role: string) => boolean` · `src/lib/auth.ts` | server: none · client: none | boolean · ok: true (LEADER+) · fail: false (< LEADER) | 200 · false returned (role < LEADER) | (pure — no lock) | M2/M2 |
| 13 | Kiểm vai >= LEADER (xem audit log · pure) | `canViewAudit(role: string) => boolean` · `src/lib/auth.ts` | server: none · client: none | boolean · ok: true (LEADER+) · fail: false (< LEADER) | 200 · false returned (role < LEADER) | (pure — no lock) | M2/M2 |
| 14 | Kiểm session.isSystem = true (bỏ qua tầng WS · pure · P-D elevation-aware) | `canBypassWorkspace(session: Pick<Session, "isSystem">) => boolean` · `src/lib/auth.ts` | server: none · client: none | boolean · ok: true (session.isSystem) · fail: false | 200 · false returned (session.isSystem falsy (elevation hết hạn ⇒ getSession auto-downgrade thành false)) | (pure — no lock) | M2/M2 |

## Câu THỪA KẾ (D148 §7)

> **Route khác / hàm khác muốn dùng năng lực này thì IMPORT GÌ, TỪ ĐÂU, KHAI DANH TÍNH GÌ, và BỊ TỪ CHỐI KHI NÀO?**

```ts
import type { ContractEntry, LockKey, MCode } from '@/lib/contract-types';
```

Consumer server-side gọi trực tiếp symbol trong cột "Gọi cái nào":
```ts
import { checkApiRole, checkApiRoleForWorkspace, requireSession } from '@/lib/auth';
```

Runtime: server-only artifact. Client cần KIỂU ⇒ `import type` OK. Client cần GIÁ TRỊ ⇒ đọc BẢN SINH RA (file này), CẤM import auth-contract.ts.

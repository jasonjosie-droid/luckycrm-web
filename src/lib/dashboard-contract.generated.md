# Dashboard Contract — 1 orchestrator (SINH RA · D148 §5 · CẤM gõ tay)

> Nguồn: `src/lib/dashboard-contract.ts` · Sinh bằng: `node scripts/gen-contract.mjs --source dashboard`
> Cập nhật: chỉnh `DASHBOARD_CONTRACTS` trong `.ts` rồi chạy lại lệnh trên. **CẤM sửa tay file này.**

## Bảng hợp đồng

| # | Muốn gì | Gọi cái nào | Khai danh tính | Nhận lại | Bị từ chối khi nào | Locks | M (server/client) |
|---|---------|-------------|----------------|----------|--------------------|-------|-------------------|
| 1 | RSC · fetch full dashboard aggregated data (rollup + expense + commission + top-projects + strategy-matrix) cho 1 workspace + timeframe | `fetchDashboardData(session: Session, timeframe: TimeframeInput, tpMode?: TopProjectsMode, compare?: boolean) => Promise<DashboardV1Payload>` · `src/lib/dashboard/fetch-data.ts` | server: session-cookie+role-tier · client: none | Promise<DashboardV1Payload> · ok: DashboardV1Payload {rollup, expense, commission, topProjects, strategyMatrix, newProjects, teamActivity, viewMode, ...} · fail: throws MembershipInactiveError khi non-SYSTEM và không có active workspace (RSC caller catch → redirect /limbo) | 403 · MembershipInactiveError (STAFFSHIP_INACTIVE) (non-SYSTEM session và active workspace vắng (buildContext line 150)) | authn, ws, role | M2/M3 |

## Câu THỪA KẾ (D148 §7)

> **Route khác / hàm khác muốn dùng năng lực này thì IMPORT GÌ, TỪ ĐÂU, KHAI DANH TÍNH GÌ, và BỊ TỪ CHỐI KHI NÀO?**

```ts
// dashboard-contract server-only · client KHÔNG import. Cần dashboard data client-side ⇒ endpoint /api/dashboard/* (chưa có · nợ tương lai).
```

Consumer server-side gọi trực tiếp symbol trong cột "Gọi cái nào":
```ts
import { fetchDashboardData } from '@/lib/dashboard/fetch-data';
```

Runtime: server-only artifact (kéo Prisma + cookies). RSC page.tsx gọi trực tiếp `fetchDashboardData(session, timeframe, tpMode?, compare?)`.

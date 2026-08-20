import 'server-only';
// K14z-γ-2b · V4 · D148 §4 · HỢP ĐỒNG 5 CỘT · DASHBOARD FAMILY (1 orchestrator).
//
// Dashboard family public surface hiện có = 1 orchestrator `fetchDashboardData`.
// Consumer server-side (RSC page.tsx) gọi trực tiếp `import from '@/lib/dashboard/fetch-data'`.
//
// ARCHITECTURE_CONTRACT §5 (L232) — luật HAI CỬA · file HỢP ĐỒNG SERVER:
//   · fetch-data.ts kéo Prisma + cookies() ⇒ server-only tuyệt đối.
//   · `import 'server-only'` L1 chặn client vô tình import — bundler ĐỎ.
//   · §4.2 M3 client = KHÔNG import cửa client (nếu cần dashboard data client-side,
//     phải qua endpoint /api/dashboard/* riêng · chưa có · nợ tương lai).
//   · Client cần KIỂU (VD hiển thị debug orchestrator có bao nhiêu năng lực):
//     `import type { DASHBOARD_CONTRACTS }` runtime-erased OK; cần GIÁ TRỊ ⇒
//     đọc bản SINH RA (dashboard-contract.generated.md).
//
// §4.1 hai trục rời: locks (§2.3 authn/ws/role · orchestrator throw
// MembershipInactiveError khi non-SYSTEM thiếu active WS) + m (M-code CƯỠNG CHẾ).
// Server M2 (guard grep helper checkApiRole tại RSC page cha) · client M3 (server-only).

import type { ContractEntry } from './contract-types';
import { fetchDashboardData, MembershipInactiveError } from './dashboard/fetch-data';

// Guard tsc canh MembershipInactiveError còn export — rename = tsc ĐỎ contract.
export type _MembershipInactiveErrorRef = typeof MembershipInactiveError;

export const DASHBOARD_CONTRACTS: readonly ContractEntry[] = [
  {
    want: 'RSC · fetch full dashboard aggregated data (rollup + expense + commission + top-projects + strategy-matrix) cho 1 workspace + timeframe',
    callee: {
      module: 'src/lib/dashboard/fetch-data.ts',
      symbol: 'fetchDashboardData',
      signature: '(session: Session, timeframe: TimeframeInput, tpMode?: TopProjectsMode, compare?: boolean) => Promise<DashboardV1Payload>',
      ref: fetchDashboardData,
    },
    identity: { server: 'session-cookie+role-tier', client: 'none' },
    returns: {
      type: 'Promise<DashboardV1Payload>',
      okShape: 'DashboardV1Payload {rollup, expense, commission, topProjects, strategyMatrix, newProjects, teamActivity, viewMode, ...}',
      failShape: 'throws MembershipInactiveError khi non-SYSTEM và không có active workspace (RSC caller catch → redirect /limbo)',
    },
    refuses: [
      { when: 'non-SYSTEM session và active workspace vắng (buildContext line 150)', status: 403, error: 'MembershipInactiveError (STAFFSHIP_INACTIVE)' },
    ],
    locks: ['authn', 'ws', 'role'],
    m: { server: 'M2', client: 'M3' },
  },
] as const;

// M1 (V6 test) nghiệm DASHBOARD_CONTRACTS.length === 1 runtime. Compile-time
// literal-length assert bỏ qua (γ-2a CONFESS #3 · type `readonly ContractEntry[]`
// không narrow length · cần retype thành tuple 1T · phình không đáng cho 1 entry).

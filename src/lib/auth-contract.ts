import 'server-only';
// D148 §4 · D151 · K14z-γ-2a · HỢP ĐỒNG 5 CỘT · AUTH FAMILY (14 năng lực public).
//
// File .ts DỮ LIỆU · IMPORT symbol THẬT ⇒ tsc canh cột 'callee' + 'returns'.
// Thay chữ ký helper trong auth.ts = tsc ĐỎ file này = worker biết cập nhật.
// Markdown SINH RA bằng scripts/gen-auth-contract.mjs (V2 · D148 §5 · CẤM gõ tay).
//
// ARCHITECTURE_CONTRACT §5 (L232) — luật HAI CỬA: contract server-only (import Prisma
// qua checkApiRoleForWorkspace). Client cần KIỂU ⇒ `import type`; cần GIÁ TRỊ ⇒ đọc
// bản SINH RA (auth-contract.generated.md), KHÔNG import file này.

import type { Session, Role } from './auth';
import {
  requireSession,
  requireRole,
  checkApiRole,
  checkApiRoleForWorkspace,
  requireSystem,
  checkSystemApi,
  getSession,
  getEffectiveRole,
  hasWsRole,
  hasAtLeast,
  canWrite,
  canManageUsers,
  canViewAudit,
  canBypassWorkspace,
} from './auth';

export type LockKey = 'authn' | 'ws' | 'role' | 'runtime' | 'deny' | 'ent';
export type MCode = 'M1' | 'M2' | 'M3';

export type ContractEntry = {
  want: string;
  callee: {
    module: string;
    symbol: string;
    signature: string;
    ref: unknown;
  };
  identity: {
    server: 'session-cookie' | 'session-cookie+role-tier' | 'api-key' | 'env-secret' | 'none';
    client: 'none';
  };
  returns: {
    type: string;
    okShape: string;
    failShape: string;
  };
  refuses: Array<{
    when: string;
    status: number;
    error: string;
  }>;
  locks: LockKey[];
  m: { server: MCode; client: MCode };
};

// Session helper types (imported to keep tsc verifying the shape references).
export type _SessionRef = Session;
export type _RoleRef = Role;

export const AUTH_CONTRACTS: readonly ContractEntry[] = [
  // ═══ 6 GATE CƯỠNG CHẾ ═══
  {
    want: 'Cưỡng chế phiên đăng nhập cho RSC page (redirect /login nếu vắng)',
    callee: {
      module: 'src/lib/auth.ts',
      symbol: 'requireSession',
      signature: '() => Promise<Session>',
      ref: requireSession,
    },
    identity: { server: 'session-cookie', client: 'none' },
    returns: {
      type: 'Session',
      okShape: 'Session',
      failShape: 'redirect("/login") · throws never (framework navigation)',
    },
    refuses: [{ when: 'cookie session vắng hoặc jwt invalid', status: 302, error: '/login' }],
    locks: ['authn'],
    m: { server: 'M2', client: 'M3' },
  },
  {
    want: 'Cưỡng chế bậc vai WS tối thiểu cho RSC page (redirect /dashboard nếu không đủ)',
    callee: {
      module: 'src/lib/auth.ts',
      symbol: 'requireRole',
      signature: '(min: Role) => Promise<Session>',
      ref: requireRole,
    },
    identity: { server: 'session-cookie+role-tier', client: 'none' },
    returns: {
      type: 'Session',
      okShape: 'Session (đã pass hasWsRole(session, min))',
      failShape: 'redirect("/login") nếu vắng session · redirect("/dashboard") nếu vai không đủ',
    },
    refuses: [
      { when: 'cookie session vắng', status: 302, error: '/login' },
      { when: 'WS role hiệu dụng < min (SYSTEM bypass)', status: 302, error: '/dashboard' },
    ],
    locks: ['authn', 'ws', 'role'],
    m: { server: 'M2', client: 'M3' },
  },
  {
    want: 'Cưỡng chế bậc vai WS cho API endpoint (401/403 JSON opaque)',
    callee: {
      module: 'src/lib/auth.ts',
      symbol: 'checkApiRole',
      signature: '(min: Role) => Promise<Session | Response>',
      ref: checkApiRole,
    },
    identity: { server: 'session-cookie+role-tier', client: 'none' },
    returns: {
      type: 'Session | Response',
      okShape: 'Session (đã pass hasWsRole)',
      failShape: 'Response 401 {ok:false,error:"unauthorized"} · Response 403 {ok:false,error:"forbidden",need:min}',
    },
    refuses: [
      { when: 'cookie session vắng', status: 401, error: 'unauthorized' },
      { when: 'WS role hiệu dụng < min (SYSTEM bypass)', status: 403, error: 'forbidden' },
    ],
    locks: ['authn', 'ws', 'role'],
    m: { server: 'M2', client: 'M3' },
  },
  {
    want: 'Cưỡng chế bậc vai WS cho API endpoint có wsId TỪ URL param (không phải WS hiệu dụng)',
    callee: {
      module: 'src/lib/auth.ts',
      symbol: 'checkApiRoleForWorkspace',
      signature: '(wsIdFromUrl: number, min: Role) => Promise<Session | Response>',
      ref: checkApiRoleForWorkspace,
    },
    identity: { server: 'session-cookie+role-tier', client: 'none' },
    returns: {
      type: 'Session | Response',
      okShape: 'Session (đã pass Membership.role tại wsIdFromUrl >= min)',
      failShape: 'Response 401 {error:"unauthorized"} · Response 403 {error:"forbidden",need:min}',
    },
    refuses: [
      { when: 'cookie session vắng', status: 401, error: 'unauthorized' },
      { when: 'không có Membership tại wsIdFromUrl hoặc role < min (SYSTEM bypass)', status: 403, error: 'forbidden' },
    ],
    locks: ['authn', 'ws', 'role'],
    m: { server: 'M2', client: 'M3' },
  },
  {
    want: 'Cưỡng chế SYSTEM identity cho RSC page (404 opaque + access-alert probe)',
    callee: {
      module: 'src/lib/auth.ts',
      symbol: 'requireSystem',
      signature: '(label?: string) => Promise<Session>',
      ref: requireSystem,
    },
    identity: { server: 'session-cookie', client: 'none' },
    returns: {
      type: 'Session',
      okShape: 'Session (isSystem=true, elevation window còn hạn)',
      failShape: 'notFound() → Next 404 · trước đó recordProbe cho non-SYSTEM',
    },
    refuses: [
      { when: 'cookie session vắng', status: 302, error: '/login' },
      { when: 'session.isSystem !== true (bao gồm elevation hết hạn)', status: 404, error: 'not-found (opaque · access-alert emitted)' },
    ],
    locks: ['authn', 'role'],
    m: { server: 'M2', client: 'M3' },
  },
  {
    want: 'Cưỡng chế SYSTEM identity cho API endpoint (404 opaque + access-alert probe)',
    callee: {
      module: 'src/lib/auth.ts',
      symbol: 'checkSystemApi',
      signature: '(label?: string) => Promise<Session | Response>',
      ref: checkSystemApi,
    },
    identity: { server: 'session-cookie', client: 'none' },
    returns: {
      type: 'Session | Response',
      okShape: 'Session (isSystem=true)',
      failShape: 'Response 404 {ok:false,error:"not-found"} · recordProbe cho non-SYSTEM logged-in',
    },
    refuses: [
      { when: 'session vắng hoặc !isSystem', status: 404, error: 'not-found (opaque · access-alert emitted nếu logged-in)' },
    ],
    locks: ['authn', 'role'],
    m: { server: 'M2', client: 'M3' },
  },
  // ═══ 3 RESOLVER CACHED ═══
  {
    want: 'Đọc Session từ cookie (không throw · null nếu vắng · dedupe intra-request React.cache)',
    callee: {
      module: 'src/lib/auth.ts',
      symbol: 'getSession',
      signature: '() => Promise<Session | null>',
      ref: getSession,
    },
    identity: { server: 'session-cookie', client: 'none' },
    returns: {
      type: 'Session | null',
      okShape: 'Session (SYSTEM elevation auto-downgrade nếu _elevExp < Date.now())',
      failShape: 'null (cookie vắng hoặc jwtVerify catch)',
    },
    refuses: [{ when: 'cookie vắng hoặc jwt invalid — CẤM throw', status: 200, error: 'null returned (caller quyết định)' }],
    locks: ['authn'],
    m: { server: 'M2', client: 'M3' },
  },
  {
    want: 'Đọc WS role hiệu dụng của session (dedupe intra-request React.cache · nguồn HF-WS-SOURCE)',
    callee: {
      module: 'src/lib/auth.ts',
      symbol: 'getEffectiveRole',
      signature: '(session: Session) => Promise<{ wsId: number | null; wsRole: string | null }>',
      ref: getEffectiveRole,
    },
    identity: { server: 'session-cookie', client: 'none' },
    returns: {
      type: '{ wsId: number | null; wsRole: string | null }',
      okShape: '{ wsId, wsRole } — resolveEffectiveWorkspaceId (system-root lọc cho non-SYSTEM)',
      failShape: '{ wsId: null, wsRole: null } — không có Membership hoặc SYSTEM không active WS',
    },
    refuses: [{ when: 'không có Membership hiệu dụng — CẤM throw', status: 200, error: '{wsId:null,wsRole:null} (caller fail-safe)' }],
    locks: ['authn', 'ws'],
    m: { server: 'M2', client: 'M3' },
  },
  {
    want: 'Kiểm bậc vai WS >= min (SYSTEM bypass · dedupe intra-request React.cache · nguồn getEffectiveRole)',
    callee: {
      module: 'src/lib/auth.ts',
      symbol: 'hasWsRole',
      signature: '(session: Session, min: Role) => Promise<boolean>',
      ref: hasWsRole,
    },
    identity: { server: 'session-cookie+role-tier', client: 'none' },
    returns: {
      type: 'Promise<boolean>',
      okShape: 'true (SYSTEM bypass HOẶC wsRole >= min)',
      failShape: 'false (không có wsRole hoặc wsRole < min)',
    },
    refuses: [{ when: 'không có Membership hoặc role < min (fail-safe)', status: 200, error: 'false returned (caller quyết định gate/filter)' }],
    locks: ['authn', 'ws', 'role'],
    m: { server: 'M2', client: 'M3' },
  },
  // ═══ 5 PURE HELPER (client-safe · wrap role-rank.mjs sidecar) ═══
  {
    want: 'So bậc vai theo thang K11 (STAFF < LEADER < FOUNDER < SYSTEM · pure)',
    callee: {
      module: 'src/lib/auth.ts',
      symbol: 'hasAtLeast',
      signature: '(role: string, min: Role | "SYSTEM") => boolean',
      ref: hasAtLeast,
    },
    identity: { server: 'none', client: 'none' },
    returns: {
      type: 'boolean',
      okShape: 'true (rank(role) >= rank(min))',
      failShape: 'false',
    },
    refuses: [{ when: 'role string không hợp lệ ⇒ rank không tìm được ⇒ false (fail-safe)', status: 200, error: 'false returned' }],
    locks: [],
    m: { server: 'M2', client: 'M2' },
  },
  {
    want: 'Kiểm vai >= STAFF (được ghi dữ liệu · pure)',
    callee: {
      module: 'src/lib/auth.ts',
      symbol: 'canWrite',
      signature: '(role: string) => boolean',
      ref: canWrite,
    },
    identity: { server: 'none', client: 'none' },
    returns: { type: 'boolean', okShape: 'true (STAFF+)', failShape: 'false (< STAFF)' },
    refuses: [{ when: 'role < STAFF', status: 200, error: 'false returned' }],
    locks: [],
    m: { server: 'M2', client: 'M2' },
  },
  {
    want: 'Kiểm vai >= LEADER (quản lý người trong WS · pure)',
    callee: {
      module: 'src/lib/auth.ts',
      symbol: 'canManageUsers',
      signature: '(role: string) => boolean',
      ref: canManageUsers,
    },
    identity: { server: 'none', client: 'none' },
    returns: { type: 'boolean', okShape: 'true (LEADER+)', failShape: 'false (< LEADER)' },
    refuses: [{ when: 'role < LEADER', status: 200, error: 'false returned' }],
    locks: [],
    m: { server: 'M2', client: 'M2' },
  },
  {
    want: 'Kiểm vai >= LEADER (xem audit log · pure)',
    callee: {
      module: 'src/lib/auth.ts',
      symbol: 'canViewAudit',
      signature: '(role: string) => boolean',
      ref: canViewAudit,
    },
    identity: { server: 'none', client: 'none' },
    returns: { type: 'boolean', okShape: 'true (LEADER+)', failShape: 'false (< LEADER)' },
    refuses: [{ when: 'role < LEADER', status: 200, error: 'false returned' }],
    locks: [],
    m: { server: 'M2', client: 'M2' },
  },
  {
    want: 'Kiểm session.isSystem = true (bỏ qua tầng WS · pure · P-D elevation-aware)',
    callee: {
      module: 'src/lib/auth.ts',
      symbol: 'canBypassWorkspace',
      signature: '(session: Pick<Session, "isSystem">) => boolean',
      ref: canBypassWorkspace,
    },
    identity: { server: 'none', client: 'none' },
    returns: { type: 'boolean', okShape: 'true (session.isSystem)', failShape: 'false' },
    refuses: [{ when: 'session.isSystem falsy (elevation hết hạn ⇒ getSession auto-downgrade thành false)', status: 200, error: 'false returned' }],
    locks: [],
    m: { server: 'M2', client: 'M2' },
  },
] as const;

// M1 (V4 test hành vi) nghiệm AUTH_CONTRACTS.length === 14 runtime. Compile-time
// literal-length assert bỏ qua vì type `readonly ContractEntry[]` không narrow length
// tới literal 14 (cần retype thành tuple — phình interface không đáng cho 1 assertion).

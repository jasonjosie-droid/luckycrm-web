'use client';
// §K6-β2b-2 · Permission Console (PC v2) client · hình A′ (D178 · D179 · L36).
//
// 3 BẤT BIẾN BẢO MẬT UI (mệnh đề của khối này):
//   B1 · UI CHỈ RENDER thứ server đã cắt — members/permKeys/cells NGUYÊN VẸN
//        server trả. CẤM tự lọc lại dòng/ô, CẤM dựng ô khoá cho thứ đã cắt.
//        Lý do: hai nguồn sự thật là bệnh (D175/D184). β2a redact + β2b-1
//        resolveViewAs đã đóng lỗ D62/D75 tại SERVER.
//   B2 · Trạng thái nút view-as đọc `viewAsEffective` (server trả), KHÔNG
//        state cục bộ vừa bấm. Lý do: D186 nút phản ánh SỰ THẬT server —
//        LEADER bấm viewAs=SYSTEM ⇒ server hạ về LEADER ⇒ nút phải hiện LEADER.
//   B3 · Cột tầng 1 suy từ `canDelegateToRole` · 0 mảng vai gõ cứng. Thêm
//        bậc vai sau ⇒ bảng tự đúng. Nguồn thang: `ROLES_LADDER` (K11).
//
// KHÔNG CUỘN NGANG (D178·L35 · E17 CẢ HAI MẶT):
//   Yêu cầu là KẾT QUẢ (không thanh cuộn ngang · mọi nhãn đọc trọn vẹn ·
//   không bẻ chữ dọc · không cắt "…"), không CÁCH LÀM. Chọn CSS Grid với
//   `grid-template-columns: minmax(0, 1fr) repeat(N, minmax(72px, 96px))`
//   — cột nhãn co giãn (nhận phần còn lại), cột vai fixed hẹp. Nhãn dài
//   nhất "Total Bonus (khuyến mãi Google)" ~30 char × ~7px = 210px, cột
//   nhãn ≥ 400px ở 1280px viewport ⇒ đọc trọn vẹn. Nhóm 3 cột × 96px = 288px,
//   tổng ≤ 1200px < 1280px ⇒ 0 cuộn ngang. `white-space: nowrap` trên nhãn
//   cho dòng đơn; word-break DEFAULT (không `break-all` ⇒ không bẻ chữ dọc);
//   `text-overflow: clip` (KHÔNG ellipsis — cấm cắt "…"). Lý do bỏ ellipsis:
//   cột nhãn rộng đủ · nếu ai đó thêm quyền tên dài quá ⇒ hiện đầy đủ bằng
//   cách xuống dòng tự nhiên (word wrap), thay vì "…" giấu tên khỏi Leader.
//
// Client-safe imports (đo tại D186 SAMPLE-first · KHÔNG round-trip):
//   - PERMISSION_META + PERMISSIONS_METRICS/TOOLS/FEATURES (registry.ts · 0 I/O)
//   - ROLE_DEFAULT_GRANTS (defaults.ts · 2 import type · runtime-erased)
//   - canDelegateToRole (delegation.mjs · thuần · chỉ dùng ROLE_RANK)
//   - ROLES_LADDER (role-rank.mjs · thang vai NGUỒN · dùng làm thứ tự cột)

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ROLES_LADDER } from '@/lib/role-rank.mjs';
import { canDelegateToRole } from '@/lib/permissions/delegation.mjs';
import { ROLE_DEFAULT_GRANTS } from '@/lib/permissions/defaults';
import {
  PERMISSION_META,
  PERMISSIONS_FEATURES,
  PERMISSIONS_METRICS,
  PERMISSIONS_TOOLS,
} from '@/lib/permissions/registry';

// ─── Types khớp shape server β2b-1 trả (route.ts:245-270) ────────────────
type Role = 'STAFF' | 'LEADER' | 'FOUNDER' | 'SYSTEM';
type Cell = { source: 'default' | 'grant'; grantedBy: number | null };
type Member = {
  userId: number;
  name?: string;
  email?: string;
  role: string; // Membership.role thô (STAFF/LEADER/FOUNDER)
  cells: Record<string, Cell>;
};
type ApiResp = {
  ok: boolean;
  wsId?: number;
  callerRole?: Role;
  viewAsEffective?: Role;
  permKeys?: string[];
  callerGranted?: string[];
  members?: Member[];
  error?: string;
};

// Nhóm 3 quyền — dùng CHÍNH mảng registry (không copy khoá). Token màu chọn
// từ globals.css palette `data-cat-*` (D178 ràng buộc ③ · màu chuẩn LKCRM).
const GROUPS = [
  { title: 'Metrics',  keys: PERMISSIONS_METRICS,  tokenVar: 'var(--chart-series-1)' },
  { title: 'Tools',    keys: PERMISSIONS_TOOLS,    tokenVar: 'var(--chart-series-2)' },
  { title: 'Features', keys: PERMISSIONS_FEATURES, tokenVar: 'var(--chart-series-4)' },
] as const;

// Thứ tự cột tầng 1 · giảm dần bậc (FOUNDER trước, STAFF cuối). Nguồn:
// `ROLES_LADDER = ['FOUNDER', 'LEADER', 'STAFF']` (K11 · role-rank.mjs).
// B3 · CẤM gõ cứng — thêm bậc vai vào ROLES_LADDER ⇒ cột tự nhân lên.
// (SYSTEM là trạng thái, không phải bậc member ⇒ không nằm trong ROLES_LADDER.)

async function fetchApi(viewAs: Role | null): Promise<ApiResp> {
  const qs = viewAs ? `?viewAs=${encodeURIComponent(viewAs)}` : '';
  try {
    const res = await fetch('/api/permissions' + qs, { cache: 'no-store' });
    return await res.json();
  } catch {
    return { ok: false, error: 'network' };
  }
}

export default function PermissionConsoleClient() {
  const [data, setData] = useState<ApiResp | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  // [!] B2 · `pendingViewAs` CHỈ để disable button trong lúc fetch — KHÔNG
  // dùng làm nguồn xác định nút nào active. Nút active đọc `data.viewAsEffective`.
  const [pendingViewAs, setPendingViewAs] = useState<Role | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [pendingCells, setPendingCells] = useState<Set<string>>(new Set());

  // Fetch initial (viewAs=null ⇒ server trả góc mặc định = callerRoleReal).
  const load = useCallback(async (viewAs: Role | null) => {
    setLoading(true);
    setMsg('');
    const resp = await fetchApi(viewAs);
    setLoading(false);
    setPendingViewAs(null);
    if (!resp.ok) {
      setMsg(resp.error || 'load-error');
      return;
    }
    setData(resp);
    // Preserve selectedUserId nếu vẫn còn trong members mới; reset nếu không.
    if (resp.members && selectedUserId != null) {
      const stillIn = resp.members.some((m) => m.userId === selectedUserId);
      if (!stillIn) setSelectedUserId(null);
    }
  }, [selectedUserId]);

  useEffect(() => {
    void load(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleViewAs = useCallback((role: Role) => {
    setPendingViewAs(role);
    void load(role);
  }, [load]);

  // Cột tầng 1 · B3 SUY từ canDelegateToRole (không mảng gõ cứng).
  // ROLES_LADDER = ['FOUNDER', 'LEADER', 'STAFF'] (giảm dần bậc).
  const manageableRoles = useMemo(() => {
    if (!data?.viewAsEffective) return [];
    return ROLES_LADDER.filter((role) =>
      canDelegateToRole(data.viewAsEffective as string, role),
    );
  }, [data?.viewAsEffective]);

  // Nút view-as · bậc THẤP HƠN HOẶC BẰNG callerRole (không nâng · D186).
  // [!] B3 · SUY từ ROLES_LADDER + canDelegateToRole — CẤM mảng vai gõ cứng.
  // Thêm bậc vào ROLES_LADDER ⇒ options tự cập. SYSTEM là TRẠNG THÁI (không
  // nằm trong ROLES_LADDER) ⇒ prepend khi caller===SYSTEM (1 dòng dữ liệu,
  // không phải mảng 3 vai). Server clamp lại nếu client gửi bậc cao hơn —
  // chính là kiểm chứng B2 (nút bấm phản ánh sự thật server).
  const viewAsOptions = useMemo<Role[]>(() => {
    if (!data?.callerRole) return [];
    const caller = data.callerRole;
    const memberRoles = ROLES_LADDER.filter(
      (role) => role === caller || canDelegateToRole(caller, role),
    );
    return caller === 'SYSTEM'
      ? (['SYSTEM', ...memberRoles] as Role[])
      : (memberRoles as Role[]);
  }, [data?.callerRole]);

  // Tầng 2 · người được chọn — B1 · KHÔNG filter lại `data.members`, chỉ
  // tra theo `selectedUserId`. Server đã cắt DÒNG (D75) — client render y hệt.
  const selectedMember = useMemo(() => {
    if (!data?.members || selectedUserId == null) return null;
    return data.members.find((m) => m.userId === selectedUserId) ?? null;
  }, [data?.members, selectedUserId]);

  async function toggleCell(userId: number, permKey: string, currentlyGranted: boolean) {
    const cellId = `${userId}:${permKey}`;
    setPendingCells((s) => new Set(s).add(cellId));
    setMsg('');
    const url = currentlyGranted
      ? `/api/permissions?userId=${userId}&permKey=${encodeURIComponent(permKey)}`
      : '/api/permissions';
    const init: RequestInit = currentlyGranted
      ? { method: 'DELETE' }
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId, permKey }),
        };
    const res = await fetch(url, init).then((r) => r.json()).catch(() => ({ ok: false, error: 'network' }));
    setPendingCells((s) => { const n = new Set(s); n.delete(cellId); return n; });
    if (!res.ok) {
      setMsg('Fail: ' + (res.error || res.reason || 'failed'));
      return;
    }
    // Refetch để đọc lại source/grantedBy từ server (source of truth).
    // KHÔNG optimistic update `cells` — trách nhiệm server quyết source/grantedBy.
    void load(data?.viewAsEffective === data?.callerRole ? null : (data?.viewAsEffective ?? null));
  }

  if (loading && !data) {
    return (
      <div style={{ padding: '1rem' }}>
        <h1 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '0.25rem' }}>
          Permission Console
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>Loading…</p>
      </div>
    );
  }

  if (!data || !data.ok) {
    return (
      <div style={{ padding: '1rem' }}>
        <h1 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '0.25rem' }}>
          Permission Console
        </h1>
        <p style={{ color: 'var(--status-bad-fg)', fontSize: '0.875rem' }}>
          {msg || data?.error || 'unavailable'}
        </p>
      </div>
    );
  }

  const { callerRole, viewAsEffective, permKeys = [], members = [] } = data;
  const visibleKeySet = new Set(permKeys);

  return (
    <div style={{ padding: '1rem', maxWidth: '1200px' }}>
      {/* ─── Header ─────────────────────────────────────────────────── */}
      <h1 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '0.25rem', color: 'var(--text-primary)' }}>
        Permission Console
      </h1>
      <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginBottom: '1rem' }}>
        Vai của bạn: <strong style={{ color: 'var(--text-primary)' }}>{callerRole}</strong>
        {viewAsEffective !== callerRole && (
          <> · đang xem góc: <strong style={{ color: 'var(--link-fg)' }}>{viewAsEffective}</strong></>
        )}
      </p>

      {msg && (
        <div
          role="alert"
          style={{
            padding: '0.5rem 0.75rem',
            marginBottom: '0.75rem',
            background: 'var(--status-bad-bg)',
            color: 'var(--status-bad-fg)',
            borderRadius: '4px',
            fontSize: '0.875rem',
          }}
        >
          {msg}
        </div>
      )}

      {/* ─── View-as bar (B2 · nút đọc viewAsEffective, KHÔNG state cục bộ) ─ */}
      <div
        role="group"
        aria-label="View as role"
        style={{
          display: 'flex',
          gap: '0.375rem',
          flexWrap: 'wrap',
          marginBottom: '1.25rem',
        }}
      >
        <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', alignSelf: 'center', marginRight: '0.25rem' }}>
          Xem góc:
        </span>
        {viewAsOptions.map((role) => {
          // [!] B2 · active = so với viewAsEffective server trả · KHÔNG state
          // cục bộ (pendingViewAs chỉ dùng disable trong lúc fetch).
          const active = viewAsEffective === role;
          const pending = pendingViewAs === role;
          return (
            <button
              key={role}
              type="button"
              disabled={pending || loading}
              onClick={() => handleViewAs(role)}
              style={{
                padding: '0.375rem 0.75rem',
                fontSize: '0.75rem',
                fontWeight: active ? 600 : 400,
                background: active ? 'var(--nav-active-bg)' : 'var(--surface-panel)',
                color: active ? 'var(--nav-active-fg)' : 'var(--text-primary)',
                border: `1px solid ${active ? 'var(--nav-active-fg)' : 'var(--border-strong)'}`,
                borderRadius: '4px',
                cursor: pending ? 'wait' : 'pointer',
                opacity: pending ? 0.6 : 1,
                whiteSpace: 'nowrap',
              }}
            >
              As {role}
            </button>
          );
        })}
      </div>

      {/* ─── Tầng 1 · Bảng vai (xem · KHÔNG tick) ─────────────────── */}
      <section
        aria-labelledby="tier1-heading"
        style={{
          background: 'var(--surface-panel)',
          border: '1px solid var(--border-decorative)',
          borderRadius: '6px',
          padding: '1rem',
          marginBottom: '1.5rem',
          boxShadow: 'var(--shadow-panel)',
        }}
      >
        <h2
          id="tier1-heading"
          style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '0.75rem', color: 'var(--text-primary)' }}
        >
          Tầng 1 · Bảng so sánh vai
        </h2>
        <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
          Xem 21 quyền × bậc bạn quản được ({manageableRoles.length}
          {manageableRoles.length === 1 ? ' bậc' : ' bậc'}). Chỉ xem, không tick.
        </p>
        <Tier1Grid manageableRoles={manageableRoles} />
      </section>

      {/* ─── Tầng 2 · Panel per-người ───────────────────────────── */}
      <section
        aria-labelledby="tier2-heading"
        style={{
          background: 'var(--surface-panel)',
          border: '1px solid var(--border-decorative)',
          borderRadius: '6px',
          padding: '1rem',
          boxShadow: 'var(--shadow-panel)',
        }}
      >
        <h2
          id="tier2-heading"
          style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '0.75rem', color: 'var(--text-primary)' }}
        >
          Tầng 2 · Panel người
        </h2>
        <MemberSelector
          members={members}
          selectedUserId={selectedUserId}
          onSelect={setSelectedUserId}
        />
        {selectedMember && (
          <MemberPermissions
            member={selectedMember}
            visibleKeySet={visibleKeySet}
            pendingCells={pendingCells}
            onToggle={toggleCell}
          />
        )}
        {!selectedMember && (
          <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginTop: '0.5rem' }}>
            Chọn người ở trên để xem/chỉnh quyền.
          </p>
        )}
      </section>
    </div>
  );
}

// ─── Tầng 1 · bảng vai (grid · KHÔNG cuộn ngang) ────────────────────────
function Tier1Grid({ manageableRoles }: { manageableRoles: readonly string[] }) {
  if (manageableRoles.length === 0) {
    return (
      <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
        Vai hiện tại không quản bậc nào (bạn là STAFF hoặc góc xem không hợp lệ).
      </p>
    );
  }

  // Grid template: cột nhãn co giãn (minmax 0 1fr) + N cột vai fixed hẹp.
  // 96px/cột × 3 = 288px; nhãn nhận phần còn lại (≥ 400px ở 1280px viewport).
  const gridCols = `minmax(0, 1fr) repeat(${manageableRoles.length}, minmax(72px, 96px))`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      {/* Header row */}
      <div
        role="row"
        style={{
          display: 'grid',
          gridTemplateColumns: gridCols,
          gap: '0.5rem',
          padding: '0.5rem 0',
          borderBottom: '2px solid var(--border-strong)',
          fontSize: '0.75rem',
          fontWeight: 600,
          color: 'var(--text-secondary)',
        }}
      >
        <div>Quyền</div>
        {manageableRoles.map((role) => (
          <div key={role} style={{ textAlign: 'center' }}>{role}</div>
        ))}
      </div>

      {/* Body: 3 groups × N perms each */}
      {GROUPS.map((group) => (
        <div key={group.title} style={{ display: 'flex', flexDirection: 'column', gap: '0.125rem' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.25rem 0',
              marginTop: '0.25rem',
            }}
          >
            <span
              style={{
                display: 'inline-block',
                width: '10px',
                height: '10px',
                borderRadius: '50%',
                background: group.tokenVar,
              }}
              aria-hidden="true"
            />
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-primary)' }}>
              {group.title} ({group.keys.length})
            </span>
          </div>
          {group.keys.map((permKey) => {
            const meta = PERMISSION_META[permKey];
            return (
              <div
                key={permKey}
                role="row"
                style={{
                  display: 'grid',
                  gridTemplateColumns: gridCols,
                  gap: '0.5rem',
                  padding: '0.375rem 0.5rem',
                  borderBottom: '1px solid var(--border-subtle)',
                  fontSize: '0.813rem',
                  color: 'var(--text-primary)',
                  alignItems: 'center',
                }}
              >
                {/* KHÔNG ellipsis · KHÔNG bẻ chữ dọc: white-space normal, word-break default */}
                <div style={{ minWidth: 0 }}>{meta?.label ?? permKey}</div>
                {manageableRoles.map((role) => {
                  // Nguồn ô tick: ROLE_DEFAULT_GRANTS (defaults.ts · seed theo vai).
                  const defaults = ROLE_DEFAULT_GRANTS[role as keyof typeof ROLE_DEFAULT_GRANTS] || [];
                  const has = defaults.includes(permKey);
                  return (
                    <div
                      key={role}
                      style={{ display: 'flex', justifyContent: 'center' }}
                      aria-label={has ? `${role} có ${permKey} theo mặc định` : `${role} không có ${permKey}`}
                    >
                      {/* Chấm CSS thay Unicode filled/empty circle (icons.tsx ban range 25A0-25FF · IA/N6 test). */}
                      <span
                        aria-hidden="true"
                        style={{
                          display: 'inline-block',
                          width: '10px',
                          height: '10px',
                          borderRadius: '50%',
                          background: has ? 'var(--status-good-border)' : 'transparent',
                          border: `1px solid ${has ? 'var(--status-good-border)' : 'var(--border-strong)'}`,
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// ─── Tầng 2 · Member selector ──────────────────────────────────────────
function MemberSelector({
  members,
  selectedUserId,
  onSelect,
}: {
  members: Member[];
  selectedUserId: number | null;
  onSelect: (id: number | null) => void;
}) {
  if (members.length === 0) {
    return (
      <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
        Không có thành viên nào ở bậc bạn quản được.
      </p>
    );
  }

  return (
    <div style={{ marginBottom: '0.75rem' }}>
      <label
        htmlFor="member-select"
        style={{
          display: 'block',
          fontSize: '0.75rem',
          color: 'var(--text-secondary)',
          marginBottom: '0.25rem',
        }}
      >
        Chọn người ({members.length}):
      </label>
      <select
        id="member-select"
        value={selectedUserId ?? ''}
        onChange={(e) => onSelect(e.target.value ? Number(e.target.value) : null)}
        style={{
          padding: '0.375rem 0.5rem',
          fontSize: '0.875rem',
          background: 'var(--surface-panel)',
          color: 'var(--text-primary)',
          border: '1px solid var(--border-input)',
          borderRadius: '4px',
          minWidth: '260px',
          maxWidth: '100%',
        }}
      >
        <option value="">— chưa chọn —</option>
        {members.map((m) => (
          <option key={m.userId} value={m.userId}>
            {(m.name || m.email || `#${m.userId}`)} · {m.role}
          </option>
        ))}
      </select>
    </div>
  );
}

// ─── Tầng 2 · Ma trận per-người ────────────────────────────────────────
function MemberPermissions({
  member,
  visibleKeySet,
  pendingCells,
  onToggle,
}: {
  member: Member;
  visibleKeySet: Set<string>;
  pendingCells: Set<string>;
  onToggle: (userId: number, permKey: string, currentlyGranted: boolean) => Promise<void> | void;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '0.75rem' }}>
      <div style={{ fontSize: '0.875rem', color: 'var(--text-primary)' }}>
        <strong>{member.name || member.email || `#${member.userId}`}</strong>{' '}
        <span style={{ color: 'var(--text-secondary)' }}>· vai {member.role}</span>
      </div>
      {GROUPS.map((group) => {
        // B1 · CHỈ hiển thị khoá có trong visibleKeySet (server-trả permKeys) —
        // ô ngoài thẩm quyền KHÔNG render (D62 ẨN · CẤM khoá + tooltip).
        const groupVisible = group.keys.filter((k) => visibleKeySet.has(k));
        if (groupVisible.length === 0) return null;
        return (
          <div key={group.title}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.25rem 0',
                marginBottom: '0.25rem',
              }}
            >
              <span
                style={{
                  display: 'inline-block',
                  width: '10px',
                  height: '10px',
                  borderRadius: '50%',
                  background: group.tokenVar,
                }}
                aria-hidden="true"
              />
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                {group.title}
              </span>
            </div>
            {groupVisible.map((permKey) => {
              const meta = PERMISSION_META[permKey];
              const cell = member.cells[permKey];
              const isOn = cell != null;
              const cellId = `${member.userId}:${permKey}`;
              const pending = pendingCells.has(cellId);
              const sourceLabel = cell?.source === 'default'
                ? 'mặc định theo vai'
                : cell?.source === 'grant'
                  ? cell.grantedBy != null ? `cấp bởi #${cell.grantedBy}` : 'cấp tay'
                  : '';
              return (
                <div
                  key={permKey}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(0, 1fr) minmax(120px, 180px) minmax(120px, 200px)',
                    gap: '0.5rem',
                    alignItems: 'center',
                    padding: '0.375rem 0.5rem',
                    borderBottom: '1px solid var(--border-subtle)',
                    fontSize: '0.813rem',
                  }}
                >
                  <div style={{ minWidth: 0, color: 'var(--text-primary)' }}>{meta?.label ?? permKey}</div>
                  <div>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => onToggle(member.userId, permKey, isOn)}
                      style={{
                        padding: '0.25rem 0.625rem',
                        fontSize: '0.75rem',
                        fontWeight: 500,
                        background: isOn ? 'var(--badge-good-bg)' : 'var(--surface-raised)',
                        color: isOn ? 'var(--text-on-solid)' : 'var(--text-primary)',
                        border: `1px solid ${isOn ? 'var(--status-good-border)' : 'var(--border-strong)'}`,
                        borderRadius: '4px',
                        cursor: pending ? 'wait' : 'pointer',
                        opacity: pending ? 0.6 : 1,
                        minWidth: '72px',
                      }}
                      aria-pressed={isOn}
                    >
                      {isOn ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  <div style={{ fontSize: '0.688rem', color: 'var(--text-secondary)' }}>
                    {sourceLabel}
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

// K1a-NAV6 (2026-08-29 · D291·D302·D297·D301·D307) — STUB `/management` route.
//
// Ranh giới K1a vs K3c wave-3:
//   K1a: thêm nav entry `/management` (Activity Log) vào section Team với
//        `founderOnly: true` TẠM (§K1a §5-B MASTER phán γ). Route stub này
//        đảm bảo FOUNDER click không 404 (SCN-02 hình 4 — cửa không caller).
//   K3c: hoàn thiện — bảng nhật ký realtime, digest Telegram 13:00, permKey
//        `activity_log`, wire gate 2-layer (giống Tools) qua PC v2.
//
// Gate hiện tại (K1a):
//   · nav ẨN cho STAFF/LEADER (founderOnly TẠM, D067 + D044·D183 chưa cấp permKey)
//   · server route đây kiểm requireSession + hasAtLeastRank(role, 'FOUNDER')
//     — LEADER cố deep-link vào ⇒ 403 (không 200 rỗng, không 404).
//
// K3c V6 (§C3 PHASE4_REVIEW): mở trang cũng ghi audit — chưa hook ở stub
// (K3c wave-3 activity model chưa land tại K1a wave-1).

import { requireSession } from '@/lib/auth';
import { hasAtLeastRank } from '@/lib/role-rank.mjs';
import { resolveActiveWorkspace } from '@/lib/workspace';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function ManagementPage() {
  const session = await requireSession();
  const workspace = await resolveActiveWorkspace(session);
  const effectiveRole = workspace?.role ?? (session.isSystem ? 'SYSTEM' : session.role);
  // K1a gate: FOUNDER+ only (khớp cờ `founderOnly` trên nav entry). K3c upgrade
  // sang gate 2-layer với permKey `activity_log`.
  if (!session.isSystem && !hasAtLeastRank(effectiveRole, 'FOUNDER')) {
    redirect('/dashboard');
  }
  return (
    <div className="gag-management-stub" style={{ padding: '24px', maxWidth: '640px' }}>
      <h1 style={{ fontSize: '20px', marginBottom: '12px' }}>Nhật ký hoạt động</h1>
      <p style={{ color: 'var(--gag-text-muted, #666)', lineHeight: 1.6 }}>
        Trang này hiển thị các sự kiện làm việc của đội (chốt sổ, dòng tiền, offer, export, login/logout).
        Phần triển khai đầy đủ (bảng realtime, filter, digest Telegram, quyền tick per-user) sẽ do khối
        K3c-ACT-UI (wave 3) hoàn thiện — hiện đang chờ hạ tầng ActivityEvent + permKey <code>activity_log</code>.
      </p>
    </div>
  );
}

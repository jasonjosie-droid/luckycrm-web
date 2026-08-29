// K3c-ACT-UI (2026-08-29 · D297·D301·D307·D308·D067·D073) — /management V1.
//
// Gate 2 lớp (Lối B nav qua overrideByPermKey ở nav-data.ts):
//   SYSTEM bypass · FOUNDER+ pass · LEADER pass NẾU hasPermission(activity_log)
//   · STAFF từ chối (redirect /dashboard · KHÔNG probe error để tránh drift với
//   audit tripwire — audit ghi qua audit() ở lớp emit riêng).
//
// Nội dung 3 sub-section (V2/V3/V5):
//   [1] Activity table realtime — SSE reuse (src/lib/sse.ts · src/app/api/
//       events/stream/route.ts · useEventStream) via ActivityLogView client
//   [2] Filters (Staff × date range) — URL query state deeplinkable
//   [3] Digest config Telegram — FOUNDER only edit · CRUD kind='ACTIVITY_DIGEST'
//
// V6 (§C3 PHASE4 · RULE-3): xem trang cũng ghi audit
// (`activity_log_viewed`) qua audit() sẵn có · KHÔNG dual-write vào
// ActivityEvent (GLOSSARY §3 · D308 GUARD c hai sổ hai vai).

import { requireSession } from '@/lib/auth';
import { canReadActivityLog, canEditActivityDigest } from '@/lib/rbac-gate';
import { resolveActiveWorkspace } from '@/lib/workspace';
import { audit } from '@/lib/audit';
import { redirect } from 'next/navigation';
import ActivityLogView from '@/components/management/ActivityLogView';
import DigestConfigPanel from '@/components/management/DigestConfigPanel';

export const dynamic = 'force-dynamic';

export default async function ManagementPage({
  searchParams,
}: {
  searchParams?: Promise<{ staff?: string; from?: string; to?: string }>;
}) {
  const session = await requireSession();
  const workspace = await resolveActiveWorkspace(session);
  // Gate 2 lớp · Lối B via canReadActivityLog helper (rbac-gate · K6-α M5 khuôn
  // RULE-3 · 0 inline `isSystem||hasAtLeast(LEADER)` — helper thân giữ toàn bộ
  // logic FOUNDER-or-(LEADER+permKey), call-site chỉ hỏi "làm được không").
  const canRead = await canReadActivityLog(session);
  if (!canRead) {
    redirect('/dashboard');
  }
  const canEditDigest = await canEditActivityDigest(session);
  // V6 · §C3 PHASE4 · xem-nhật-ký ghi audit (RULE-3 · KHÔNG ghi ActivityEvent
  // vì đây là sự kiện QUẢN TRỊ hạ tầng, không phải sự kiện CÔNG VIỆC — hai sổ
  // hai vai per GLOSSARY §3 · D308 GUARD c).
  await audit(session, {
    action: 'activity_log_viewed',
    target: '/management',
    meta: { workspaceId: workspace?.id ?? null },
  });
  const sp = (await searchParams) ?? {};
  const staffFilter = sp.staff ?? '';
  const fromFilter = sp.from ?? '';
  const toFilter = sp.to ?? '';
  return (
    <div className="gag-management" style={{ padding: '24px', maxWidth: '1280px' }}>
      <header style={{ marginBottom: '20px' }}>
        <h1 style={{ fontSize: '20px', marginBottom: '4px' }}>Nhật ký hoạt động</h1>
        <p style={{ color: 'var(--gag-text-muted, #666)', margin: 0 }}>
          Bảng sự kiện làm việc của đội — realtime, giữ 90 ngày (D307).
        </p>
      </header>
      <section aria-label="Activity table" style={{ marginBottom: '32px' }}>
        <ActivityLogView
          initialStaffFilter={staffFilter}
          initialFromFilter={fromFilter}
          initialToFilter={toFilter}
        />
      </section>
      <section aria-label="Digest config" style={{ marginBottom: '16px' }}>
        <DigestConfigPanel canEdit={canEditDigest} />
      </section>
    </div>
  );
}

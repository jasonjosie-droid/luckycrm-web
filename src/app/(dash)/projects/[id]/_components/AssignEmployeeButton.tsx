'use client';

// IA/N1b-4 (2026-08-14) · Giao offer cho nhân viên — mở cổng dữ liệu N3.
//
// Client component thuần: select "— (không gán)" + list employees do server
// nạp 1 lần rồi truyền qua PROPS. Không tự query.
//
// PATCH `/api/offers/${offerId}` với `{ assignedEmployeeId: v==='' ? null : Number(v) }`.
// Cho phép gỡ gán (gửi `null`) — khớp API N1a route.ts:100-118.
//
// Gate ở CALL-SITE: `canManageOffer && <AssignEmployeeButton…>` (KHÔNG
// `showMoney` — feedback-role-borrowing-antipattern R3).

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

export type EmployeeOption = { id: number; name: string };

export function AssignEmployeeButton({
  offerId,
  currentEmployeeId,
  currentEmployeeName: _currentEmployeeName,
  employees,
  label,
}: {
  offerId: number;
  currentEmployeeId: number | null;
  currentEmployeeName?: string | null;
  employees: EmployeeOption[];
  label?: string;
}) {
  void _currentEmployeeName;
  const router = useRouter();
  const [value, setValue] = useState<string>(
    currentEmployeeId == null ? '' : String(currentEmployeeId),
  );
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [, startTransition] = useTransition();

  async function onChange(next: string) {
    const prev = value;
    setValue(next);
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/offers/${offerId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assignedEmployeeId: next === '' ? null : Number(next),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        setMsg({ text: json.message || json.error || `HTTP ${res.status}`, ok: false });
        setValue(prev);
        return;
      }
      setMsg({ text: 'Đã lưu', ok: true });
      startTransition(() => router.refresh());
    } catch (err) {
      setMsg({ text: (err as Error).message, ok: false });
      setValue(prev);
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex items-center gap-1.5">
      {label && <span className="text-xs text-secondary">{label}</span>}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={busy}
        aria-label={`Giao offer #${offerId} cho nhân viên`}
        className="lp-input"
        style={{ padding: '2px 8px', fontSize: 11, minWidth: 140 }}
      >
        <option value="">— (không gán)</option>
        {employees.map((e) => (
          <option key={e.id} value={e.id}>{e.name}</option>
        ))}
      </select>
      {msg && (
        <span
          className="text-xs"
          style={{ color: msg.ok ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}
        >
          {msg.text}
        </span>
      )}
    </span>
  );
}

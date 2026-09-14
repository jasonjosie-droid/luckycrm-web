'use client';

// IA/N1b-4 (2026-08-14) · Giao offer cho nhân viên — mở cổng dữ liệu N3.
//
// K-AOD-β (2026-09-14 · D398 §STAFF · D148 THỪA KẾ) — added `mode` prop:
//   · 'select'      · legacy dropdown (default · consumer: AdsTab per-ref
//                     assign flow). Preserved verbatim to hold ia-n1b2-detail
//                     assertions and δ's coming AdsTab restyle.
//   · 'assign-one'  · quiet violet pill "Giao offer" that PATCHes
//                     assignedEmployeeId=<targetEmployeeId> in one click (no
//                     dropdown). Consumer: STAFF panel rows in
//                     OfferCockpitView (spec:327 · title="Giao offer cho
//                     <name>").
// Both modes reuse the exact PATCH `/api/offers/${offerId}` contract
// `{ assignedEmployeeId }` — L-01 hợp đồng dữ liệu / endpoint không đổi.
//
// Client component thuần: no self query · caller feeds prop data.
// Gate ở CALL-SITE: `canManageOffer && …` (KHÔNG `showMoney` — R3).

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

export type EmployeeOption = { id: number; name: string };

export type AssignEmployeeButtonProps =
  | {
      mode?: 'select';
      offerId: number;
      currentEmployeeId: number | null;
      currentEmployeeName?: string | null;
      employees: EmployeeOption[];
      label?: string;
      // Not used in select mode — declared for one-shape prop-type only.
      targetEmployeeId?: never;
      targetName?: never;
    }
  | {
      mode: 'assign-one';
      offerId: number;
      targetEmployeeId: number;
      targetName: string;
      // select-mode-only props ignored in assign-one.
      currentEmployeeId?: never;
      currentEmployeeName?: never;
      employees?: never;
      label?: never;
    };

export function AssignEmployeeButton(props: AssignEmployeeButtonProps) {
  if (props.mode === 'assign-one') return <AssignOneVariant offerId={props.offerId} targetEmployeeId={props.targetEmployeeId} targetName={props.targetName} />;
  return <SelectVariant
    offerId={props.offerId}
    currentEmployeeId={props.currentEmployeeId}
    currentEmployeeName={props.currentEmployeeName}
    employees={props.employees}
    label={props.label}
  />;
}

function SelectVariant({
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
  const [value, setValue] = useState<string>(currentEmployeeId == null ? '' : String(currentEmployeeId));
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

function AssignOneVariant({
  offerId,
  targetEmployeeId,
  targetName,
}: {
  offerId: number;
  targetEmployeeId: number;
  targetName: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [, startTransition] = useTransition();
  async function submit() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/offers/${offerId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignedEmployeeId: targetEmployeeId }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        setMsg({ text: json.message || json.error || `HTTP ${res.status}`, ok: false });
        return;
      }
      setMsg({ text: 'Đã lưu', ok: true });
      startTransition(() => router.refresh());
    } catch (err) {
      setMsg({ text: (err as Error).message, ok: false });
    } finally {
      setBusy(false);
    }
  }
  return (
    <span className="aod-staff__action">
      <button
        type="button"
        className="aod-btn-quiet aod-btn-quiet--violet"
        disabled={busy}
        onClick={submit}
        title={`Giao offer cho ${targetName}`}
        aria-label={`Giao offer cho ${targetName}`}
      >
        <span className="aod-btn-quiet__icon" aria-hidden="true">assignment_ind</span>
        Giao offer
      </button>
      {msg && (
        <span className={`aod-staff__msg${msg.ok === false ? ' aod-staff__msg--bad' : ''}`}>{msg.text}</span>
      )}
    </span>
  );
}

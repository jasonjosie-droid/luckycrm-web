'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

type AttendanceRow = {
  id: number; employeeId: number; date: string;
  checkInAt: string | Date | null; checkOutAt: string | Date | null;
  hoursWorked: number; status: string; note: string | null;
  employee?: { name: string };
};
type Employee = { id: number; name: string };

const STATUS = ['PRESENT', 'LATE', 'ABSENT', 'HALF_DAY', 'LEAVE', 'HOLIDAY'];

const STATUS_LABEL: Record<string, string> = {
  PRESENT: 'Có mặt', LATE: 'Đi trễ', ABSENT: 'Vắng', HALF_DAY: 'Nửa ngày', LEAVE: 'Nghỉ phép', HOLIDAY: 'Nghỉ lễ',
};

function statusColor(s: string) {
  if (s === 'PRESENT') return 'var(--badge-good-bg)';
  if (s === 'LATE' || s === 'HALF_DAY') return 'var(--text-primary)';
  if (s === 'ABSENT') return 'var(--badge-bad-bg)';
  return 'var(--text-secondary)';
}

function fmtTime(d: string | Date | null) {
  if (!d) return '—';
  return new Date(d).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

export default function AttendanceClient({
  myToday, records, employees, isManager, canCheckIn, month, sp,
}: {
  myToday: AttendanceRow | null;
  records: AttendanceRow[]; employees: Employee[]; isManager: boolean;
  canCheckIn: boolean; month: string; sp: { month?: string; employee?: string };
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [form, setForm] = useState({ employeeId: '', date: '', status: 'PRESENT', hoursWorked: '8' });

  async function check(action: 'checkin' | 'checkout') {
    setBusy(true);
    const res = await fetch(`/api/attendance/${action}`, { method: 'POST' });
    const json = await res.json();
    setBusy(false);
    if (res.ok) { setMsg({ text: action === 'checkin' ? 'Đã check-in' : 'Đã check-out', ok: true }); router.refresh(); }
    else setMsg({ text: json.error || 'Lỗi', ok: false });
  }

  async function manual() {
    if (!form.employeeId || !form.date) { setMsg({ text: 'Thiếu employee/date', ok: false }); return; }
    const res = await fetch('/api/attendance', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        employeeId: Number(form.employeeId), date: form.date,
        status: form.status, hoursWorked: Number(form.hoursWorked) || 0,
      }),
    });
    const json = await res.json();
    if (res.ok) { setMsg({ text: 'Đã lưu', ok: true }); router.refresh(); }
    else setMsg({ text: json.error || 'Lỗi', ok: false });
  }

  async function updateStatus(r: AttendanceRow, status: string) {
    const res = await fetch(`/api/attendance/${r.id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) router.refresh();
  }

  async function del(r: AttendanceRow) {
    if (!confirm(`Xoá record ${r.date} của ${r.employee?.name ?? '?'}?`)) return;
    await fetch(`/api/attendance/${r.id}`, { method: 'DELETE' });
    router.refresh();
  }

  const today = new Date().toISOString().slice(0, 10);
  const stillIn = myToday?.checkInAt && !myToday?.checkOutAt;

  const summary = records.reduce((s, r) => {
    s.totalHours += r.hoursWorked || 0;
    s[r.status] = (s[r.status] || 0) + 1;
    return s;
  }, { totalHours: 0 } as Record<string, number> & { totalHours: number });

  return (
    <>
      {canCheckIn && (
        <div className="card p-5 mb-4">
          <div className="flex items-center gap-6">
            <div>
              <div className="muted text-xs uppercase tracking-wide">Hôm nay · {today}</div>
              <div className="text-base font-semibold mt-1">
                {!myToday?.checkInAt && <span className="muted">Chưa check-in</span>}
                {myToday?.checkInAt && !myToday?.checkOutAt && (
                  <span style={{ color: 'var(--data-pos)' }}>Đã check-in lúc {fmtTime(myToday.checkInAt)}</span>
                )}
                {myToday?.checkInAt && myToday?.checkOutAt && (
                  <span style={{ color: 'var(--data-pos)' }}>Đã check-out · {myToday.hoursWorked}h</span>
                )}
              </div>
            </div>
            <div className="flex-1" />
            {!myToday?.checkInAt && (
              <button className="lp-btn lp-btn-primary" style={{ height: 44, padding: '0 24px', fontSize: 14 }} onClick={() => check('checkin')} disabled={busy}>Check-in</button>
            )}
            {stillIn && (
              <button className="lp-btn lp-btn-primary" style={{ height: 44, padding: '0 24px', fontSize: 14 }} onClick={() => check('checkout')} disabled={busy}>Check-out</button>
            )}
            {msg && <span className="text-xs" style={{ color: msg.ok ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{msg.text}</span>}
          </div>
        </div>
      )}

      <div className="grid grid-cols-6 gap-2 mb-4">
        <div className="card px-3 py-3 text-center">
          <div className="text-2xl font-semibold font-mono">{summary.totalHours.toFixed(1)}</div>
          <div className="text-xs muted">Tổng giờ tháng</div>
        </div>
        {STATUS.map((s) => (
          <div key={s} className="card px-3 py-3 text-center">
            <div className="text-2xl font-semibold font-mono" style={{ color: statusColor(s) }}>{summary[s] || 0}</div>
            <div className="text-xs muted">{STATUS_LABEL[s] ?? s}</div>
          </div>
        ))}
      </div>

      <form method="GET" className="card p-3 mb-4 flex gap-2 items-center">
        <span className="text-xs muted">Month:</span>
        <input className="lp-input" name="month" defaultValue={month} pattern="\d{4}-\d{2}" style={{ width: 120 }} />
        {isManager && (
          <select name="employee" defaultValue={sp.employee || ''} className="lp-input" style={{ width: 200 }}>
            <option value="">All employees</option>
            {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        )}
        <button className="lp-btn lp-btn-primary">Xem</button>
      </form>

      {isManager && (
        <div className="card p-4 mb-4">
          <h2 className="font-semibold mb-2 text-sm">Thêm/sửa record thủ công</h2>
          <div className="grid grid-cols-5 gap-2">
            <select className="lp-input" value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })}>
              <option value="">Employee…</option>
              {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
            <input className="lp-input" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            <select className="lp-input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              {STATUS.map((s) => <option key={s} value={s}>{STATUS_LABEL[s] ?? s}</option>)}
            </select>
            <input className="lp-input" type="number" step="0.25" placeholder="Hours" value={form.hoursWorked} onChange={(e) => setForm({ ...form, hoursWorked: e.target.value })} />
            <button className="lp-btn lp-btn-primary" onClick={manual}>Lưu</button>
          </div>
        </div>
      )}

      <div className="card overflow-hidden">
        <table className="lp-table hidden md:table">
          <thead><tr><th>Date</th><th>Employee</th><th>Status</th><th>Check-in</th><th>Check-out</th><th>Hours</th><th>Note</th>{isManager && <th>Actions</th>}</tr></thead>
          <tbody>
            {records.map((r) => (
              <tr key={r.id}>
                <td className="font-mono text-xs">{r.date}</td>
                <td>{r.employee?.name ?? '?'}</td>
                <td>
                  {isManager ? (
                    <select className="lp-input" style={{ height: 28, padding: '0 6px', fontSize: 12, color: statusColor(r.status), fontWeight: 600 }}
                      value={r.status} onChange={(e) => updateStatus(r, e.target.value)}>
                      {STATUS.map((s) => <option key={s} value={s}>{STATUS_LABEL[s] ?? s}</option>)}
                    </select>
                  ) : <span style={{ color: statusColor(r.status), fontWeight: 600 }}>{STATUS_LABEL[r.status] ?? r.status}</span>}
                </td>
                <td className="text-xs font-mono">{fmtTime(r.checkInAt)}</td>
                <td className="text-xs font-mono">{fmtTime(r.checkOutAt)}</td>
                <td className="font-mono">{r.hoursWorked.toFixed(2)}</td>
                <td className="text-xs muted">{r.note || '—'}</td>
                {isManager && <td><button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 11, color: 'var(--data-neg)' }} onClick={() => del(r)}>Xoá</button></td>}
              </tr>
            ))}
            {records.length === 0 && <tr><td colSpan={isManager ? 8 : 7} className="text-center muted py-8">Không có record.</td></tr>}
          </tbody>
        </table>
        <ul className="lp-mobile-card-list md:hidden">
          {records.map((r) => (
            <li key={r.id} className="lp-mobile-card">
              <div className="lp-mobile-card-header">
                <span className="font-mono text-xs">{r.date}</span>
                {isManager ? (
                  <select className="lp-input" style={{ height: 28, padding: '0 6px', fontSize: 12, color: statusColor(r.status), fontWeight: 600 }}
                    value={r.status} onChange={(e) => updateStatus(r, e.target.value)}>
                    {STATUS.map((s) => <option key={s} value={s}>{STATUS_LABEL[s] ?? s}</option>)}
                  </select>
                ) : <span style={{ color: statusColor(r.status), fontWeight: 600 }}>{STATUS_LABEL[r.status] ?? r.status}</span>}
              </div>
              <div className="lp-mobile-card-row">
                <span className="lp-mobile-card-label">Employee</span>
                <span className="lp-mobile-card-value">{r.employee?.name ?? '?'}</span>
              </div>
              <div className="lp-mobile-card-row">
                <span className="lp-mobile-card-label">Check-in / out</span>
                <span className="lp-mobile-card-value text-xs font-mono">{fmtTime(r.checkInAt)} / {fmtTime(r.checkOutAt)}</span>
              </div>
              <div className="lp-mobile-card-row">
                <span className="lp-mobile-card-label">Hours</span>
                <span className="lp-mobile-card-value font-mono">{r.hoursWorked.toFixed(2)}</span>
              </div>
              {r.note ? (
                <div className="lp-mobile-card-row">
                  <span className="lp-mobile-card-label">Note</span>
                  <span className="lp-mobile-card-value text-xs muted">{r.note}</span>
                </div>
              ) : null}
              {isManager && (
                <div className="lp-mobile-card-footer">
                  <button className="lp-btn" style={{ height: 32, padding: '0 12px', fontSize: 12, color: 'var(--data-neg)' }} onClick={() => del(r)}>Xoá</button>
                </div>
              )}
            </li>
          ))}
          {records.length === 0 && <li className="lp-mobile-card muted text-center py-8">Không có record.</li>}
        </ul>
      </div>
    </>
  );
}

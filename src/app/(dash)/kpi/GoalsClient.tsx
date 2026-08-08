'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

type Employee = { id: number; name: string };
type Goal = { id: number; employeeId: number; period: string; type: string; targetValue: number; unit: string | null; employee: { name: string } };

const TYPES = ['SPEND', 'CLICKS', 'CTR', 'TASKS'];

export default function GoalsClient({ employees, period }: { employees: Employee[]; period: string }) {
  const router = useRouter();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [form, setForm] = useState({ employeeId: '', type: 'SPEND', targetValue: '', unit: '' });
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);

  useEffect(() => {
    fetch(`/api/goals?period=${period}`).then((r) => r.json()).then((j) => setGoals(j.items || []));
  }, [period]);

  async function save() {
    if (!form.employeeId || !form.targetValue) { setMsg({ text: 'Thiếu employee/target', ok: false }); return; }
    const res = await fetch('/api/goals', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        employeeId: Number(form.employeeId), period, type: form.type,
        targetValue: Number(form.targetValue), unit: form.unit || null,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setMsg({ text: 'Đã lưu', ok: true });
      setForm({ employeeId: '', type: 'SPEND', targetValue: '', unit: '' });
      fetch(`/api/goals?period=${period}`).then((r) => r.json()).then((j) => setGoals(j.items || []));
      router.refresh();
    } else setMsg({ text: json.error || 'Lỗi', ok: false });
  }

  async function del(id: number) {
    if (!confirm('Xoá goal?')) return;
    const res = await fetch(`/api/goals/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setGoals(goals.filter((g) => g.id !== id));
      router.refresh();
    }
  }

  return (
    <div className="card p-5">
      <h2 className="font-semibold mb-1">Manager Goals · {period}</h2>
      <p className="muted text-xs mb-3">Set target SPEND/CLICKS/CTR/TASKS cho từng nhân sự. Goal achievement tự compute từ data hiện tại.</p>

      <div className="grid grid-cols-5 gap-2 mb-3">
        <select className="lp-input" value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })}>
          <option value="">Employee…</option>
          {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>
        <select className="lp-input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
          {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <input className="lp-input" type="number" placeholder="Target value" value={form.targetValue} onChange={(e) => setForm({ ...form, targetValue: e.target.value })} />
        <input className="lp-input" placeholder="Unit (USD/VND/%)" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
        <div className="flex gap-2 items-center">
          <button className="lp-btn lp-btn-primary" onClick={save}>Lưu</button>
          {msg && <span className="text-xs" style={{ color: msg.ok ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{msg.text}</span>}
        </div>
      </div>

      {goals.length > 0 && (
        <table className="lp-table">
          <thead><tr><th>Employee</th><th>Type</th><th>Target</th><th>Unit</th><th></th></tr></thead>
          <tbody>
            {goals.map((g) => (
              <tr key={g.id}>
                <td className="font-medium">{g.employee.name}</td>
                <td className="font-mono text-xs">{g.type}</td>
                <td className="font-mono">{g.targetValue}</td>
                <td className="text-xs muted">{g.unit || '—'}</td>
                <td><button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 11, color: 'var(--data-neg)' }} onClick={() => del(g.id)}>Xoá</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/shell/icons';

type Standing = {
  employeeId: number; name: string; xp: number; level: number; nextLevelXp: number | null; progress: number;
  badges: Array<{ key: string; name: string; icon: string | null; points: number; rarity: string }>;
  breakdown: { tasks: number; tasksOnTime: number; goals: number; attendance: number; overdueP: number; manual: number; badges: number };
};
type Badge = { id: number; key: string; name: string; description: string | null; icon: string | null; points: number; rarity: string; autoRule: string | null };
type Employee = { id: number; name: string };

const RARITY_COLORS: Record<string, string> = { COMMON: 'var(--text-secondary)', RARE: 'var(--text-primary)', EPIC: 'var(--badge-bad-bg)', LEGENDARY: 'var(--badge-good-bg)' };

export default function GamificationClient({ board, badges, employees, canManage, canAdmin }: {
  board: Standing[]; badges: Badge[]; employees: Employee[]; canManage: boolean; canAdmin: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<'leaderboard' | 'badges' | 'award'>('leaderboard');
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);

  async function seed() {
    const res = await fetch('/api/badges', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ seed: true }),
    });
    const j = await res.json();
    setMsg({ text: res.ok ? `Đã seed ${j.inserted} badge` : j.error, ok: res.ok });
    router.refresh();
  }

  async function deleteBadge(id: number) {
    if (!confirm('Xoá badge?')) return;
    await fetch(`/api/badges/${id}`, { method: 'DELETE' });
    router.refresh();
  }

  return (
    <>
      <div className="flex gap-2 mb-4">
        {(['leaderboard', 'badges', 'award'] as const).map((t) => (
          <button key={t} className="lp-btn"
            style={{ background: tab === t ? 'var(--ink)' : 'var(--surface-panel)', color: tab === t ? 'var(--surface-panel)' : 'var(--ink)' }}
            onClick={() => setTab(t)}>
            {t === 'leaderboard' ? 'Leaderboard' : t === 'badges' ? 'Badge catalog' : 'Trao thưởng'}
          </button>
        ))}
        {canAdmin && tab === 'badges' && (
          <button className="lp-btn" onClick={seed} style={{ marginLeft: 'auto' }}>Seed 8 default badges</button>
        )}
        {msg && <span className="text-xs" style={{ color: msg.ok ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{msg.text}</span>}
      </div>

      {tab === 'leaderboard' && (
        <div className="card overflow-hidden">
          <table className="lp-table">
            <thead><tr><th>#</th><th>Employee</th><th>Level</th><th>XP</th><th>Progress</th><th>Badges</th><th>Breakdown</th></tr></thead>
            <tbody>
              {board.map((s, i) => (
                <tr key={s.employeeId}>
                  <td className="font-mono text-center">{i < 3 ? <span className="inline-flex items-center gap-1 text-status-good-fg font-strong">#{i + 1}</span> : i + 1}</td>
                  <td className="font-medium">{s.name}</td>
                  <td><span className="font-mono text-sm font-strong" style={{ color: s.level >= 5 ? 'var(--badge-good-bg)' : s.level >= 3 ? 'var(--text-primary)' : 'var(--text-secondary)' }}>Lv {s.level}</span></td>
                  <td className="font-mono font-semibold">{s.xp.toLocaleString()}</td>
                  <td style={{ minWidth: 140 }}>
                    {s.nextLevelXp ? (
                      <>
                        <div style={{ height: 6, background: 'var(--border-decorative)', borderRadius: 'var(--radius-selector)', overflow: 'hidden' }}>
                          <div style={{ width: s.progress + '%', height: '100%', background: 'var(--badge-good-bg)' }} />
                        </div>
                        <div className="text-xs muted mt-0.5">{s.xp} / {s.nextLevelXp}</div>
                      </>
                    ) : <span className="text-xs muted">MAX</span>}
                  </td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      {s.badges.slice(0, 6).map((b) => (
                        <span key={b.key} title={b.name} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs"
                          style={{ background: 'var(--surface-raised)', color: RARITY_COLORS[b.rarity] }}>
                          {b.icon || <Icon name="star" size={11} />}
                        </span>
                      ))}
                      {s.badges.length > 6 && <span className="text-xs muted">+{s.badges.length - 6}</span>}
                    </div>
                  </td>
                  <td className="text-xs muted font-mono">T{s.breakdown.tasks} G{s.breakdown.goals} A{s.breakdown.attendance} B{s.breakdown.badges} M{s.breakdown.manual}{s.breakdown.overdueP < 0 ? ' O' + s.breakdown.overdueP : ''}</td>
                </tr>
              ))}
              {board.length === 0 && <tr><td colSpan={7} className="text-center muted py-8">Chưa có employee active.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'badges' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {badges.map((b) => (
            <div key={b.id} className="card p-4">
              <div className="flex items-start justify-between mb-2">
                <div className="text-3xl">{b.icon || <Icon name="star" size={28} />}</div>
                <span className="text-xs font-strong" style={{ color: RARITY_COLORS[b.rarity] }}>{b.rarity}</span>
              </div>
              <div className="font-semibold mb-1">{b.name}</div>
              <div className="text-xs muted mb-2">{b.description || 'Không mô tả'}</div>
              <div className="flex justify-between text-xs">
                <span className="font-mono muted">{b.key}</span>
                <span className="font-mono font-strong">+{b.points} XP</span>
              </div>
              {b.autoRule && <div className="text-xs muted mt-1">Auto rule: <code>{b.autoRule}</code></div>}
              {canAdmin && (
                <button className="lp-btn mt-3" style={{ height: 'var(--ctl-sm)', padding: 'var(--sp-0) var(--sp-3)', fontSize: 11, color: 'var(--data-neg)' }} onClick={() => deleteBadge(b.id)}>Xoá</button>
              )}
            </div>
          ))}
          {badges.length === 0 && <div className="card p-6 text-center muted col-span-full">Chưa có badge. Bấm <strong>Seed 8 default badges</strong> ở trên.</div>}
        </div>
      )}

      {tab === 'award' && canManage && <AwardForm badges={badges} employees={employees} />}
    </>
  );
}

function AwardForm({ badges, employees }: { badges: Badge[]; employees: Employee[] }) {
  const router = useRouter();
  const [form, setForm] = useState({ employeeId: '', badgeId: '', note: '' });
  const [xpForm, setXpForm] = useState({ employeeId: '', points: '50', reason: 'MANUAL' });
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);

  async function award() {
    if (!form.employeeId || !form.badgeId) { setMsg({ text: 'Chọn employee + badge', ok: false }); return; }
    const res = await fetch('/api/gamification/award', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ employeeId: Number(form.employeeId), badgeId: Number(form.badgeId), note: form.note }),
    });
    const j = await res.json();
    setMsg({ text: res.ok ? 'Đã trao badge' : j.error, ok: res.ok });
    router.refresh();
  }

  async function autoEval() {
    if (!form.employeeId) { setMsg({ text: 'Chọn employee', ok: false }); return; }
    const res = await fetch('/api/gamification/award', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ employeeId: Number(form.employeeId), mode: 'auto' }),
    });
    const j = await res.json();
    setMsg({ text: res.ok ? `Đã grant ${j.granted} badge tự động` : j.error, ok: res.ok });
    router.refresh();
  }

  async function grantXp() {
    if (!xpForm.employeeId || !xpForm.points) { setMsg({ text: 'Thiếu employee/points', ok: false }); return; }
    const res = await fetch('/api/gamification/xp', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ employeeId: Number(xpForm.employeeId), points: Number(xpForm.points), reason: xpForm.reason }),
    });
    const j = await res.json();
    setMsg({ text: res.ok ? `Đã grant ${xpForm.points} XP` : j.error, ok: res.ok });
    router.refresh();
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="card p-5">
        <h2 className="font-semibold mb-3">Trao badge thủ công / Auto-eval</h2>
        <div className="space-y-2">
          <select className="lp-input" value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })}>
            <option value="">Employee…</option>
            {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
          <select className="lp-input" value={form.badgeId} onChange={(e) => setForm({ ...form, badgeId: e.target.value })}>
            <option value="">Badge…</option>
            {badges.map((b) => <option key={b.id} value={b.id}>{b.icon} {b.name} (+{b.points})</option>)}
          </select>
          <input className="lp-input" placeholder="Note (optional)" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          <div className="flex gap-2">
            <button className="lp-btn lp-btn-primary" onClick={award}>Trao badge</button>
            <button className="lp-btn" onClick={autoEval}>Auto-eval theo rule</button>
          </div>
        </div>
      </div>

      <div className="card p-5">
        <h2 className="font-semibold mb-3">Grant XP thủ công</h2>
        <div className="space-y-2">
          <select className="lp-input" value={xpForm.employeeId} onChange={(e) => setXpForm({ ...xpForm, employeeId: e.target.value })}>
            <option value="">Employee…</option>
            {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
          <input className="lp-input" type="number" placeholder="Points (+/-)" value={xpForm.points} onChange={(e) => setXpForm({ ...xpForm, points: e.target.value })} />
          <input className="lp-input" placeholder="Reason" value={xpForm.reason} onChange={(e) => setXpForm({ ...xpForm, reason: e.target.value })} />
          <button className="lp-btn lp-btn-primary" onClick={grantXp}>Grant XP</button>
        </div>
      </div>

      {msg && <div className="col-span-full text-sm" style={{ color: msg.ok ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{msg.text}</div>}
    </div>
  );
}

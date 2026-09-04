'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

const NAME_HINTS = ['CK Team', 'Eakar Team', 'Media Alpha', 'Growth Hub', 'Alpha Squad'];

export default function CreateWorkspaceClient({ userName }: { userName: string }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const hint = NAME_HINTS[Math.floor(Math.random() * NAME_HINTS.length)];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setBusy(true);
    const res = await fetch('/api/workspaces', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    setBusy(false);
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      const map: Record<string, string> = {
        'name-required': 'Nhập tên workspace.',
        'invalid-name': 'Tên từ 2-60 ký tự.',
      };
      setErr(map[j?.error] || j?.error || 'Tạo workspace thất bại.');
      return;
    }
    router.push('/dashboard');
    router.refresh();
  }

  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--surface)' }}>
      <div className="card p-8" style={{ width: 460 }}>
        <div className="mb-6">
          <div className="text-xs muted uppercase tracking-wide">Lucky CRM · Bước cuối</div>
          <div className="font-strong text-xl mt-1">Tạo workspace đầu tiên</div>
          <div className="muted text-sm mt-2">
            Xin chào <strong>{userName}</strong>. Workspace là khu vực làm việc riêng biệt của team bạn — accounts, campaigns, member đều thuộc về workspace này.
          </div>
        </div>
        <form onSubmit={submit}>
          <label className="text-xs muted">Tên workspace</label>
          <input
            className="lp-input mb-1"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            autoFocus
            maxLength={60}
            placeholder={`Ví dụ: ${hint}`}
          />
          <div className="text-xs muted mb-4">Gợi ý: đặt theo tên team/đội nhóm cho dễ nhớ. Đổi tên sau lúc nào cũng được.</div>
          {err && <div className="text-xs mb-3" style={{ color: 'var(--data-neg)' }}>{err}</div>}
          <button className="lp-btn lp-btn-primary w-full" type="submit" disabled={busy || !name.trim()}>
            {busy ? 'Đang tạo…' : 'Tạo workspace và vào Lucky CRM →'}
          </button>
        </form>
        <div className="mt-6 pt-4 text-xs muted" style={{ borderTop: '1px solid var(--border-decorative)' }}>
          Bạn sẽ là <strong>FOUNDER</strong> của workspace vừa tạo. Sau đó có thể invite thêm member qua trang <em>Workspaces</em>.
        </div>
      </div>
    </div>
  );
}

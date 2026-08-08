'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

type Cfg = {
  id: number; name: string; kind: string; botTokenPreview: string; chatId: string;
  projectId: number | null; enabled: boolean;
};

type Project = { id: number; name: string; code: string };

export default function TelegramClient({ initial, projects, envConfigured }: { initial: Cfg[]; projects: Project[]; envConfigured: boolean }) {
  const router = useRouter();
  const [configs, setConfigs] = useState(initial);
  const [form, setForm] = useState({ name: '', kind: 'DEFAULT', botToken: '', chatId: '', projectId: '' });
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);

  async function add() {
    if (!form.name || !form.botToken || !form.chatId) { setMsg({ text: 'Thiếu trường', ok: false }); return; }
    const res = await fetch('/api/telegram', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, projectId: form.projectId ? Number(form.projectId) : null }),
    });
    const json = await res.json();
    if (res.ok) {
      setConfigs([...configs, json.config]);
      setForm({ name: '', kind: 'DEFAULT', botToken: '', chatId: '', projectId: '' });
      setMsg({ text: 'Đã thêm', ok: true });
    } else setMsg({ text: json.error || 'Lỗi', ok: false });
  }

  async function del(id: number) {
    if (!confirm('Xoá config này?')) return;
    await fetch(`/api/telegram/${id}`, { method: 'DELETE' });
    setConfigs(configs.filter((c) => c.id !== id));
  }

  async function toggle(c: Cfg) {
    const res = await fetch(`/api/telegram/${c.id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: !c.enabled }),
    });
    if (res.ok) setConfigs(configs.map((x) => (x.id === c.id ? { ...x, enabled: !c.enabled } : x)));
  }

  async function test(c: Cfg) {
    setMsg({ text: 'Đang test…' });
    const res = await fetch('/api/telegram/test', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ configId: c.id }),
    });
    const json = await res.json();
    setMsg({ text: res.ok ? `OK: gửi tới ${c.chatId}` : `Lỗi: ${json.error}`, ok: res.ok });
  }

  return (
    <>
      {envConfigured && (
        <div className="card-soft px-4 py-3 mb-4 text-sm">
          ℹ️ Phát hiện <code>TELEGRAM_BOT_TOKEN</code> + <code>TELEGRAM_DEFAULT_CHAT_ID</code> trong env — config DEFAULT từ env sẽ luôn nhận alert song song với config DB bên dưới.
        </div>
      )}

      <div className="card p-5 mb-6">
        <h2 className="font-semibold mb-3">Thêm config</h2>
        <div className="grid grid-cols-5 gap-2">
          <input className="lp-input" placeholder="Tên config" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <select className="lp-input" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
            <option value="DEFAULT">DEFAULT (mọi alert)</option>
            <option value="PROJECT">PROJECT</option>
            <option value="SECURITY">SECURITY (access alert riêng)</option>
          </select>
          {form.kind === 'PROJECT' ? (
            <select className="lp-input" value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })}>
              <option value="">Chọn project…</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
            </select>
          ) : <div />}
          <input className="lp-input" placeholder="Bot token (123:ABC…)" value={form.botToken} onChange={(e) => setForm({ ...form, botToken: e.target.value })} />
          <input className="lp-input" placeholder="Chat ID (-100…)" value={form.chatId} onChange={(e) => setForm({ ...form, chatId: e.target.value })} />
        </div>
        <div className="flex items-center gap-3 mt-3">
          <button className="lp-btn lp-btn-primary" onClick={add}>Thêm</button>
          {msg && <span className="text-xs" style={{ color: msg.ok ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{msg.text}</span>}
        </div>
      </div>

      <div className="card overflow-hidden">
        <table className="lp-table">
          <thead><tr><th>Name</th><th>Kind</th><th>Project</th><th>Chat ID</th><th>Bot</th><th>Enabled</th><th>Actions</th></tr></thead>
          <tbody>
            {configs.map((c) => (
              <tr key={c.id}>
                <td className="font-medium">{c.name}</td>
                <td>{c.kind}</td>
                <td>{c.projectId ? projects.find((p) => p.id === c.projectId)?.name || c.projectId : '—'}</td>
                <td className="font-mono text-xs">{c.chatId}</td>
                <td className="font-mono text-xs muted">{c.botTokenPreview}</td>
                <td>{c.enabled ? '✓' : '—'}</td>
                <td>
                  <div className="flex gap-1">
                    <button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 11 }} onClick={() => test(c)}>Test</button>
                    <button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 11 }} onClick={() => toggle(c)}>{c.enabled ? 'Disable' : 'Enable'}</button>
                    <button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 11, color: 'var(--data-neg)' }} onClick={() => del(c.id)}>Xoá</button>
                  </div>
                </td>
              </tr>
            ))}
            {configs.length === 0 && <tr><td colSpan={7} className="text-center muted py-8">Chưa có config — thêm config DEFAULT để nhận alert qua Telegram.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="card p-5 mt-6 text-sm">
        <h3 className="font-semibold mb-2">Hướng dẫn</h3>
        <ol className="list-decimal pl-5 space-y-1 muted">
          <li>Chat với <code>@BotFather</code> trên Telegram → <code>/newbot</code> → lấy bot token.</li>
          <li>Thêm bot vào group/channel → gửi 1 message bất kỳ.</li>
          <li>Lấy chat ID: gọi <code>https://api.telegram.org/bot&lt;TOKEN&gt;/getUpdates</code> → tìm <code>chat.id</code>.</li>
          <li>Quay lại đây → Thêm config → Test.</li>
        </ol>
        <p className="muted mt-3">
          <b>SECURITY</b>: kênh riêng cho access alert (cảnh báo khi có người mò CID lạ hoặc route ẩn).
          Dùng một chat riêng chỉ mình bạn — cảnh báo bảo mật sẽ <b>không</b> gửi vào kênh alert chung của team.
        </p>
      </div>
    </>
  );
}

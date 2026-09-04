'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

const SAMPLE: object = {
  deviceId: 'manual-import-demo',
  extensionVersion: '0.1.0',
  syncedAt: new Date().toISOString(),
  source: 'manual_import',
  items: [
    {
      cid: '111-222-3333',
      source: 'manual',
      account: {
        accountName: 'Demo Imported Account',
        currency: 'VND',
        timezone: 'Asia/Ho_Chi_Minh',
        status: 'ACTIVE',
        permissionLevel: 'ADMIN',
        accountType: 'Business',
        limitText: 'NO LIMIT',
        hiddenLimitAmount: 50_000_000,
        currentThresholdAmount: 12_090_090,
        balanceAmount: 5_000_000,
        totalSpendAmount: 120_000_000,
        billingDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
        billingRemainingDays: 7,
        paymentMethodType: 'Visa',
        paymentMethodLast4: '4242',
        paymentStatus: 'OK',
      },
      campaigns: [
        { campaignName: 'Search · Brand', status: 'ENABLED', budgetAmount: 200_000, currency: 'VND', clicks: 132, impressions: 4180, ctr: 3.15, avgCpc: 1500, cost: 198_000 },
        { campaignName: 'Display · Retargeting', status: 'ENABLED', budgetAmount: 100_000, currency: 'VND', clicks: 21, impressions: 5300, ctr: 0.39, avgCpc: 1200, cost: 25_200 },
        { campaignName: 'YouTube · Awareness', status: 'PAUSED', budgetAmount: 50_000, currency: 'VND', clicks: 0, impressions: 0, ctr: 0, avgCpc: 0, cost: 0 },
      ],
    },
  ],
};

export default function ImportClient() {
  const router = useRouter();
  const [text, setText] = useState(JSON.stringify(SAMPLE, null, 2));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; body: unknown } | null>(null);

  async function submit() {
    setBusy(true); setResult(null);
    let body: unknown;
    try { body = JSON.parse(text); }
    catch (err) { setResult({ ok: false, body: { error: 'JSON không hợp lệ: ' + (err as Error).message } }); setBusy(false); return; }
    const res = await fetch('/api/import/json', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    setResult({ ok: res.ok, body: json });
    setBusy(false);
    if (res.ok) setTimeout(() => router.refresh(), 500);
  }

  return (
    <>
      <div className="card p-4 mb-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-semibold">Envelope JSON</span>
          <div className="flex gap-2">
            <button className="lp-btn" onClick={() => setText(JSON.stringify(SAMPLE, null, 2))}>Reset sample</button>
            <button className="lp-btn" onClick={() => setText('')}>Xoá</button>
          </div>
        </div>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          style={{
            width: '100%', minHeight: 360, fontFamily: 'ui-monospace, "SF Mono", Consolas, monospace',
            fontSize: 12, padding: 'var(--sp-4)', background: 'var(--surface)', color: 'var(--ink)',
            border: '1px solid var(--border-decorative)', borderRadius: 6, resize: 'vertical',
          }}
        />
      </div>

      <div className="flex items-center gap-3">
        <button className="lp-btn lp-btn-primary" onClick={submit} disabled={busy}>{busy ? 'Đang nhập…' : 'Nhập dữ liệu'}</button>
        <span className="muted text-xs">CID sẽ xuất hiện trong <a href="/accounts">Accounts</a>; cảnh báo tự bắn nếu vi phạm rule.</span>
      </div>

      {result && (
        <div className="card p-4 mt-4">
          <div className="font-semibold mb-2" style={{ color: result.ok ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{result.ok ? 'Import thành công' : 'Fail'}</div>
          <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', margin: 'var(--sp-0)', fontFamily: 'ui-monospace, "SF Mono", Consolas, monospace', fontSize: 12 }}>
            {JSON.stringify(result.body, null, 2)}
          </pre>
        </div>
      )}
    </>
  );
}

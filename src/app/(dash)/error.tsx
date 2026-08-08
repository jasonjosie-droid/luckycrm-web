'use client';

import { useEffect } from 'react';

export default function DashError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error('[Lucky CRM dash] error:', error); }, [error]);

  return (
    <div className="card p-6 max-w-3xl">
      <h1 className="text-lg font-semibold" style={{ color: 'var(--data-neg)' }}>Failed to load page</h1>
      <p className="muted text-sm mt-1">Lỗi server-side. Paste block dưới gửi dev nếu lặp lại.</p>
      <div className="card-soft p-3 mt-4 font-mono text-xs">
        <div className="font-semibold mb-1">{error.message}</div>
        {error.digest && <div className="muted mb-1">digest: {error.digest}</div>}
        <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', margin: 0 }} className="muted">{error.stack}</pre>
      </div>
      <div className="flex gap-2 mt-4">
        <button className="lp-btn lp-btn-primary" onClick={reset}>Thử lại</button>
        <a className="lp-btn flex items-center" href="/dashboard">Về Dashboard</a>
      </div>
    </div>
  );
}

'use client';

import { useEffect } from 'react';

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error('[Lucky CRM] page error:', error); }, [error]);

  return (
    <html lang="vi">
      <body style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif', padding: 32, color: 'var(--text-primary)', background: 'var(--surface-panel)' }}>
        <div style={{ maxWidth: 720, margin: '0 auto', border: '1px solid var(--border-decorative)', borderRadius: 10, padding: 24 }}>
          <h1 style={{ fontSize: 18, fontWeight: 600, color: 'var(--status-bad-fg)' }}>Failed to load page</h1>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>Server-side error trong Lucky CRM. Paste nguyên block dưới gửi dev để check.</p>
          <div style={{ background: 'var(--surface-raised)', border: '1px solid var(--border-decorative)', borderRadius: 6, padding: 12, marginTop: 16, fontFamily: 'ui-monospace, "SF Mono", Consolas, monospace', fontSize: 12 }}>
            <div style={{ fontWeight: 600, marginBottom: 6 }}>{error.message}</div>
            {error.digest && <div style={{ color: 'var(--text-secondary)', marginBottom: 6 }}>digest: {error.digest}</div>}
            <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', margin: 0, color: 'var(--text-secondary)' }}>{error.stack}</pre>
          </div>
          <div style={{ marginTop: 16, display: 'flex', gap: 8 }}>
            <button onClick={reset} style={{ height: 34, padding: '0 14px', background: 'var(--text-primary)', color: 'var(--text-on-solid)', border: 0, borderRadius: 6, cursor: 'pointer', fontWeight: 500 }}>Thử lại</button>
            <a href="/login" style={{ height: 34, padding: '0 14px', border: '1px solid var(--border-decorative)', borderRadius: 6, display: 'inline-flex', alignItems: 'center', textDecoration: 'none', color: 'var(--text-primary)' }}>Về trang login</a>
          </div>
        </div>
      </body>
    </html>
  );
}

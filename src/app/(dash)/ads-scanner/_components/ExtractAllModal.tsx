// K-ADS-SCANNER-UX-EXTRACT · CP-6 · ExtractAllModal 4-step flow (D358).
// K-ADS-SCANNER-HF-β · CP-2 · D368 preflight role gate (server-authoritative
// via probe.canOwn — no client-side role assertion, no prop-drill).
//
// Step 0 · preflight (C6 · D368): /api/ai/keys/probe?provider=gemini
//   available=false + !canOwn (STAFF) → GrantRequestButton + /settings/ai-keys link
//   available=false + canOwn (LEADER/FOUNDER/SYSTEM) → /settings/ai-keys install prompt only
//   available=true → proceed
// Step 1 · config: model selector (4 options, default gemini-2.5-flash-lite),
//   POST /api/ads-scanner/extract-cost-estimate for eligibleCount + estimate,
//   model-swap warn (M8 · Q93 A skipCache checkbox).
// Step 2 · running: SSE fetch+ReadableStream (K2 · C1 no EventSource), progress
//   bar (aria-live), log console, Cancel + Esc handler.
// Step 3 · done | cancelled: summary + Resume prefill count (H7 · Q89 A).

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/shell/icons';
import type { GeminiVisionModel } from '@/lib/ai/gemini-vision-pricing.d.mts';
import { translateExtractError } from '@/lib/ai/extract-errors.vi';
import { GrantRequestButton } from './GrantRequestButton';
import { btn, btnDanger, btnPrimary, inp, muted } from './styles';

const MODEL_OPTIONS: Array<{ v: GeminiVisionModel; l: string }> = [
  { v: 'gemini-2.5-flash-lite', l: 'gemini-2.5-flash-lite (rẻ nhất)' },
  { v: 'gemini-2.0-flash',      l: 'gemini-2.0-flash' },
  { v: 'gemini-2.5-flash',      l: 'gemini-2.5-flash (chính xác hơn)' },
  { v: 'gemini-2.5-pro',        l: 'gemini-2.5-pro (chậm, chính xác nhất)' },
];

const LS_MODEL_KEY = 'lkcrm-ads-scanner-view.extractModel';

type Step = 'preflight' | 'config' | 'running' | 'done' | 'cancelled' | 'error';

type ExtractAllModalProps = {
  open: boolean;
  onClose: () => void;
  advertiserIds?: string[];
  creativeIds?: string[];
  onExtractComplete?: () => void;
};

type ProbeState =
  | { status: 'checking' }
  | { status: 'available'; source: string }
  | { status: 'unavailable'; pendingRequest: boolean; canOwn: boolean }
  | { status: 'error'; message: string };

type EstimateState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; eligibleCount: number; totalCostUsd: number; dailySpent: number; unitCostUsd: number }
  | { status: 'error'; message: string };

type RunSummary = { ok: number; error: number; unextractable: number; done: number; total: number; costUsd: number };

export function ExtractAllModal({ open, onClose, advertiserIds = [], creativeIds = [], onExtractComplete }: ExtractAllModalProps) {
  const [step, setStep] = useState<Step>('preflight');
  const [probe, setProbe] = useState<ProbeState>({ status: 'checking' });
  const [model, setModel] = useState<GeminiVisionModel>(() => {
    if (typeof window === 'undefined') return 'gemini-2.5-flash-lite';
    try {
      const raw = window.localStorage.getItem(LS_MODEL_KEY);
      const m = raw ? MODEL_OPTIONS.find((o) => o.v === raw) : undefined;
      return (m?.v ?? 'gemini-2.5-flash-lite') as GeminiVisionModel;
    } catch { return 'gemini-2.5-flash-lite'; }
  });
  const [skipCache, setSkipCache] = useState(false);
  const [estimate, setEstimate] = useState<EstimateState>({ status: 'idle' });
  const [logs, setLogs] = useState<string[]>([]);
  const [progress, setProgress] = useState<RunSummary>({ ok: 0, error: 0, unextractable: 0, done: 0, total: 0, costUsd: 0 });
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    setStep('preflight');
    setSummary(null);
    setErrorText(null);
    setLogs([]);
    setProgress({ ok: 0, error: 0, unextractable: 0, done: 0, total: 0, costUsd: 0 });
    (async () => {
      try {
        const res = await fetch('/api/ai/keys/probe?provider=gemini', { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json() as { ok?: boolean; available?: boolean; source?: string; pendingRequest?: unknown; canOwn?: boolean };
        if (data.available) {
          setProbe({ status: 'available', source: String(data.source ?? '') });
          setStep('config');
        } else {
          // D368 · canOwn defaults to false (STAFF flow) if the server omitted the field.
          setProbe({ status: 'unavailable', pendingRequest: !!data.pendingRequest, canOwn: !!data.canOwn });
        }
      } catch (err) {
        setProbe({ status: 'error', message: err instanceof Error ? err.message : String(err) });
      }
    })();
  }, [open]);

  useEffect(() => {
    if (!open || step !== 'config') return;
    setEstimate({ status: 'loading' });
    (async () => {
      try {
        const res = await fetch('/api/ads-scanner/extract-cost-estimate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ advertiserIds, creativeIds, model, skipCache }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({} as { error?: string }));
          throw new Error(typeof data.error === 'string' ? data.error : `HTTP ${res.status}`);
        }
        const data = await res.json() as {
          ok?: boolean; eligibleCount: number; unitCostUsd: number; totalCostUsd: number; dailySpent: number;
        };
        setEstimate({ status: 'ready', eligibleCount: data.eligibleCount, totalCostUsd: data.totalCostUsd, dailySpent: data.dailySpent, unitCostUsd: data.unitCostUsd });
      } catch (err) {
        setEstimate({ status: 'error', message: err instanceof Error ? err.message : String(err) });
      }
    })();
  }, [open, step, advertiserIds, creativeIds, model, skipCache]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try { window.localStorage.setItem(LS_MODEL_KEY, model); } catch { /* noop */ }
  }, [model]);

  // Esc handler with confirm during running
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      if (step === 'running') {
        if (confirm('Bạn muốn dừng Extract All đang chạy?')) {
          abortRef.current?.abort();
        }
        return;
      }
      onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, step, onClose]);

  const startExtract = useCallback(async () => {
    setStep('running');
    setLogs([]);
    setProgress({ ok: 0, error: 0, unextractable: 0, done: 0, total: estimate.status === 'ready' ? estimate.eligibleCount : 0, costUsd: 0 });
    setErrorText(null);
    abortRef.current = new AbortController();

    try {
      const res = await fetch('/api/ads-scanner/extract-domains', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ advertiserIds, creativeIds, model, skipCache }),
        signal: abortRef.current.signal,
      });
      if (!res.ok || !res.body) {
        const errBody = await res.json().catch(() => ({} as { error?: string }));
        const code = typeof errBody.error === 'string' ? errBody.error : 'UNKNOWN';
        setErrorText(translateExtractError(code));
        setStep('error');
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
        buffer = parts.pop() || '';
        for (const part of parts) {
          if (!part.startsWith('data:')) continue;
          try {
            const ev = JSON.parse(part.slice(5).trim()) as { type?: string; [k: string]: unknown };
            handleEvent(ev);
          } catch { /* skip */ }
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === 'The user aborted a request.' || msg.includes('aborted')) return;
      setErrorText(msg);
      setStep('error');
    }

    function handleEvent(ev: { type?: string; [k: string]: unknown }) {
      switch (ev.type) {
        case 'session':
          setLogs((l) => [...l, `[session] total=${ev.total} model=${ev.model}`]);
          break;
        case 'row-ok':
          setLogs((l) => [...l.slice(-19), `ok: ${ev.id} → ${ev.domain}`]);
          break;
        case 'row-unextractable':
          setLogs((l) => [...l.slice(-19), `[unextractable] ${ev.id} (${ev.reason})`]);
          break;
        case 'row-error':
          setLogs((l) => [...l.slice(-19), `[error] ${ev.id} — ${ev.message}`]);
          break;
        case 'row-skipped':
          setLogs((l) => [...l.slice(-19), `[skipped] ${ev.id} (${ev.reason})`]);
          break;
        case 'progress': {
          setProgress({
            done: Number(ev.done) || 0,
            total: Number(ev.total) || 0,
            ok: Number(ev.ok) || 0,
            error: Number(ev.error) || 0,
            unextractable: Number(ev.unextractable) || 0,
            costUsd: Number(ev.costUsd) || 0,
          });
          break;
        }
        case 'done': {
          const s: RunSummary = {
            done: Number(ev.done) || 0, total: Number(ev.total) || 0,
            ok: Number(ev.ok) || 0, error: Number(ev.error) || 0,
            unextractable: Number(ev.unextractable) || 0, costUsd: Number(ev.costUsd) || 0,
          };
          setSummary(s);
          setStep('done');
          onExtractComplete?.();
          break;
        }
        case 'cancelled': {
          const s: RunSummary = {
            done: Number(ev.done) || 0, total: Number(ev.total) || 0,
            ok: Number(ev.ok) || 0, error: Number(ev.error) || 0,
            unextractable: Number(ev.unextractable) || 0, costUsd: Number(ev.costUsd) || 0,
          };
          setSummary(s);
          setStep('cancelled');
          onExtractComplete?.();
          break;
        }
        case 'error':
          setErrorText(translateExtractError(typeof ev.message === 'string' ? ev.message : 'UNKNOWN'));
          setStep('error');
          break;
      }
    }
  }, [advertiserIds, creativeIds, model, skipCache, estimate, onExtractComplete]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Extract All domains"
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)',
        display: 'grid', placeItems: 'center', zIndex: 'var(--z-modal)' as unknown as number, padding: 'var(--sp-6)',
      }}
      onClick={(e) => { if (e.target === e.currentTarget && step !== 'running') onClose(); }}
    >
      <div style={{ background: 'var(--surface-panel)', border: '1px solid var(--border-decorative)', borderRadius: 8, padding: 'var(--sp-5)', width: 'min(560px, 100%)', maxHeight: '90vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ fontSize: 14 }}>Extract All domains</strong>
          <button
            type="button"
            onClick={onClose}
            disabled={step === 'running'}
            aria-label="Đóng"
            style={{ background: 'transparent', border: 0, cursor: step === 'running' ? 'not-allowed' : 'pointer', color: 'var(--text-secondary)', fontSize: 20, padding: 'var(--sp-1) var(--sp-2)' }}
          ><Icon name="close" size={16} /></button>
        </div>

        {step === 'preflight' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
            {probe.status === 'checking' && <div style={muted}>Đang kiểm tra AI key…</div>}
            {probe.status === 'error' && <div role="alert" style={{ color: 'var(--status-bad-fg)', fontSize: 12 }}>Lỗi probe: {probe.message}</div>}
            {probe.status === 'unavailable' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
                <div>Bạn chưa có key AI Vision cho provider Gemini.</div>
                {/* D368 · STAFF-only per D361 spec; LEADER+ get direct install prompt
                    (fixes Jason 06/09 FOUNDER chicken-and-egg). canOwn source = server
                    probe (canOwnAiKey guard), never client-asserted role. */}
                {probe.canOwn ? (
                  <>
                    <a
                      href="/settings/ai-keys"
                      style={{ ...btnPrimary, fontSize: 12, alignSelf: 'flex-start', textDecoration: 'none', display: 'inline-block' }}
                    >
                      Cài Personal Key tại /settings/ai-keys
                    </a>
                    <div style={muted}>
                      LEADER/FOUNDER: mở /settings/ai-keys để cài Personal Key với scope=delegatable.
                    </div>
                  </>
                ) : (
                  <>
                    <GrantRequestButton
                      provider="gemini"
                      onRequested={() => setProbe((p) => (p.status === 'unavailable' ? { ...p, pendingRequest: true } : p))}
                    />
                    <a href="/settings/ai-keys" style={{ fontSize: 12, textDecoration: 'underline', color: 'var(--action-primary-bg)' }}>
                      Hoặc cài key cá nhân → /settings/ai-keys
                    </a>
                    <div style={muted}>
                      STAFF: gửi yêu cầu Leader/Founder qua nút trên (server sẽ tạo AiKeyRequest).
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {step === 'config' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-1)' }}>
              <span style={{ fontSize: 12, fontWeight: 600 }}>Model AI Vision:</span>
              <select value={model} onChange={(e) => setModel(e.target.value as GeminiVisionModel)} style={inp}>
                {MODEL_OPTIONS.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
              </select>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)', fontSize: 12 }}>
              <input type="checkbox" className="lp-checkbox" checked={skipCache} onChange={(e) => setSkipCache(e.target.checked)} />
              Bỏ qua cache (trích lại cả rows đã có domain)
            </label>
            {estimate.status === 'loading' && <div style={muted}>Đang ước tính chi phí…</div>}
            {estimate.status === 'error' && (
              <div role="alert" style={{ color: 'var(--status-bad-fg)', fontSize: 12 }}>
                {translateExtractError(estimate.message)}
              </div>
            )}
            {estimate.status === 'ready' && (
              <div style={{ padding: 'var(--sp-3)', background: 'var(--surface-sunken)', borderRadius: 4, fontSize: 12 }}>
                <div>Sẽ trích: <strong>{estimate.eligibleCount}</strong> creative</div>
                <div>Ước tính chi phí: <strong>${estimate.totalCostUsd.toFixed(4)}</strong> (≈ ±30%)</div>
                <div>24h đã tiêu: ${estimate.dailySpent.toFixed(4)} (informational)</div>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 'var(--sp-2)' }}>
              <button type="button" onClick={onClose} style={btn}>Cancel</button>
              <button
                type="button"
                onClick={startExtract}
                disabled={estimate.status !== 'ready' || estimate.eligibleCount === 0}
                style={{ ...btnPrimary, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}
              >
                <Icon name="bolt" size={13} /> Bắt đầu
              </button>
            </div>
          </div>
        )}

        {step === 'running' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
            <div role="progressbar" aria-valuenow={progress.done} aria-valuemin={0} aria-valuemax={progress.total} aria-label="Extract All progress">
              {progress.done} / {progress.total} · {progress.total > 0 ? Math.round(progress.done / progress.total * 100) : 0}%
            </div>
            <div style={{ height: 8, background: 'var(--surface-sunken)', borderRadius: 4, overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${progress.total > 0 ? progress.done / progress.total * 100 : 0}%`, background: 'var(--action-primary-bg)', transition: 'width 0.2s' }} />
            </div>
            <div style={muted}>
              OK {progress.ok} · Lỗi {progress.error} · Unextractable {progress.unextractable} · Cost ${progress.costUsd.toFixed(4)}
            </div>
            <div
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className="font-mono text-xs"
              style={{ background: 'var(--surface-sunken)', color: 'var(--text-primary)', padding: 'var(--sp-3)', borderRadius: 4, minHeight: 120, maxHeight: 200, overflowY: 'auto', border: '1px solid var(--border-decorative)' }}
            >
              {logs.map((l, i) => <div key={i}>{l}</div>)}
            </div>
            <button type="button" onClick={() => abortRef.current?.abort()} style={{ ...btnDanger, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)', alignSelf: 'flex-start' }}>
              <Icon name="stop" size={13} /> Dừng
            </button>
          </div>
        )}

        {step === 'done' && summary && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
              <Icon name="check" size={13} /> Extract xong: {summary.ok} OK · {summary.error} lỗi · {summary.unextractable} UNEXTRACTABLE
            </div>
            <div style={muted}>Cost thực tế: ${summary.costUsd.toFixed(4)}</div>
            <button type="button" onClick={onClose} style={{ ...btnPrimary, alignSelf: 'flex-end' }}>Đóng</button>
          </div>
        )}

        {step === 'cancelled' && summary && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
              <Icon name="stop" size={13} /> Đã dừng: {summary.done} xong ({summary.ok} OK · {summary.error} lỗi · {summary.unextractable} UNEXTRACTABLE) · {Math.max(0, summary.total - summary.done)} chưa trích
            </div>
            <div style={muted}>Cost tới lúc dừng: ${summary.costUsd.toFixed(4)}</div>
            <div style={{ display: 'flex', gap: 'var(--sp-3)', justifyContent: 'flex-end' }}>
              <button type="button" onClick={onClose} style={btn}>Đóng</button>
              <button type="button" onClick={() => { setStep('config'); setSummary(null); }} style={btnPrimary}>
                Extract {Math.max(0, summary.total - summary.done)} còn lại →
              </button>
            </div>
          </div>
        )}

        {step === 'error' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
            <div role="alert" style={{ color: 'var(--status-bad-fg)' }}>{errorText ?? 'Lỗi không xác định'}</div>
            <button type="button" onClick={onClose} style={{ ...btn, alignSelf: 'flex-end' }}>Đóng</button>
          </div>
        )}
      </div>
    </div>
  );
}

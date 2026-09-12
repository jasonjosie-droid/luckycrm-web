'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { OfferPicker } from '@/components/pickers/OfferPicker';
import { fetchQueue } from '@/lib/traffic-intake/fetch-queue.mjs';
import type { FetchResult } from '@/lib/traffic-intake/fetch-queue.d.mts';
import { parseDomains } from '@/lib/traffic-intake/parse-domains.mjs';

export type IntakePanelProps = {
  initialDomains: string[];
  onSingleDomain: (domain: string) => void;
  activeBatchId?: string;
};

type Trend = 'up' | 'down' | 'flat' | null;
type RowStatus = 'pending' | 'ok' | 'error' | 'aborted';

type ResultRow = {
  domain: string;
  status: RowStatus;
  adsAdvertiserCount: number | null;
  monthlyVisits: number | null;
  trend: Trend;
  error?: string;
};

type EnrichBody = {
  normalized?: {
    metrics?: { monthlyVisits?: number | null; adsAdvertiserCount?: number | null };
    trend?: { direction?: string; growth?: number };
    extended?: { monthlyTrend?: unknown[] };
  };
  traffic?: { trend?: string; visits?: number | null; growth?: number };
  tc1?: { adsAdvertiserCount?: number | null };
};

function normalizeTrend(raw: unknown): Trend {
  if (raw === 'up' || raw === 'down' || raw === 'flat') return raw;
  return null;
}

function extractRow(fr: FetchResult<EnrichBody>): Omit<ResultRow, 'domain'> {
  if (!fr.ok) {
    if (fr.error === 'aborted') return { status: 'aborted', adsAdvertiserCount: null, monthlyVisits: null, trend: null };
    return { status: 'error', adsAdvertiserCount: null, monthlyVisits: null, trend: null, error: fr.error };
  }
  const d = fr.data;
  const n = d?.normalized;
  const monthlyVisits = n?.metrics?.monthlyVisits ?? d?.traffic?.visits ?? null;
  const adsAdvertiserCount = n?.metrics?.adsAdvertiserCount ?? d?.tc1?.adsAdvertiserCount ?? null;
  const trend = normalizeTrend(n?.trend?.direction ?? d?.traffic?.trend);
  return { status: 'ok', adsAdvertiserCount, monthlyVisits, trend };
}

function trendGlyph(t: Trend): string {
  if (t === 'up') return '↑';
  if (t === 'down') return '↓';
  if (t === 'flat') return '→';
  return '—';
}

function formatVisits(n: number | null): string {
  if (n == null) return '—';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export function IntakePanel({ initialDomains, onSingleDomain }: IntakePanelProps) {
  const initialJoined = useMemo(() => initialDomains.join('\n'), [initialDomains]);
  const [textarea, setTextarea] = useState<string>(initialJoined);
  const [pristine, setPristine] = useState<boolean>(true);
  const [showPicker, setShowPicker] = useState<boolean>(false);
  const [rows, setRows] = useState<ResultRow[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const [running, setRunning] = useState<boolean>(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (pristine) setTextarea(initialJoined);
  }, [initialJoined, pristine]);

  const domains = useMemo(() => parseDomains(textarea), [textarea]);

  const onTextareaChange = useCallback((e: ChangeEvent<HTMLTextAreaElement>) => {
    setTextarea(e.target.value);
    setPristine(false);
  }, []);

  const appendFromPicker = useCallback((lines: string[]) => {
    setTextarea((prev) => parseDomains(prev + '\n' + lines.join('\n')).join('\n'));
    setPristine(false);
    setShowPicker(false);
  }, []);

  const runQueue = useCallback(async () => {
    if (running || domains.length === 0) return;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setRunning(true);
    setProgress({ done: 0, total: domains.length });
    setRows(domains.map((d) => ({ domain: d, status: 'pending', adsAdvertiserCount: null, monthlyVisits: null, trend: null })));
    try {
      const results = await fetchQueue<EnrichBody>(
        domains,
        (d, o) => fetch(`/api/enrich/${encodeURIComponent(d)}`, { signal: o.signal }),
        {
          rpsCap: 5,
          abortSignal: ctrl.signal,
          onProgress: (done, total) => setProgress({ done, total }),
        },
      );
      setRows(results.map((r) => ({ domain: r.domain, ...extractRow(r) })));
    } finally {
      setRunning(false);
      abortRef.current = null;
    }
  }, [domains, running]);

  const doAbort = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start gap-2">
        <textarea
          className="w-full min-h-24 rounded border border-decorative bg-transparent p-2 font-mono text-xs"
          placeholder="Dán domain (mỗi dòng 1 domain)"
          value={textarea}
          onChange={onTextareaChange}
          aria-label="Domain intake"
        />
        <div className="flex flex-col gap-1">
          <button
            type="button"
            className="rounded border border-decorative px-2 py-1 text-xs"
            onClick={() => setShowPicker((s) => !s)}
          >
            {showPicker ? 'Đóng picker' : 'Chọn từ offer đã tạo'}
          </button>
          <button
            type="button"
            className="rounded border border-decorative px-2 py-1 text-xs disabled:opacity-50"
            onClick={runQueue}
            disabled={running || domains.length === 0}
          >
            {running ? `Đang chạy… ${progress.done}/${progress.total}` : `Chạy ${domains.length} domain`}
          </button>
          {running && (
            <button
              type="button"
              className="rounded border border-decorative px-2 py-1 text-xs"
              onClick={doAbort}
              aria-label="Dừng queue"
            >
              Dừng
            </button>
          )}
        </div>
      </div>
      {showPicker && (
        <div className="rounded border border-decorative p-2">
          <OfferPicker onAppend={appendFromPicker} />
        </div>
      )}
      {rows.length > 0 && (
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-decorative text-left text-secondary">
              <th className="px-2 py-1">Domain</th>
              <th className="px-2 py-1">Status</th>
              <th className="px-2 py-1">NQC</th>
              <th className="px-2 py-1">Visits/mo</th>
              <th className="px-2 py-1">Trend</th>
              <th className="px-2 py-1"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.domain} className="border-b border-decorative">
                <td className="px-2 py-1 font-mono">{r.domain}</td>
                <td className="px-2 py-1">{r.status}</td>
                <td className="px-2 py-1 tabular-nums">{r.adsAdvertiserCount ?? '—'}</td>
                <td className="px-2 py-1 tabular-nums">{formatVisits(r.monthlyVisits)}</td>
                <td className="px-2 py-1">{trendGlyph(r.trend)}</td>
                <td className="px-2 py-1">
                  <button
                    type="button"
                    className="text-link hover:underline disabled:opacity-40"
                    onClick={() => onSingleDomain(r.domain)}
                    disabled={r.status !== 'ok'}
                  >
                    Xem chi tiết
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

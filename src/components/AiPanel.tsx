'use client';

import { useEffect, useState } from 'react';

type Provider = 'claude' | 'gemini' | 'openai';
type Kind = 'HEALTH' | 'BUDGET' | 'ANOMALY' | 'SUMMARY';

type ProvidersResponse = {
  ok: boolean;
  providers: Array<{ name: Provider; available: boolean; models: string[] }>;
};

type InsightResult = {
  summary?: string;
  highlights?: string[];
  risks?: string[];
  actions?: string[];
  scoreOutOf100?: number;
  raw?: unknown;
};

type ApiResponse = {
  ok: boolean;
  insight?: InsightResult;
  meta?: { provider: string; model: string; tokensIn?: number; tokensOut?: number };
  error?: string;
};

type AccountOption = { cid: string; accountName?: string | null };

export default function AiPanel({ accounts }: { accounts: AccountOption[] }) {
  const [providers, setProviders] = useState<ProvidersResponse['providers']>([]);
  const [providerId, setProviderId] = useState<Provider | 'auto'>('auto');
  const [kind, setKind] = useState<Kind>('HEALTH');
  const [cid, setCid] = useState<string>(accounts[0]?.cid || '');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ApiResponse | null>(null);

  useEffect(() => {
    fetch('/api/ai/providers')
      .then((r) => r.json())
      .then((data: ProvidersResponse) => setProviders(data.providers || []))
      .catch(() => setProviders([]));
  }, []);

  async function analyze() {
    if (!cid) return;
    setLoading(true);
    setResult(null);
    try {
      const res = await fetch(`/api/ai/analyze/${cid}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, provider: providerId === 'auto' ? undefined : providerId }),
      });
      const data: ApiResponse = await res.json();
      setResult(data);
    } catch (err) {
      setResult({ ok: false, error: String((err as Error).message || err) });
    } finally {
      setLoading(false);
    }
  }

  const anyAvailable = providers.some((p) => p.available);

  return (
    <div className="card p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="font-semibold">AI Analysis</div>
        <div className="text-xs muted">
          {anyAvailable ? (
            providers.filter((p) => p.available).map((p) => p.name).join(' · ')
          ) : (
            <span style={{ color: 'var(--data-neg)' }}>Chưa cấu hình AI key</span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-3">
        <label className="text-xs muted">Provider</label>
        <select className="lp-input" value={providerId} onChange={(e) => setProviderId(e.target.value as Provider | 'auto')}>
          <option value="auto">Auto</option>
          {providers.map((p) => (
            <option key={p.name} value={p.name} disabled={!p.available}>
              {p.name}{!p.available ? ' (no key)' : ''}
            </option>
          ))}
        </select>

        <label className="text-xs muted">Kind</label>
        <select className="lp-input" value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
          <option value="HEALTH">Health</option>
          <option value="BUDGET">Budget</option>
          <option value="ANOMALY">Anomaly</option>
          <option value="SUMMARY">Summary</option>
        </select>

        <label className="text-xs muted">Account</label>
        <select className="lp-input" value={cid} onChange={(e) => setCid(e.target.value)} style={{ minWidth: 200 }}>
          {accounts.length === 0 && <option value="">— no accounts —</option>}
          {accounts.map((a) => (
            <option key={a.cid} value={a.cid}>
              {a.cid}{a.accountName ? ` · ${a.accountName}` : ''}
            </option>
          ))}
        </select>

        <button
          className="lp-btn lp-btn-primary"
          onClick={analyze}
          disabled={loading || !cid || !anyAvailable}
        >
          {loading ? 'Analyzing…' : 'Analyze'}
        </button>
      </div>

      {result && (
        <div className="rounded p-3" style={{ background: 'var(--surface)', border: '1px solid var(--border-decorative)' }}>
          {!result.ok ? (
            <div className="text-sm" style={{ color: 'var(--data-neg)' }}>
              Error: {result.error || 'unknown'}
            </div>
          ) : (
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <div className="font-semibold">
                  {kind} · {result.meta?.provider} · {result.meta?.model}
                </div>
                {result.insight?.scoreOutOf100 != null && (
                  <div className="font-mono" style={{
                    color: result.insight.scoreOutOf100 >= 70 ? 'var(--data-pos)' :
                           result.insight.scoreOutOf100 >= 40 ? undefined : 'var(--data-neg)',
                  }}>
                    Score: {result.insight.scoreOutOf100}/100
                  </div>
                )}
              </div>
              {result.insight?.summary && (
                <div>
                  <div className="font-semibold text-xs muted uppercase mb-1">Summary</div>
                  <div>{result.insight.summary}</div>
                </div>
              )}
              {result.insight?.highlights?.length ? (
                <div>
                  <div className="font-semibold text-xs muted uppercase mb-1">Highlights</div>
                  <ul className="list-disc ml-5">{result.insight.highlights.map((h, i) => <li key={i}>{h}</li>)}</ul>
                </div>
              ) : null}
              {result.insight?.risks?.length ? (
                <div>
                  <div className="font-semibold text-xs uppercase mb-1" style={{ color: 'var(--data-neg)' }}>Risks</div>
                  <ul className="list-disc ml-5">{result.insight.risks.map((h, i) => <li key={i}>{h}</li>)}</ul>
                </div>
              ) : null}
              {result.insight?.actions?.length ? (
                <div>
                  <div className="font-semibold text-xs uppercase mb-1" style={{ color: 'var(--data-pos)' }}>Actions</div>
                  <ul className="list-disc ml-5">{result.insight.actions.map((h, i) => <li key={i}>{h}</li>)}</ul>
                </div>
              ) : null}
              {result.meta && (
                <div className="text-xs muted font-mono">
                  tokens: {result.meta.tokensIn ?? '?'} in · {result.meta.tokensOut ?? '?'} out
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

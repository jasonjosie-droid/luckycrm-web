'use client';

// K-MONEY-GRAIN kỳ 4 · δ · Analytics Hub v8 · S8 Ask AI panel (Patch I + Q7 verdict b)
// Multi-provider · effort picker · scope chip · warning chip · DEMO watermark 15% opacity diagonal.

import { useState, useMemo, useCallback, type FormEvent } from 'react';
import type { AhubVariant } from './AnalyticsHubShell';
import type {
  AiEffort,
  AiProviderRow,
  AiScopeId,
  AiScopeRow,
} from '@/lib/analytics-hub/ai-providers.d.mts';

export type AiPanelProps = {
  variant: AhubVariant;
  providers: readonly AiProviderRow[];
  scopes: readonly AiScopeRow[];
  defaultProviderId: string;
  askEndpoint?: string;               // default /api/analytics-hub/ai-ask
  warningChipLabel?: string;          // Q7 verdict b · PII warning UI
  demoWatermarkLabel?: string;        // Patch I · "DEMO — không phải dữ liệu thật"
  subPickerHint?: string;             // e.g. "Chọn Offer / CID / Khoản mục"
};

export function AiPanel(props: AiPanelProps) {
  const [providerId, setProviderId] = useState(props.defaultProviderId);
  const [effort, setEffort] = useState<AiEffort>('med');
  const [scopeId, setScopeId] = useState<AiScopeId>('ky');
  const [subId, setSubId] = useState<string>('');
  const [prompt, setPrompt] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);
  const [demo, setDemo] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const provider = useMemo(
    () => props.providers.find((p) => p.id === providerId) ?? props.providers[0],
    [props.providers, providerId],
  );
  const activeScope = useMemo(
    () => props.scopes.find((s) => s.id === scopeId) ?? props.scopes[0],
    [props.scopes, scopeId],
  );

  const submit = useCallback(
    async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (!prompt.trim()) return;
      setLoading(true);
      setError(null);
      setAnswer(null);
      try {
        const res = await fetch(props.askEndpoint ?? '/api/analytics-hub/ai-ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            providerId: provider.id,
            effort,
            scopeId,
            subId: activeScope.needsSubPicker && subId ? subId : undefined,
            prompt: prompt.trim(),
          }),
        });
        const json = (await res.json()) as { ok: boolean; error?: string; answer?: string; demo?: boolean };
        if (!res.ok || !json.ok) throw new Error(json.error ?? 'unknown error');
        setAnswer(json.answer ?? '');
        setDemo(!!json.demo);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'lỗi không xác định');
      } finally {
        setLoading(false);
      }
    },
    [activeScope.needsSubPicker, effort, prompt, provider.id, props.askEndpoint, scopeId, subId],
  );

  const warning =
    props.warningChipLabel ??
    'Câu hỏi có thể chứa dữ liệu nhạy cảm · LKCRM đã che số kỳ ký + số điện thoại trước khi gửi AI.';
  const demoLabel = props.demoWatermarkLabel ?? 'DEMO — không phải dữ liệu thật';

  return (
    <form className="ahub-ai" onSubmit={submit}>
      <div className="ahub-ai-controls">
        <label className="ahub-ai-field">
          <span className="ahub-ai-label">Nhà cung cấp</span>
          <select
            className="ahub-ai-select"
            value={providerId}
            onChange={(e) => setProviderId(e.target.value)}
          >
            {props.providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.displayName}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="ahub-ai-field ahub-ai-effort">
          <legend className="ahub-ai-label">Nỗ lực</legend>
          {(['low', 'med', 'high', 'max'] as const).map((e) => (
            <label key={e} className="ahub-ai-effort-radio">
              <input
                type="radio"
                name="ahub-ai-effort"
                value={e}
                checked={effort === e}
                onChange={() => setEffort(e)}
              />
              <span>{e === 'low' ? 'Thấp' : e === 'med' ? 'Vừa' : e === 'high' ? 'Cao' : 'Tối đa'}</span>
            </label>
          ))}
        </fieldset>
        <label className="ahub-ai-field">
          <span className="ahub-ai-label">Lát cắt</span>
          <select
            className="ahub-ai-select"
            value={scopeId}
            onChange={(e) => setScopeId(e.target.value as AiScopeId)}
          >
            {props.scopes.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        {activeScope.needsSubPicker ? (
          <label className="ahub-ai-field">
            <span className="ahub-ai-label">Chọn cụ thể</span>
            <input
              type="text"
              className="ahub-ai-input"
              value={subId}
              onChange={(e) => setSubId(e.target.value)}
              placeholder={props.subPickerHint ?? 'Nhập id / code'}
            />
          </label>
        ) : null}
      </div>
      <p className="ahub-ai-warning" role="note">{warning}</p>
      <label className="ahub-ai-field ahub-ai-prompt">
        <span className="ahub-ai-label">Câu hỏi</span>
        <textarea
          className="ahub-ai-textarea"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          maxLength={4000}
          rows={4}
          placeholder="Ví dụ: Tại sao Net kỳ này giảm mạnh so với tháng trước?"
        />
      </label>
      <button type="submit" className="ahub-ai-submit" disabled={loading || !prompt.trim()}>
        {loading ? 'Đang hỏi…' : 'Hỏi AI'}
      </button>
      {error ? <p className="ahub-ai-error" role="alert">{error}</p> : null}
      {answer ? (
        <div className="ahub-ai-answer" data-demo={demo ? 'true' : 'false'}>
          {demo ? (
            <span className="ahub-ai-demo-watermark" aria-hidden="true">{demoLabel}</span>
          ) : null}
          <p className="ahub-ai-answer-text">{answer}</p>
        </div>
      ) : null}
    </form>
  );
}

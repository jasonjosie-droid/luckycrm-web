'use client';

// K-MONEY-GRAIN kỳ 4 · δ · Analytics Hub v8 · S8 Ask AI panel (Patch I + Q7 verdict b)
// HF-2 (D445 · canonical Analytics-Hub-v8-canonical.dc.html lines 444-535 bit-for-bit):
// custom popovers (no native select / radio controls) · scope + sub (searchable) + model (up) + effort (up)
// · gradient send · guard notice · idle / busy / answer (ctx chip + DEMO watermark + mini-table).
// Q7 verdict b history: the kỳ 4 δ warning chip copy 'Câu hỏi có thể chứa dữ liệu nhạy cảm ·
// LKCRM đã che số kỳ ký + số điện thoại trước khi gửi AI.' is SUPERSEDED by the canonical
// guard notice copy below (server-side PII mask + hardened prompt unchanged in ai-ask route).

import { useState, useMemo, useCallback, type KeyboardEvent } from 'react';
import { MSIcon } from '@/components/shell/icons';
import { MONEY_LABELS } from '@/lib/field-registry';
import type { AhubVariant } from './AnalyticsHubShell';
import {
  AI_DEFAULT_EFFORT,
  AI_DEFAULT_SCOPE_ID,
  AI_DEFAULT_SUB,
  AI_DEMO_ANSWER,
  AI_EFFORTS,
  effortLabel,
  subOptionsForScope,
} from '@/lib/analytics-hub/ai-providers.mjs';
import type {
  AiDemoRow,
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
  warningChipLabel?: string;          // Q7 · guard notice copy (canonical default)
  demoWatermarkLabel?: string;        // Patch I · "DEMO — không phải dữ liệu thật"
};

type OpenMenu = 'scope' | 'sub' | 'model' | 'effort' | null;

type AiAnswer = {
  ctx: string;
  text: string;
  rows: readonly AiDemoRow[];
  demo: boolean;
};

const GUARD_NOTICE = 'AI có thể sai — kiểm chứng với số ở S2–S6 (Q7)';
const DEMO_LABEL = 'DEMO — không phải dữ liệu thật';

function MenuItem(props: { active: boolean; label: string; onPick: () => void }) {
  return (
    <button
      type="button"
      className="ahub-ai-menu-item"
      data-active={props.active ? 'true' : undefined}
      onClick={props.onPick}
    >
      <MSIcon name="check" size={14} className="ahub-ai-menu-check" data-on={props.active ? 'true' : 'false'} />
      {props.label}
    </button>
  );
}

export function AiPanel(props: AiPanelProps) {
  const [providerId, setProviderId] = useState(props.defaultProviderId);
  const [effort, setEffort] = useState<AiEffort>(AI_DEFAULT_EFFORT);
  const [scopeId, setScopeId] = useState<AiScopeId>(AI_DEFAULT_SCOPE_ID);
  const [sub, setSub] = useState<string | null>(AI_DEFAULT_SUB);
  const [subQuery, setSubQuery] = useState('');
  const [open, setOpen] = useState<OpenMenu>(null);
  const [prompt, setPrompt] = useState('');
  const [answer, setAnswer] = useState<AiAnswer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const provider = useMemo(
    () => props.providers.find((p) => p.id === providerId) ?? props.providers[0],
    [props.providers, providerId],
  );
  const scopeLabel = useMemo(
    () => props.scopes.find((s) => s.id === scopeId)?.label ?? 'Toàn kỳ',
    [props.scopes, scopeId],
  );
  const subOpts = useMemo(() => subOptionsForScope(scopeId), [scopeId]);
  const hasSub = subOpts.length > 0;
  const filteredSub = useMemo(() => {
    const q = subQuery.trim().toLowerCase();
    return subOpts.filter((s) => s.toLowerCase().includes(q));
  }, [subOpts, subQuery]);

  const toggle = useCallback((menu: Exclude<OpenMenu, null>) => {
    setSubQuery('');
    setOpen((cur) => (cur === menu ? null : menu));
  }, []);

  const pickScope = useCallback((id: AiScopeId) => {
    setScopeId(id);
    setSub(subOptionsForScope(id)[0] ?? null);
    setOpen(null);
  }, []);

  const send = useCallback(async () => {
    const q = prompt.trim();
    if (!q || busy) return;
    setBusy(true);
    setError(null);
    setAnswer(null);
    const ctx =
      'Phạm vi: ' + scopeLabel + (sub ? ' · ' + sub : '') +
      ' — ' + provider.displayName + ' · ' + effortLabel(effort);
    try {
      const res = await fetch(props.askEndpoint ?? '/api/analytics-hub/ai-ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerId: provider.id,
          effort,
          scopeId,
          subId: hasSub && sub ? sub : undefined,
          prompt: q,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        error?: string;
        answer?: string;
        rows?: AiDemoRow[];
        demo?: boolean;
      };
      if (!res.ok || !json.ok) throw new Error(json.error ?? 'unknown error');
      const demo = !!json.demo;
      setAnswer(
        demo
          ? { ctx, text: AI_DEMO_ANSWER.text, rows: AI_DEMO_ANSWER.rows, demo }
          : { ctx, text: json.answer ?? '', rows: json.rows ?? [], demo },
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'lỗi không xác định');
    } finally {
      setBusy(false);
    }
  }, [busy, effort, hasSub, prompt, props.askEndpoint, provider.displayName, provider.id, scopeId, scopeLabel, sub]);

  const onKey = useCallback(
    (e: KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        void send();
      }
    },
    [send],
  );

  const warning = props.warningChipLabel ?? GUARD_NOTICE;
  const demoLabel = props.demoWatermarkLabel ?? DEMO_LABEL;
  const idle = !busy && !answer;

  return (
    <div className="ahub-ai">
      <div className="ahub-ai-topbar" />
      <div className="ahub-ai-body" data-comment-anchor="eddf2d85f2-div">
        <div className="ahub-ai-context" data-noprint="1">
          <span className="ahub-ai-context-label">
            <MSIcon name="tune" size={15} /> NGỮ CẢNH
          </span>
          <div className="ahub-ai-dd">
            <button type="button" className="ahub-ai-ddbtn" onClick={() => toggle('scope')}>
              <MSIcon name="filter_alt" size={15} className="ahub-ai-ddbtn-ico" /> Phạm vi: {scopeLabel}{' '}
              <MSIcon name="expand_more" size={15} className="ahub-ai-ddbtn-chev" />
            </button>
            {open === 'scope' ? (
              <div className="ahub-ai-menu">
                {props.scopes.map((s) => (
                  <MenuItem key={s.id} active={s.id === scopeId} label={s.label} onPick={() => pickScope(s.id)} />
                ))}
              </div>
            ) : null}
          </div>
          {hasSub ? (
            <div className="ahub-ai-dd">
              <button
                type="button"
                className="ahub-ai-ddbtn"
                onClick={() => toggle('sub')}
                data-comment-anchor="dd2936fa40-button"
              >
                Mục: {sub ?? '—'}{' '}
                <MSIcon name="expand_more" size={15} className="ahub-ai-ddbtn-chev" />
              </button>
              {open === 'sub' ? (
                <div className="ahub-ai-menu">
                  <div className="ahub-ai-menu-search">
                    <MSIcon name="search" size={15} className="ahub-ai-ddbtn-chev" />
                    <input
                      className="ahub-ai-menu-search-input"
                      value={subQuery}
                      onChange={(e) => setSubQuery(e.target.value)}
                      placeholder="Gõ để tìm mục…"
                      autoFocus
                    />
                  </div>
                  {filteredSub.map((s) => (
                    <MenuItem
                      key={s}
                      active={s === sub}
                      label={s}
                      onPick={() => {
                        setSub(s);
                        setSubQuery('');
                        setOpen(null);
                      }}
                    />
                  ))}
                  {filteredSub.length === 0 ? <div className="ahub-ai-menu-empty">Không có mục khớp</div> : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
        <textarea
          className="ahub-ai-textarea"
          data-noprint="1"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={onKey}
          maxLength={4000}
          placeholder="Viết câu hỏi về số liệu kỳ này…"
        />
        <div className="ahub-ai-controls-row" data-noprint="1">
          <div className="ahub-ai-dd">
            <button
              type="button"
              className="ahub-ai-ddbtn"
              onClick={() => toggle('model')}
              data-comment-anchor="4ffe73ad3f-button"
            >
              <MSIcon name="neurology" size={15} className="ahub-ai-ddbtn-ico" /> {provider.displayName}{' '}
              <MSIcon name="expand_more" size={15} className="ahub-ai-ddbtn-chev" />
            </button>
            {open === 'model' ? (
              <div className="ahub-ai-menu ahub-ai-menu--up">
                {props.providers.map((p) => (
                  <MenuItem
                    key={p.id}
                    active={p.id === provider.id}
                    label={p.displayName}
                    onPick={() => {
                      setProviderId(p.id);
                      setOpen(null);
                    }}
                  />
                ))}
              </div>
            ) : null}
          </div>
          <div className="ahub-ai-dd">
            <button
              type="button"
              className="ahub-ai-ddbtn"
              onClick={() => toggle('effort')}
              data-comment-anchor="077d552700-button"
            >
              <MSIcon name="speed" size={15} className="ahub-ai-ddbtn-ico" /> {effortLabel(effort)}{' '}
              <MSIcon name="expand_more" size={15} className="ahub-ai-ddbtn-chev" />
            </button>
            {open === 'effort' ? (
              <div className="ahub-ai-menu ahub-ai-menu--up">
                {AI_EFFORTS.map((e) => (
                  <MenuItem
                    key={e}
                    active={e === effort}
                    label={effortLabel(e)}
                    onPick={() => {
                      setEffort(e);
                      setOpen(null);
                    }}
                  />
                ))}
              </div>
            ) : null}
          </div>
          <button type="button" className="ahub-ai-submit" onClick={() => void send()}>
            <MSIcon name="auto_awesome" size={15} /> Gửi
          </button>
        </div>
        <div className="ahub-ai-warning" role="note">
          <MSIcon name="info" size={13} /> {warning}
        </div>
        {error ? <p className="ahub-ai-error" role="alert">{error}</p> : null}
        {idle ? <div className="ahub-ai-idle">Ví dụ: &quot;Vì sao {MONEY_LABELS.totalAds.label} tháng này tăng mạnh?&quot;</div> : null}
        {busy ? (
          <div className="ahub-ai-busy">
            <MSIcon name="auto_awesome" size={16} /> Đang phân tích…
          </div>
        ) : null}
        {answer ? (
          <div className="ahub-ai-answer" data-demo={answer.demo ? 'true' : 'false'}>
            {answer.ctx ? <div className="ahub-ai-answer-ctx-chip">{answer.ctx}</div> : null}
            {answer.demo ? (
              <div className="ahub-ai-demo-watermark" aria-hidden="true">
                <span className="ahub-ai-demo-watermark-text">{demoLabel}</span>
              </div>
            ) : null}
            <div className="ahub-ai-answer-text">{answer.text}</div>
            {answer.rows.length > 0 ? (
              <div className="ahub-ai-table">
                <div className="ahub-ai-table-head">
                  <span>CID</span>
                  <span className="ahub-ai-table-r">Δ CHI</span>
                  <span className="ahub-ai-table-r">%TĂNG</span>
                </div>
                {answer.rows.map((r) => (
                  <div key={r.a} className="ahub-ai-table-row">
                    <span>{r.a}</span>
                    <span className="ahub-ai-table-b">{r.b}</span>
                    <span className="ahub-ai-table-c">{r.c}</span>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

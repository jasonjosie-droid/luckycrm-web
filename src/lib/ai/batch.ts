// Gemini Batch API (async, ~50% cheaper, ≤24h) — port từ LuckyAds lib/llm.js.
// Wire-format v1beta inline batchGenerateContent + defensive parse.
// Persistence: CampaignBatchJob table resume qua restart (alarm-style poll).

import { fetchWithTimeout, httpError } from './core';

export type BatchRequest = { request: unknown; metadata: { key: string } };

export type BatchSubmitResult = { name: string; raw: unknown };
export type BatchPollResult = {
  state: string;
  done: boolean;
  succeeded: boolean;
  responses: Array<{ key: string; text: string; error: string }>;
  raw: unknown;
};

const BATCH_TERMINAL = /SUCCEEDED|FAILED|CANCELLED|EXPIRED/;

// Build 1 inline batch entry — request body giống sync call cùng model.
export function geminiBatchItem(key: string, system: string, userText: string, generationConfig: object): BatchRequest {
  return {
    request: {
      system_instruction: { parts: [{ text: system }] },
      contents: [{ parts: [{ text: userText }] }],
      generationConfig,
    },
    metadata: { key },
  };
}

export async function submitGeminiBatch(opts: { model: string; apiKey: string; requests: BatchRequest[]; displayName?: string }): Promise<BatchSubmitResult> {
  if (!opts.apiKey) throw new Error('Chưa có Gemini API key.');
  const res = await fetchWithTimeout(
    `https://generativelanguage.googleapis.com/v1beta/models/${opts.model}:batchGenerateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': opts.apiKey },
      body: JSON.stringify({ batch: { display_name: opts.displayName || 'lkcrm-bulk', input_config: { requests: { requests: opts.requests } } } }),
    },
  );
  if (!res.ok) throw httpError('GeminiBatch', res.status, await res.text().catch(() => ''), res.headers.get('retry-after'));
  const data = await res.json();
  const name = data?.name || data?.batch?.name || data?.metadata?.name || '';
  if (!name) throw new Error(`Batch submit không trả tên job: ${JSON.stringify(data).slice(0, 300)}`);
  return { name, raw: data };
}

function geminiCandidateText(candidate: { content?: { parts?: Array<{ text?: string }> } } | undefined): string {
  return candidate?.content?.parts?.map((p) => p.text).join('') || '';
}

export async function pollGeminiBatch(opts: { apiKey: string; name: string }): Promise<BatchPollResult> {
  const res = await fetchWithTimeout(
    `https://generativelanguage.googleapis.com/v1beta/${opts.name}`,
    { method: 'GET', headers: { 'x-goog-api-key': opts.apiKey } },
  );
  if (!res.ok) throw httpError('GeminiBatchPoll', res.status, await res.text().catch(() => ''), res.headers.get('retry-after'));
  const data = await res.json();
  const state = String(data?.metadata?.state || data?.state || data?.batch?.state || '');
  const done = data?.done === true || BATCH_TERMINAL.test(state);
  const inlinedRoot = data?.response?.inlinedResponses?.inlinedResponses
    || data?.response?.inlinedResponses
    || data?.batch?.output?.inlinedResponses?.inlinedResponses
    || data?.batch?.output?.inlinedResponses
    || [];
  const responses = (Array.isArray(inlinedRoot) ? inlinedRoot : []).map((entry: {
    metadata?: { key?: string };
    key?: string;
    response?: { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }> };
    error?: { message?: string };
  }) => {
    const key = entry?.metadata?.key || entry?.key || '';
    const text = geminiCandidateText(entry?.response?.candidates?.[0]);
    const finishReason = entry?.response?.candidates?.[0]?.finishReason || '?';
    const error = entry?.error?.message || (!text ? `rỗng (finishReason ${finishReason})` : '');
    return { key, text, error };
  });
  const succeeded = /SUCCEEDED/.test(state) || (done && !/FAILED|CANCELLED|EXPIRED/.test(state) && responses.length > 0);
  return { state, done, succeeded, responses, raw: data };
}

export async function cancelGeminiBatch(opts: { apiKey: string; name: string }): Promise<void> {
  try {
    await fetchWithTimeout(`https://generativelanguage.googleapis.com/v1beta/${opts.name}:cancel`, {
      method: 'POST',
      headers: { 'x-goog-api-key': opts.apiKey },
    });
  } catch { /* best-effort */ }
}

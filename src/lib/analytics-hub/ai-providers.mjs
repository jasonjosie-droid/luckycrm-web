// K-MONEY-GRAIN kỳ 4 · δ · Analytics Hub v8 S8 AI panel provider registry
// D361/D386 pattern · add row = add provider · single source-of-truth for S8 dropdown.
// PROVIDERS uses existing @/lib/ai/providers wire ids (claude/gemini/openai) mapped
// per-model so S8 endpoint can dispatch through generateInsight without new plumbing.

export const AI_EFFORTS = ['low', 'med', 'high', 'max'];

// isDefault:true row rendered first + selected on mount.
export const AI_PROVIDERS = [
  { id: 'claude-sonnet-5',              wire: 'claude', model: 'claude-sonnet-5',              displayName: 'Claude Sonnet 5',    defaultEffort: 'med',  isDefault: true },
  { id: 'claude-opus-4-8',              wire: 'claude', model: 'claude-opus-4-8',              displayName: 'Claude Opus 4.8',    defaultEffort: 'high' },
  { id: 'claude-opus-4-7',              wire: 'claude', model: 'claude-opus-4-7',              displayName: 'Claude Opus 4.7',    defaultEffort: 'high' },
  { id: 'claude-haiku-4-5-20251001',    wire: 'claude', model: 'claude-haiku-4-5-20251001',    displayName: 'Claude Haiku 4.5',   defaultEffort: 'low'  },
  { id: 'gpt-5',                        wire: 'openai', model: 'gpt-5',                        displayName: 'GPT-5',              defaultEffort: 'med'  },
  { id: 'gpt-4o',                       wire: 'openai', model: 'gpt-4o',                       displayName: 'GPT-4o',             defaultEffort: 'med'  },
  { id: 'gpt-4o-mini',                  wire: 'openai', model: 'gpt-4o-mini',                  displayName: 'GPT-4o mini',        defaultEffort: 'low'  },
  { id: 'gemini-3',                     wire: 'gemini', model: 'gemini-3',                     displayName: 'Gemini 3',           defaultEffort: 'high' },
  { id: 'gemini-2-5-pro',               wire: 'gemini', model: 'gemini-2.5-pro',               displayName: 'Gemini 2.5 Pro',     defaultEffort: 'high' },
  { id: 'gemini-2-5-flash',             wire: 'gemini', model: 'gemini-2.5-flash',             displayName: 'Gemini 2.5 Flash',   defaultEffort: 'low'  },
];

// Scope chip options for S8 (Toàn kỳ · Khoản mục · Offer · CID).
export const AI_SCOPES = [
  { id: 'ky',      label: 'Toàn kỳ',    needsSubPicker: false },
  { id: 'kmuc',    label: 'Khoản mục',  needsSubPicker: true  },
  { id: 'offer',   label: 'Offer',      needsSubPicker: true  },
  { id: 'cid',     label: 'CID',        needsSubPicker: true  },
];

export function providerById(id) {
  return AI_PROVIDERS.find((p) => p.id === id) ?? null;
}

export function defaultProvider() {
  return AI_PROVIDERS.find((p) => p.isDefault) ?? AI_PROVIDERS[0];
}

export function isValidEffort(v) {
  return typeof v === 'string' && AI_EFFORTS.includes(v);
}

export function isValidScopeId(v) {
  return typeof v === 'string' && AI_SCOPES.some((s) => s.id === v);
}

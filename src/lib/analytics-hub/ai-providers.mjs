// K-MONEY-GRAIN kỳ 4 · δ · Analytics Hub v8 S8 AI panel provider registry
// D361/D386 pattern · add row = add provider · single source-of-truth for S8 dropdown.
// PROVIDERS uses existing @/lib/ai/providers wire ids (claude/gemini/openai) mapped
// per-model so S8 endpoint can dispatch through generateInsight without new plumbing.
// HF-2 (D445 · canonical Analytics-Hub-v8-canonical.dc.html bit-for-bit): 8 models
// in canonical order · scopes all/km/offer/cid · SUBOPTS · effort labels · demo answer.

// Wire-safe effort ids (route validates these) · display labels are canonical EFFORTS.
export const AI_EFFORTS = ['low', 'med', 'high', 'max'];
export const AI_EFFORT_LABELS = { low: 'Low', med: 'Medium', high: 'High', max: 'Max' };
export const AI_DEFAULT_EFFORT = 'med';

// isDefault:true row rendered first + selected on mount. displayName = canonical MODELS verbatim.
export const AI_PROVIDERS = [
  { id: 'claude-sonnet-4-5',  wire: 'claude', model: 'claude-sonnet-4-5',  displayName: 'Claude Sonnet 4.5',  defaultEffort: 'med',  isDefault: true },
  { id: 'claude-opus-4-1',    wire: 'claude', model: 'claude-opus-4-1',    displayName: 'Claude Opus 4.1',    defaultEffort: 'high' },
  { id: 'claude-haiku-4',     wire: 'claude', model: 'claude-haiku-4',     displayName: 'Claude Haiku 4',     defaultEffort: 'low'  },
  { id: 'gpt-5',              wire: 'openai', model: 'gpt-5',              displayName: 'GPT-5',              defaultEffort: 'med'  },
  { id: 'gpt-5-mini',         wire: 'openai', model: 'gpt-5-mini',         displayName: 'GPT-5 mini',         defaultEffort: 'low'  },
  { id: 'o4-mini',            wire: 'openai', model: 'o4-mini',            displayName: 'o4-mini',            defaultEffort: 'med'  },
  { id: 'gemini-2-5-pro',     wire: 'gemini', model: 'gemini-2.5-pro',     displayName: 'Gemini 2.5 Pro',     defaultEffort: 'high' },
  { id: 'gemini-2-5-flash',   wire: 'gemini', model: 'gemini-2.5-flash',   displayName: 'Gemini 2.5 Flash',   defaultEffort: 'low'  },
];

// Scope options for S8 (canonical SCOPES line 565) · 'km' is the default scope.
export const AI_SCOPES = [
  { id: 'all',   label: 'Toàn kỳ',   needsSubPicker: false },
  { id: 'km',    label: 'Khoản mục', needsSubPicker: true  },
  { id: 'offer', label: 'Offer',     needsSubPicker: true  },
  { id: 'cid',   label: 'CID',       needsSubPicker: true  },
];
export const AI_DEFAULT_SCOPE_ID = 'km';
// canonical initial state line 559: aiScope 'km' · aiSub 'Total Ads' (pickScope later uses subs[0]).
export const AI_DEFAULT_SUB = 'Total Ads';

// Sub-options per scope (canonical SUBOPTS line 566-568) · 'all' has none.
export const AI_SUBOPTS = {
  all: [],
  km: ['Hoa hồng', 'Total Ads', 'Total Pay', 'Tax + Fee', 'OpCost'],
  offer: ['Offer TTBINH-01', 'Offer EVER-L02', 'Offer ECOM-B07', 'Offer FIN-K11', 'Offer HEALTH-M04'],
  cid: ['CID 12345', 'CID 67890', 'CID 24680', 'CID 13579'],
};

// Hardwired DEMO answer (canonical aiSend line 732-735) · Patch I watermark applies.
// SHIP-DEBT (K-CAMPAIGN-PAY kỳ 5): replaced by real provider dispatch output.
export const AI_DEMO_ANSWER = {
  text: 'Total Ads tăng +$26,490 chủ yếu từ 3 CID topup giữa kỳ — CID 12345 chiếm 50% mức tăng, trùng thời điểm test mẫu mới cho HEALTH-M04 (ROI đang âm). Đối chiếu S4 hàng Total Ads và cảnh báo #1.',
  rows: [
    { a: 'CID 12345', b: '+$13,340', c: '50%' },
    { a: 'CID 67890', b: '+$7,820',  c: '30%' },
    { a: 'CID 24680', b: '+$3,110',  c: '12%' },
  ],
};

export function providerById(id) {
  return AI_PROVIDERS.find((p) => p.id === id) ?? null;
}

export function defaultProvider() {
  return AI_PROVIDERS.find((p) => p.isDefault) ?? AI_PROVIDERS[0];
}

export function isValidEffort(v) {
  return typeof v === 'string' && AI_EFFORTS.includes(v);
}

export function effortLabel(v) {
  return AI_EFFORT_LABELS[v] ?? AI_EFFORT_LABELS[AI_DEFAULT_EFFORT];
}

export function isValidScopeId(v) {
  return typeof v === 'string' && AI_SCOPES.some((s) => s.id === v);
}

export function subOptionsForScope(scopeId) {
  return AI_SUBOPTS[scopeId] ?? [];
}

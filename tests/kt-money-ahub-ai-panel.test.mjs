// K-MONEY-GRAIN kỳ 4 · δ · S8 AI panel + registry + endpoint · static source-truth.
// HF-2 (D445 · canonical Analytics-Hub-v8-canonical.dc.html bit-for-bit) · UNION bump:
// custom popovers (no native <select>) · 8 canonical models · scopes all/km/offer/cid
// · SUBOPTS · effort labels Low/Medium/High/Max · guard notice copy · demo answer + mini-table.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_PROVIDERS,
  AI_SCOPES,
  AI_EFFORTS,
  AI_EFFORT_LABELS,
  AI_DEFAULT_EFFORT,
  AI_DEFAULT_SCOPE_ID,
  AI_DEFAULT_SUB,
  AI_SUBOPTS,
  AI_DEMO_ANSWER,
  defaultProvider,
  providerById,
  effortLabel,
  isValidEffort,
  isValidScopeId,
  subOptionsForScope,
} from '../src/lib/analytics-hub/ai-providers.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const ai = read('src/components/analytics-hub/AiPanel.tsx');
const route = read('src/app/api/analytics-hub/ai-ask/route.ts');
const css = read('src/app/(dash)/analytics-hub/analytics-hub-v8.css');
const s8css = css.slice(css.indexOf('/* ─── S8 · AI panel'), css.indexOf('/* ─── Anchor rail'));

test('registry · exactly 8 canonical models in canonical order · Claude Sonnet 4.5 default first', () => {
  assert.deepEqual(
    AI_PROVIDERS.map((p) => p.displayName),
    ['Claude Sonnet 4.5', 'Claude Opus 4.1', 'Claude Haiku 4', 'GPT-5', 'GPT-5 mini', 'o4-mini', 'Gemini 2.5 Pro', 'Gemini 2.5 Flash'],
  );
  const first = defaultProvider();
  assert.equal(first.id, 'claude-sonnet-4-5');
  assert.equal(first.isDefault, true);
  assert.equal(AI_PROVIDERS[0].id, first.id);
  assert.deepEqual([...new Set(AI_PROVIDERS.map((p) => p.wire))].sort(), ['claude', 'gemini', 'openai']);
});

test('registry · 4 effort ids (low/med/high/max) + canonical labels Low/Medium/High/Max · default Medium', () => {
  assert.deepEqual([...AI_EFFORTS], ['low', 'med', 'high', 'max']);
  assert.deepEqual(AI_EFFORTS.map((e) => AI_EFFORT_LABELS[e]), ['Low', 'Medium', 'High', 'Max']);
  assert.equal(AI_DEFAULT_EFFORT, 'med');
  assert.equal(effortLabel('med'), 'Medium');
  assert.equal(effortLabel('nope'), 'Medium');
});

test('registry · scopes all/km/offer/cid with canonical labels · km default · SUBOPTS 0/5/5/4', () => {
  assert.deepEqual(AI_SCOPES.map((s) => s.id), ['all', 'km', 'offer', 'cid']);
  assert.deepEqual(AI_SCOPES.map((s) => s.label), ['Toàn kỳ', 'Khoản mục', 'Offer', 'CID']);
  assert.equal(AI_DEFAULT_SCOPE_ID, 'km');
  assert.equal(AI_SCOPES.find((s) => s.id === 'all').needsSubPicker, false);
  assert.equal(AI_SCOPES.find((s) => s.id === 'offer').needsSubPicker, true);
  assert.deepEqual([...AI_SUBOPTS.all], []);
  assert.deepEqual([...AI_SUBOPTS.km], ['Hoa hồng', 'Total Ads', 'Total Pay', 'Tax + Fee', 'OpCost']);
  assert.deepEqual([...AI_SUBOPTS.offer], ['Offer TTBINH-01', 'Offer EVER-L02', 'Offer ECOM-B07', 'Offer FIN-K11', 'Offer HEALTH-M04']);
  assert.deepEqual([...AI_SUBOPTS.cid], ['CID 12345', 'CID 67890', 'CID 24680', 'CID 13579']);
  assert.deepEqual([...subOptionsForScope('galaxy')], []);
  assert.equal(subOptionsForScope('km')[0], 'Hoa hồng');
  assert.equal(AI_DEFAULT_SUB, 'Total Ads');
});

test('registry · demo answer hardwired · canonical text + 3 CID rows', () => {
  assert.match(AI_DEMO_ANSWER.text, /^Total Ads tăng \+\$26,490 chủ yếu từ 3 CID topup giữa kỳ — CID 12345 chiếm 50% mức tăng/);
  assert.match(AI_DEMO_ANSWER.text, /Đối chiếu S4 hàng Total Ads và cảnh báo #1\.$/);
  assert.deepEqual(AI_DEMO_ANSWER.rows.map((r) => [r.a, r.b, r.c]), [
    ['CID 12345', '+$13,340', '50%'],
    ['CID 67890', '+$7,820', '30%'],
    ['CID 24680', '+$3,110', '12%'],
  ]);
});

test('registry · providerById + validators', () => {
  assert.equal(providerById('claude-sonnet-4-5').wire, 'claude');
  assert.equal(providerById('gpt-5-mini').wire, 'openai');
  assert.equal(providerById('o4-mini').wire, 'openai');
  assert.equal(providerById('claude-sonnet-5'), null);
  assert.equal(providerById('nope'), null);
  assert.equal(isValidEffort('med'), true);
  assert.equal(isValidEffort('extreme'), false);
  assert.equal(isValidScopeId('cid'), true);
  assert.equal(isValidScopeId('kmuc'), false);
  assert.equal(isValidScopeId('galaxy'), false);
});

test('AiPanel · client component ("use client" directive at top)', () => {
  assert.ok(ai.startsWith("'use client'"));
});

test('AiPanel · no native <select> / radio / free-text sub input · 4 custom popovers (scope · sub · model · effort)', () => {
  assert.doesNotMatch(ai, /<select/);
  assert.doesNotMatch(ai, /type="radio"/);
  assert.doesNotMatch(ai, /Nỗ lực|Lát cắt|Nhà cung cấp|Chọn cụ thể/);
  assert.equal((ai.match(/className="ahub-ai-ddbtn"/g) ?? []).length, 4);
  assert.match(ai, /toggle\('scope'\)/);
  assert.match(ai, /toggle\('sub'\)/);
  assert.match(ai, /toggle\('model'\)/);
  assert.match(ai, /toggle\('effort'\)/);
  // mutually-exclusive open state (canonical toggleX closes the other three)
  assert.match(ai, /useState<OpenMenu>\(null\)/);
  // canonical initial state line 559: aiScope 'km' · aiSub 'Total Ads'
  assert.match(ai, /useState<AiScopeId>\(AI_DEFAULT_SCOPE_ID\)/);
  assert.match(ai, /useState<string \| null>\(AI_DEFAULT_SUB\)/);
});

test('AiPanel · canonical DOM: topbar + body anchor + context toolbar + NGỮ CẢNH label + icons', () => {
  assert.match(ai, /className="ahub-ai-topbar"/);
  assert.match(ai, /className="ahub-ai-body" data-comment-anchor="eddf2d85f2-div"/);
  assert.match(ai, /className="ahub-ai-context" data-noprint="1"/);
  assert.match(ai, /<MSIcon name="tune" size=\{15\} \/> NGỮ CẢNH/);
  assert.match(ai, /<MSIcon name="filter_alt" size=\{15\} className="ahub-ai-ddbtn-ico" \/> Phạm vi: \{scopeLabel\}/);
  assert.match(ai, /<MSIcon name="neurology" size=\{15\} className="ahub-ai-ddbtn-ico" \/> \{provider\.displayName\}/);
  assert.match(ai, /<MSIcon name="speed" size=\{15\} className="ahub-ai-ddbtn-ico" \/> \{effortLabel\(effort\)\}/);
  assert.equal((ai.match(/<MSIcon name="expand_more" size=\{15\} className="ahub-ai-ddbtn-chev" \/>/g) ?? []).length, 4);
});

test('AiPanel · three canonical data-comment-anchor buttons (sub · model · effort)', () => {
  assert.match(ai, /data-comment-anchor="dd2936fa40-button"/);
  assert.match(ai, /data-comment-anchor="4ffe73ad3f-button"/);
  assert.match(ai, /data-comment-anchor="077d552700-button"/);
});

test('AiPanel · sub picker searchable popover · placeholder + empty state + Mục label', () => {
  assert.match(ai, /Mục: \{sub \?\? '—'\}/);
  assert.match(ai, /placeholder="Gõ để tìm mục…"/);
  assert.match(ai, /autoFocus/);
  assert.match(ai, /<MSIcon name="search" size=\{15\}/);
  assert.match(ai, /Không có mục khớp/);
  assert.match(ai, /\{hasSub \? \(/);
});

test('AiPanel · textarea canonical placeholder + Enter-without-Shift sends + maxLength 4000 (route ceiling)', () => {
  assert.match(ai, /placeholder="Viết câu hỏi về số liệu kỳ này…"/);
  assert.match(ai, /e\.key === 'Enter' && !e\.shiftKey/);
  assert.match(ai, /maxLength=\{4000\}/);
  assert.match(route, /prompt\.length > 4000/);
});

test('AiPanel · send button "Gửi" + auto_awesome · model/effort menus open upward', () => {
  assert.match(ai, /className="ahub-ai-submit" onClick=\{\(\) => void send\(\)\}>\s*<MSIcon name="auto_awesome" size=\{15\} \/> Gửi/);
  assert.equal((ai.match(/className="ahub-ai-menu ahub-ai-menu--up"/g) ?? []).length, 2);
});

test('AiPanel · guard notice canonical copy + info 13px · idle + busy states verbatim', () => {
  assert.match(ai, /const GUARD_NOTICE = 'AI có thể sai — kiểm chứng với số ở S2–S6 \(Q7\)'/);
  assert.match(ai, /<MSIcon name="info" size=\{13\} \/> \{warning\}/);
  assert.match(ai, /Ví dụ: &quot;Vì sao \{MONEY_LABELS\.totalAds\.label\} tháng này tăng mạnh\?&quot;/); // kt-label-registry L2: money label via registry (renders 'Total Ads')
  assert.match(ai, /import \{ MONEY_LABELS \} from '@\/lib\/field-registry'/);
  assert.match(ai, /<MSIcon name="auto_awesome" size=\{16\} \/> Đang phân tích…/);
});

test('AiPanel · answer: ctx chip "Phạm vi: … — model · effort" + DEMO watermark wrapper/text + mini-table CID/Δ CHI/%TĂNG', () => {
  assert.match(ai, /'Phạm vi: ' \+ scopeLabel \+ \(sub \? ' · ' \+ sub : ''\)/);
  assert.match(ai, /' — ' \+ provider\.displayName \+ ' · ' \+ effortLabel\(effort\)/);
  assert.match(ai, /className="ahub-ai-answer-ctx-chip"/);
  assert.match(ai, /className="ahub-ai-demo-watermark" aria-hidden="true"/);
  assert.match(ai, /className="ahub-ai-demo-watermark-text"/);
  assert.match(ai, /const DEMO_LABEL = 'DEMO — không phải dữ liệu thật'/);
  assert.match(ai, /<span>CID<\/span>\s*<span className="ahub-ai-table-r">Δ CHI<\/span>\s*<span className="ahub-ai-table-r">%TĂNG<\/span>/);
  assert.match(ai, /AI_DEMO_ANSWER\.text/);
  assert.match(ai, /AI_DEMO_ANSWER\.rows/);
});

test('AiPanel · POST to /api/analytics-hub/ai-ask by default · body carries providerId/effort/scopeId/subId/prompt', () => {
  assert.match(ai, /\/api\/analytics-hub\/ai-ask/);
  assert.match(ai, /providerId: provider\.id/);
  assert.match(ai, /scopeId,/);
  assert.match(ai, /subId: hasSub && sub \? sub : undefined/);
});

test('S8 CSS · canonical ddBtn / menu / menu--up / item / check / search / table rules consume pre-minted tokens', () => {
  assert.match(s8css, /\.ahub-ai-topbar \{\s*height: 3px;\s*border-radius: 12px 12px 0 0;\s*background: var\(--ahub-ai-topbar-grad\);/);
  assert.match(s8css, /\.ahub-ai-body \{ padding: 20px 24px 22px; \}/);
  assert.match(s8css, /\.ahub-ai-ddbtn \{[^}]*border: 1px solid var\(--ahub-ai-ddbtn-border\);[^}]*background: var\(--ahub-ai-ddbtn-bg\);[^}]*border-radius: 8px;[^}]*padding: 7px 12px;[^}]*font-size: 12\.5px;[^}]*font-weight: 600;[^}]*color: var\(--ahub-ai-ddbtn-fg\);/);
  assert.match(s8css, /\.ahub-ai-menu \{[^}]*top: calc\(100% \+ 6px\);[^}]*box-shadow: var\(--ahub-ai-menu-shadow\);[^}]*padding: 5px;[^}]*min-width: 190px;[^}]*z-index: 70;/);
  assert.match(s8css, /\.ahub-ai-menu--up \{[^}]*bottom: calc\(100% \+ 6px\);[^}]*max-height: 300px;[^}]*overflow-y: auto;/);
  assert.match(s8css, /\.ahub-ai-menu-item\[data-active\] \{[^}]*background: var\(--ahub-accent-tint\);[^}]*color: var\(--ahub-accent\);/);
  assert.match(s8css, /\.ahub-ai-menu-check \{ color: var\(--ahub-accent\); visibility: hidden; \}/);
  assert.match(s8css, /\.ahub-ai-menu-search \{[^}]*padding: 6px 10px;[^}]*margin: 2px 2px 6px;/);
  assert.match(s8css, /\.ahub-ai-submit \{[^}]*background: var\(--ahub-ai-submit-grad\);[^}]*padding: 9px 18px;[^}]*box-shadow: var\(--ahub-ai-submit-shadow\);[^}]*margin-left: auto;/);
  assert.match(s8css, /\.ahub-ai-warning \{[^}]*margin-top: 12px;[^}]*display: inline-flex;[^}]*font-size: 11px;/);
  // canonical line 522: inner span color:#0f172a + opacity:.15 (NOT the globals rgba token)
  assert.match(s8css, /\.ahub-ai-demo-watermark-text \{[^}]*transform: rotate\(-16deg\);[^}]*font-size: 26px;[^}]*font-weight: 800;[^}]*letter-spacing: 0\.08em;[^}]*color: var\(--ahub-ink\);[^}]*opacity: 0\.15;[^}]*text-align: center;/);
  assert.doesNotMatch(s8css, /--ahub-ai-demo-watermark\)/);
  assert.match(s8css, /\.ahub-ai-table-head \{[^}]*grid-template-columns: 1fr 100px 60px;[^}]*font-size: 10\.5px;[^}]*letter-spacing: 0\.06em;/);
  assert.match(s8css, /\.ahub-ai-table-b \{ text-align: right; color: var\(--ahub-loser-fg\); font-weight: 600; \}/);
  // legacy native-control selectors deleted
  assert.doesNotMatch(s8css, /\.ahub-ai-select|\.ahub-ai-input\b|\.ahub-ai-field|\.ahub-ai-label|\.ahub-ai-effort/);
  // zero hex literals in S8 region except the canonical white send-button ink
  assert.deepEqual(s8css.match(/#[0-9a-fA-F]{3,8}\b/g), ['#ffffff']);
});

test('ai-ask route · Founder+ gate + zod validation + hardened system prompt fingerprint', () => {
  assert.match(route, /checkApiRole\('FOUNDER'\)/);
  assert.match(route, /HARDENED_SYSTEM_PROMPT/);
  assert.match(route, /systemPromptFingerprint/);
  assert.match(route, /maskContextForScope/);
});

test('ai-ask route · demo:true flag returned for UI watermark rendering', () => {
  assert.match(route, /demo: true/);
});

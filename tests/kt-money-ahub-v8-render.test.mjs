// K-MONEY-GRAIN kỳ 4 · δ · Analytics Hub v8 static source-truth tests.
// Asserts 12 patches A-M + 8 verdicts baked into shell components + route surface.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

const shell = read('src/components/analytics-hub/AnalyticsHubShell.tsx');
const trust = read('src/components/analytics-hub/HeaderTrustStrip.tsx');
const verdict = read('src/components/analytics-hub/VerdictChipCluster.tsx');
const delta = read('src/components/analytics-hub/DeltaBreakdownBars.tsx');
const attr = read('src/components/analytics-hub/AttributionPivot.tsx');
const cashflow = read('src/components/analytics-hub/CashflowTileTriple.tsx');
const pivot = read('src/components/analytics-hub/SixColPivot.tsx');
const signals = read('src/components/analytics-hub/SignalList.tsx');
const ai = read('src/components/analytics-hub/AiPanel.tsx');
const rail = read('src/components/analytics-hub/AnchorRail.tsx');
const page = read('src/app/(dash)/analytics-hub/page.tsx');
const css = read('src/app/(dash)/analytics-hub/analytics-hub-v8.css');
const globalsCss = read('src/app/globals.css');
const barrel = read('src/components/analytics-hub/index.ts');

test('shell · 8 section ids (s1–s8) rendered in order', () => {
  const order = ['id="s1"', 'id="s2"', 'id="s3"', 'id="s4"', 'id="s5"', 'id="s6"', 'id="s7"', 'id="s8"'];
  let cursor = 0;
  for (const anchor of order) {
    const at = shell.indexOf(anchor, cursor);
    assert.ok(at >= 0, `missing anchor ${anchor}`);
    cursor = at + anchor.length;
  }
});

test('shell · variant=\'ahub\' union', () => {
  assert.match(shell, /export type AhubVariant = 'ahub'/);
});

test('Patch A · Verdict renders bucketOf + Cash | Accrual dual', () => {
  assert.match(verdict, /HEALTH_LABEL: Record<HealthBucket, string> = \{[\s\S]*SAFE[\s\S]*ILLUSION[\s\S]*IMPOSSIBLE[\s\S]*DEAD/);
  assert.match(verdict, /cashPnlLabel/);
  assert.match(verdict, /accrualPnlLabel/);
});

test('Patch B · Runway month bucket labels', () => {
  assert.match(verdict, /'< 1 tháng'/);
  assert.match(verdict, /'1–3 tháng'/);
  assert.match(verdict, /'3–6 tháng'/);
  assert.match(verdict, /'6–12 tháng'/);
  assert.match(verdict, /'> 12 tháng'/);
});

test('Patch B caption in cashflow tile', () => {
  const mock = read('src/app/(dash)/analytics-hub/_data/ahub-mock.ts');
  assert.match(mock, /Nguồn Cash on hand chưa nối module\. Xem \/treasury/);
});

test('Patch C · S3 title \'Phân rã Δ\' + signed direction data-side', () => {
  assert.match(shell, /Phân rã Δ/);
  assert.match(delta, /data-side/);
  assert.match(delta, /impactOnNet/);
});

test('Patch D · Attribution column header contains \'(tác động Net)\' + legend below', () => {
  assert.match(attr, /Loser \(tác động Net\)/);
  assert.match(attr, /Winner \(tác động Net\)/);
  assert.match(attr, /ahub-attribution-legend/);
});

test('Patch E · trust strip renders "Dữ liệu đến" + "Đã đối soát đến" + severity dot + deep-link', () => {
  assert.match(trust, /dataAsOfLabel/);
  assert.match(trust, /reconciledUntilLabel/);
  assert.match(trust, /ahub-trust-dot/);
  assert.match(trust, /reconciliationHref/);
});

test('Patch F · Attribution renders empty placeholder \'— chưa có mục nào\' (Tax + Fee drop)', () => {
  assert.match(attr, /— chưa có mục nào/);
});

test('Patch G · S2 chip cluster has 4 chips (Runway, Đốt, Position, Δ) · NO Threshold Advantage in chip set', () => {
  assert.match(verdict, /data-chip="runway"/);
  assert.match(verdict, /data-chip="burn"/);
  assert.match(verdict, /data-chip="net-position"/);
  assert.match(verdict, /data-chip="delta"/);
  assert.doesNotMatch(verdict, /data-chip="threshold-advantage"/);
});

test('Patch H · S6 pivot table renders data-cid attribute for column-count switch', () => {
  assert.match(pivot, /data-cid=/);
  assert.match(pivot, /isCid/);
});

test('Patch I · S8 answer card renders DEMO watermark class + 15% opacity token (globals PATH B)', () => {
  assert.match(ai, /ahub-ai-demo-watermark/);
  assert.match(globalsCss, /--ahub-ai-demo-watermark: rgba\(24, 24, 27, 0\.15\)/);
});

test('Patch J · Native/USD toggle rendered inside S6 pivot header only · absent from S1', () => {
  assert.match(pivot, /ahub-pivot-currency-toggle/);
  assert.doesNotMatch(shell, /ahub-pivot-currency-toggle/);
});

test('Patch K · SignalList label does NOT include ticket ref pattern (D21 · FIX-F7)', () => {
  assert.doesNotMatch(signals, /D21 · FIX-F7/);
});

test('Patch L · Net bar red/green tokens declared in globals PATH B + data-selectors in v8 CSS', () => {
  assert.match(globalsCss, /--ahub-bar-positive:\s*#059669/);
  assert.match(globalsCss, /--ahub-bar-negative:\s*#dc2626/);
  assert.match(css, /data-net='true'\]\[data-impact='positive'\]/);
  assert.match(css, /data-net='true'\]\[data-impact='negative'\]/);
});

test('Patch M · Vietnamese section labels + LKCRM dictionary terms preserved verbatim', () => {
  // Vietnamese section headings
  assert.match(shell, /Ai là Loser · Winner/);
  assert.match(shell, /Vị thế dòng tiền/);
  assert.match(shell, /Tín hiệu bất thường/);
  assert.match(shell, /Hỏi AI/);
  // Dict terms preserved verbatim
  const combined = shell + verdict + attr + pivot + signals + ai;
  assert.ok(combined.includes('Threshold Advantage'), 'Threshold Advantage preserved');
  for (const term of ['SAFE', 'ILLUSION', 'IMPOSSIBLE', 'DEAD']) {
    assert.ok(combined.includes(term), `dict term ${term} preserved`);
  }
});

test('barrel · exports 10 components + AhubVariant type', () => {
  for (const name of [
    'AnalyticsHubShell',
    'HeaderTrustStrip',
    'VerdictChipCluster',
    'DeltaBreakdownBars',
    'AttributionPivot',
    'CashflowTileTriple',
    'SixColPivot',
    'SignalList',
    'AiPanel',
    'AnchorRail',
  ]) {
    assert.match(barrel, new RegExp(`export \\{ ${name} \\}`));
  }
});

test('Q1 verdict a · CID N/A footnote in mock + rendered when axis=cid', () => {
  const mock = read('src/app/(dash)/analytics-hub/_data/ahub-mock.ts');
  assert.match(mock, /CID N\/A dùng Offer-level/);
  assert.match(pivot, /cidNaFootnote/);
});

test('Q3 verdict b · bonus marker identifier avoids retired K8b symbol · display label preserved in UI copy', () => {
  const globalsSrc = read('src/components/analytics-hub/SignalList.tsx') + read('src/components/analytics-hub/VerdictChipCluster.tsx');
  // Code identifier renamed
  assert.match(globalsSrc, /bonusMarker\?/);
  assert.match(globalsSrc, /bonusChipInline\?/);
  // Display label still user-visible via UI copy
  assert.match(globalsSrc, /Threshold Advantage/);
});

test('Q7 verdict b · PII warning chip + hardened system prompt fingerprint', () => {
  assert.match(ai, /Câu hỏi có thể chứa dữ liệu nhạy cảm/);
  const askRoute = read('src/app/api/analytics-hub/ai-ask/route.ts');
  assert.match(askRoute, /HARDENED_SYSTEM_PROMPT/);
  assert.match(askRoute, /maskContextForScope/);
});

test('anchor rail · 8 dots + keyboard shortcuts 1-8 + j/k', () => {
  assert.match(rail, /'1', '2', '3', '4', '5', '6', '7', '8'/);
  assert.match(rail, /e\.key === 'j' \|\| e\.key === 'k'/);
});

test('page.tsx · uses AnalyticsHubShell + variant=\'ahub\' + all 8 slots wired', () => {
  assert.match(page, /<AnalyticsHubShell/);
  assert.match(page, /variant="ahub"/);
  for (const slot of ['trustStrip', 'verdict', 'deltaBreakdown', 'attribution', 'cashflow', 'pivot', 'signals', 'aiPanel', 'anchorRail']) {
    assert.ok(page.includes(`${slot}=`), `slot ${slot} wired on shell`);
  }
});

test('page.tsx · imports analytics-hub-v8.css route-scoped stylesheet', () => {
  assert.match(page, /import '\.\/analytics-hub-v8\.css'/);
});

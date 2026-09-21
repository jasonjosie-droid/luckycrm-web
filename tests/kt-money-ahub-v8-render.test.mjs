// K-MONEY-GRAIN kỳ 4 · HF-2 δ · Analytics Hub v8 canonical bit-for-bit (D445) · static source-truth tests.
// Fresh canonical-coverage file (gap-list HF2_GAP_LIST_FULL.md δ.19) · replaces the kỳ-4 δ patch-A..M test.
// Every assert reads SOURCE (no git history · no Date.now) and anchors on values copied from
// plans/20260918-money-grain/MOCKUPS/Analytics-Hub-v8-canonical.dc.html (line refs in comments).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

const COMP = 'src/components/analytics-hub';
const ROUTE = 'src/app/(dash)/analytics-hub';

const shell = read(`${COMP}/AnalyticsHubShell.tsx`);
const trust = read(`${COMP}/HeaderTrustStrip.tsx`);
const verdict = read(`${COMP}/VerdictChipCluster.tsx`);
const delta = read(`${COMP}/DeltaBreakdownBars.tsx`);
const attr = read(`${COMP}/AttributionPivot.tsx`);
const cashflow = read(`${COMP}/CashflowTileTriple.tsx`);
const pivot = read(`${COMP}/SixColPivot.tsx`);
const signals = read(`${COMP}/SignalList.tsx`);
const ai = read(`${COMP}/AiPanel.tsx`);
const rail = read(`${COMP}/AnchorRail.tsx`);
const barrel = read(`${COMP}/index.ts`);
const page = read(`${ROUTE}/page.tsx`);
const mock = read(`${ROUTE}/_data/ahub-mock.ts`);
const toast = read(`${ROUTE}/_components/Toast.tsx`);
const periodPicker = read(`${ROUTE}/_components/PeriodPicker.tsx`);
const toggle = read(`${ROUTE}/_components/CashAccrualToggle.tsx`);
const css = read(`${ROUTE}/analytics-hub-v8.css`);
const globalsCss = read('src/app/globals.css');
const rootLayout = read('src/app/layout.tsx');
const providers = read('src/lib/analytics-hub/ai-providers.mjs');
const moneyFmt = read('src/lib/analytics-hub/money-format.ts'); // HF-1 · pure money fns (server-safe home)

// v8 client-island + component sources (Phase A legacy _components excluded · they are not v8).
const V8_SOURCES = {
  shell, trust, verdict, delta, attr, cashflow, pivot, signals, ai, rail, page, toast, periodPicker, toggle,
  pivotClient: read(`${ROUTE}/_components/AnalyticsHubPivotClient.tsx`),
  signalsClient: read(`${ROUTE}/_components/AnalyticsHubSignalsClient.tsx`),
  aiClient: read(`${ROUTE}/_components/AnalyticsHubAiClient.tsx`),
  railClient: read(`${ROUTE}/_components/AnalyticsHubAnchorRailClient.tsx`),
};

/** First top-level `<selector> {` … `}` block of a stylesheet (single-level · v8 css has no nesting). */
function cssBlock(sheet, selector) {
  const start = sheet.indexOf(`\n${selector} {`);
  assert.ok(start >= 0, `css block ${selector} missing`);
  const end = sheet.indexOf('\n}', start);
  return sheet.slice(start, end + 2);
}

// ─── Shell · 8 sections · eyebrow + visible h2 ────────────────────────────────

test('shell · s1 header + s2..s8 sections in order · no annotation footer (stripped · D445 carve-out)', () => {
  const order = ['id="s1"', 'id="s2"', 'id="s3"', 'id="s4"', 'id="s5"', 'id="s6"', 'id="s7"', 'id="s8"', '</main>'];
  assert.doesNotMatch(shell, /AnalyticsHubFooter/, 'annotation footer removed from shell');
  let cursor = 0;
  for (const anchor of order) {
    const at = shell.indexOf(anchor, cursor);
    assert.ok(at >= 0, `missing/misordered ${anchor}`);
    cursor = at + anchor.length;
  }
});

test('shell · 7 eyebrows verbatim canonical (line 117/169/211/274/306/384/434)', () => {
  const eyebrows = ['S2 · KẾT LUẬN', 'S3 · PHÂN RÃ BIẾN ĐỘNG', 'S4 · QUY TRÁCH NHIỆM 5×3', 'S5 · VỊ THẾ DÒNG TIỀN', 'S6 · XẾP HẠNG NHIỀU CHIỀU', 'S7 · CẢNH BÁO', 'S8 · HỎI AI'];
  for (const e of eyebrows) assert.ok(shell.includes(`eyebrow: '${e}'`), `eyebrow ${e}`);
  assert.match(shell, /className="ahub-eyebrow"/);
  assert.doesNotMatch(shell, /ahub-kicker/);
  const eyebrowCss = cssBlock(css, '.ahub-eyebrow');
  assert.match(eyebrowCss, /font-family: 'Geist Mono'/);
  assert.match(eyebrowCss, /font-size: 11px/);
  assert.match(eyebrowCss, /color: var\(--ahub-eyebrow-fg\)/);
});

test('shell · 7 h2 titles verbatim canonical (line 118/170/212/275/307/385/435) · VISIBLE (no .ahub-vh)', () => {
  const titles = ['Kết quả lợi nhuận & sức bền dòng tiền', 'Biến động theo khoản mục', 'Winner & Loser theo khoản mục', 'Vị thế tiền mặt cuối kỳ', 'Xếp hạng theo chiều phân tích', 'Cảnh báo cần xử lý', 'Trợ lý phân tích AI'];
  for (const t of titles) assert.ok(shell.includes(`title: '${t}'`), `h2 ${t}`);
  assert.match(shell, /<h2 id=\{`\$\{id\}-heading`\} className="ahub-h2"/);
  assert.doesNotMatch(shell, /ahub-vh/);
  assert.doesNotMatch(css, /\.ahub-vh/);
  const h2 = cssBlock(css, '.ahub-h2');
  assert.match(h2, /font-size: 20px/);
  assert.match(h2, /font-weight: 700/);
});

test('shell · SPEC-aside annotation layer STRIPPED (D445 carve-out · mockup scaffolding, not shippable)', () => {
  assert.doesNotMatch(shell, /SpecAside/, 'no SpecAside import/render in shell');
  assert.doesNotMatch(shell, /SPEC ·/, 'no "SPEC ·" annotation copy in shell');
  assert.doesNotMatch(shell, /interactive:/, 'no SPEC "interactive: N" annotation strings');
  assert.doesNotMatch(shell, /s2SpecText|verdictSummary|bucketOf\(cashPnl/, 'no s2 SPEC interpolation');
  // page.tsx no longer feeds the removed S2 SPEC line, and drops the now-unused fmt import.
  assert.doesNotMatch(page, /verdictSummary/, 'page.tsx no longer builds the S2 SPEC verdictSummary');
  assert.doesNotMatch(page, /ahubSignedMoney/, 'page.tsx no longer imports ahubSignedMoney (only the removed SPEC line used it)');
  // Real headers preserved — eyebrow + visible h2 asserted by the eyebrow/h2 tests above.
});

test('shell · section = hairline scroll narrative (padding 48px 0 · border-top · no radius · no shadow)', () => {
  const sec = cssBlock(css, '.ahub-section');
  assert.match(sec, /padding: 48px 0;/);
  assert.match(sec, /border-top: 1px solid var\(--ahub-line\)/);
  assert.doesNotMatch(sec, /border-radius/);
  assert.doesNotMatch(sec, /box-shadow/);
});

// ─── S1 · sticky header + controls ────────────────────────────────────────────

test('S1 · .ahub-s1 sticky top 0 z-index 50 (canonical line 68)', () => {
  const s1 = cssBlock(css, '.ahub-s1');
  assert.match(s1, /position: sticky;/);
  assert.match(s1, /top: 0;/);
  assert.match(s1, /z-index: 50;/);
});

test('S1 · byline + PeriodPicker + CashAccrualToggle + Xuất PDF rendered by shell (no page.tsx headerControls)', () => {
  assert.match(shell, /<span className="ahub-s1-byline">LKCRM · Analytics Hub v8<\/span>/);
  assert.match(shell, /<PeriodPicker \/>/);
  assert.match(shell, /<CashAccrualToggle \/>/);
  assert.match(shell, /<ExportPdfButton \/>/);
  assert.doesNotMatch(page, /headerControls=/);
  assert.doesNotMatch(page, /periodLabel=/);
  assert.match(page, /periods=\{data\.periods\}/);
});

test('S1 · page-level DEMO sample-data marker present (honest interim · existing amber warn tokens)', () => {
  assert.match(shell, /className="ahub-demo-badge"/);
  assert.match(shell, /DEMO · dữ liệu mẫu — chưa nối nguồn thật/);
  const badge = cssBlock(css, '.ahub-demo-badge');
  assert.match(badge, /var\(--ahub-warn-bg\)/);
  assert.match(badge, /var\(--ahub-warn-fg\)/);
  assert.match(badge, /var\(--ahub-warn-border\)/);
});

test('S1 · PeriodPicker = button + popover (calendar_month · expand_more · period tag · custom → toast)', () => {
  assert.match(periodPicker, /name="calendar_month" size=\{16\}/);
  assert.match(periodPicker, /name="expand_more" size=\{16\}/);
  assert.match(periodPicker, /className="ahub-period-tag" data-mtd=/);
  assert.match(periodPicker, /className="ahub-period-menu" id=\{menuId\} role="menu"/);
  assert.match(periodPicker, /AHUB_CUSTOM_PERIOD_TOAST = 'Chọn khoảng tùy chỉnh: date-picker mở ở bản build'/);
  // 4 PERIODS verbatim (canonical 573-578)
  assert.match(mock, /\{ id: 'aug', label: 'Tháng 8\/2026', tag: 'đã đóng sổ', mtd: false, recon: 'green' \}/);
  assert.match(mock, /\{ id: 'sep', label: 'Tháng 9\/2026 \(MTD\)', tag: 'chưa đóng sổ', mtd: true, recon: 'amber' \}/);
  assert.match(mock, /\{ id: 'ytd', label: 'YTD 2026', tag: '', mtd: false, recon: 'amber' \}/);
  assert.match(mock, /\{ id: 'custom', label: 'Chọn khoảng tùy chỉnh…', tag: '', mtd: false, recon: 'green' \}/);
});

test('S1 · Cash|Accrual segmented toggle labels + Xuất PDF window.print', () => {
  assert.match(toggle, /accrual: 'Dồn tích'/);
  assert.match(toggle, /cash: 'Thực thu'/);
  assert.match(toggle, /className="ahub-s1-cta" onClick=\{\(\) => window\.print\(\)\}/);
  assert.match(toggle, /name="picture_as_pdf" size=\{16\} \/> Xuất PDF/);
});

// ─── S1' · trust bar ──────────────────────────────────────────────────────────

test('trust · full-width bar (bg --ahub-trust-bg · border-bottom) + inner 1240/32px/min-h 32/gap 24 Geist Mono 11px', () => {
  const bar = cssBlock(css, '.ahub-trust');
  assert.match(bar, /background: var\(--ahub-trust-bg\)/);
  assert.match(bar, /border-bottom: 1px solid var\(--ahub-line\)/);
  const inner = cssBlock(css, '.ahub-trust-inner');
  assert.match(inner, /max-width: var\(--_page-max\)/);
  assert.match(inner, /padding: 0 32px/);
  assert.match(inner, /min-height: 32px/);
  assert.match(inner, /gap: 24px/);
  assert.match(inner, /font-family: 'Geist Mono'/);
  assert.match(inner, /font-size: 11px/);
  assert.match(css, /--_page-max: 1240px/);
});

test('trust · 3 cells · dot 7px · open_in_new 12px · "Đã đối soát đủ" when 0 · deep-link ALWAYS rendered', () => {
  assert.match(trust, /Dữ liệu đến <span className="ahub-trust-value">\{props\.dataAsOf\}<\/span>/);
  assert.match(trust, /<span className="ahub-trust-dot" aria-hidden="true" \/>/);
  assert.match(trust, /open === 0 \? 'Đã đối soát đủ' : `\$\{open\} mục chưa đối soát`/);
  assert.match(trust, /<MSIcon name="open_in_new" size=\{12\} \/>/);
  assert.match(trust, /data-zero=\{open === 0 \? 'true' : 'false'\}/);
  const dot = cssBlock(css, '.ahub-trust-dot');
  assert.match(dot, /width: 7px/);
  assert.match(dot, /height: 7px/);
  assert.match(mock, /unreconciledByRecon: \{ green: 3, amber: 7, red: 7 \}/);
});

// ─── S2 · verdict ─────────────────────────────────────────────────────────────

test('S2 · MTD banner conditional on isMtd (period.mtd via controls context)', () => {
  assert.match(verdict, /const isMtd = ctl \? ctl\.period\.mtd : Boolean\(props\.isMtd\)/);
  assert.match(verdict, /\{isMtd \? \(\s*<div className="ahub-mtd-banner" role="note">/);
});

test('S2 · 4-tier badge SỨC KHỎE + Net hero 48px sign color + why-parts pill mix + 4 chips', () => {
  assert.match(verdict, /className="ahub-health-eyebrow">SỨC KHỎE</);
  for (const b of ['SAFE', 'ILLUSION', 'IMPOSSIBLE', 'DEAD']) assert.ok(verdict.includes(`${b}:`), `bucket ${b}`);
  assert.match(verdict, /ILLUSION:\s*\{ word: 'LÃI ẢO',\s*desc: 'Thực thu dương · Dồn tích âm' \}/);
  assert.match(verdict, /className="ahub-net-hero" data-sign=\{d\.pnl < 0 \? 'neg' : 'pos'\}/);
  const hero = cssBlock(css, '.ahub-net-hero');
  assert.match(hero, /font-size: 48px/);
  assert.match(hero, /font-weight: 800/);
  assert.match(verdict, /kind: 'pR' \| 'pG' \| 'pA' \| 'wtxt'/);
  for (const k of ['runway', 'burn', 'netpos', 'delta']) assert.ok(verdict.includes(`key: '${k}'`), `chip ${k}`);
  assert.match(verdict, /label: 'Trụ được'/);
  assert.match(verdict, /label: 'Đốt\/tháng'/);
  assert.match(verdict, /label: 'Vị thế ròng'/);
  assert.match(verdict, /label: 'Δ so kỳ trước'/);
  assert.doesNotMatch(verdict, /bonusChipInline/);
  assert.doesNotMatch(verdict, /Threshold Advantage/);
});

test('S2/S3 · mock DATA verbatim canonical 584-599 · bucketOf(+46,430, −24,570) → ILLUSION', () => {
  assert.match(mock, /accrual: \{\s*pnl: -24570,\s*delta: -20000,/);
  assert.match(mock, /\{ key: 'ads', label: 'Total Ads', dir: 'cost', value: 92700, delta: 26490, pct: 40\.0 \}/);
  assert.match(mock, /\{ key: 'comm', label: 'Hoa hồng \(dồn tích\)', dir: 'income', value: 84200, delta: 6240, pct: 8\.0 \}/);
  assert.match(mock, /\{ key: 'opcost', label: 'OpCost', dir: 'cost', value: 11970, delta: -430, pct: -3\.5 \}/);
  assert.match(mock, /\{ key: 'tax', label: 'Tax \+ Fee', dir: 'cost', value: 4100, delta: 180, pct: 4\.6 \}/);
  assert.match(mock, /cash: \{\s*pnl: 46430,\s*delta: 3300,/);
  assert.match(mock, /\{ key: 'comm', label: 'Hoa hồng \(về TK\)', dir: 'income', value: 78100, delta: 4900, pct: 6\.7 \}/);
  assert.match(mock, /\{ key: 'pay', label: 'Total Pay \(đã trả\)', dir: 'cost', value: 15600, delta: 1850, pct: 13\.5 \}/);
  assert.match(mock, /healthBucket: 'ILLUSION'/);
  assert.match(mock, /AHUB_CASH_ON_HAND = 86400/);
  assert.match(mock, /netPos: 23400/);
  assert.match(mock, /\{ kind: 'pR', text: 'Total Ads \+40%' \}/);
  assert.match(mock, /\{ kind: 'pA', text: 'lãi ảo — thực thu dương, dồn tích âm' \}/);
  assert.match(mock, /\{ kind: 'pA', text: 'thực thu dương, dồn tích âm — lãi ảo' \}/);
});

// ─── S3 · Δ bars ──────────────────────────────────────────────────────────────

test('S3 · zero-axis bars · data-side + data-impact · |Δ| desc sort + Net appended · impactColor formula', () => {
  assert.match(delta, /data-side=\{side\}/);
  assert.match(delta, /data-impact=\{b\.impact\}/);
  assert.match(delta, /export function buildDeltaBars\(d: DeltaModeData, mode: AhubMode\)/);
  assert.match(delta, /Math\.abs\(b\.delta\) - Math\.abs\(a\.delta\)/);
  assert.match(delta, /isNet: true/);
  // canonical impactColor line 698: income ? Δ>=0 G:R : Δ>0 R:G
  assert.match(delta, /if \(t\.dir === 'income'\) return t\.delta >= 0 \? 'positive' : 'negative';\s*return t\.delta > 0 \? 'negative' : 'positive';/);
  assert.match(cssBlock(css, '.ahub-delta-bar'), /border-radius: 2px 99px 99px 2px/);           // pos side · opens away from zero
  assert.match(css, /\.ahub-delta-bar\[data-side='neg'\] \{ border-radius: 99px 2px 2px 99px; \}/); // neg side mirrored
  assert.match(css, /\.ahub-delta-row\[data-impact='negative'\] \.ahub-delta-bar \{ background: var\(--ahub-bar-negative\); \}/);
  assert.match(css, /\.ahub-delta-zero/);
});

test('S3 · money()/signedMoney() canonical (U+2212 minus · en-US grouping) · TERM_ICON map line 571', () => {
  // HF-1 · ahubMoney/ahubSignedMoney relocated to the SERVER-SAFE src/lib/analytics-hub/money-format
  // (ARCH §5 nhà chung) — they were defined in the 'use client' DeltaBreakdownBars, so the RSC
  // page.tsx call ahubSignedMoney() threw at request time (Next digest 1060157711).
  assert.match(moneyFmt, /export function ahubMoney\(v: number\): string/);
  assert.match(moneyFmt, /export function ahubSignedMoney\(v: number\): string/);
  assert.match(moneyFmt, /'−'/);
  assert.match(moneyFmt, /toLocaleString\('en-US'\)/);
  assert.doesNotMatch(moneyFmt, /^\s*['"]use client['"]/m); // no client DIRECTIVE (comment mentions of the phrase are fine)
  assert.match(delta, /import \{ ahubMoney, ahubSignedMoney \} from '@\/lib\/analytics-hub\/money-format'/);
  assert.match(delta, /ads: 'ads_click'/);
  assert.match(delta, /comm: 'payments'/);
  assert.match(delta, /pay: 'account_balance_wallet'/);
  assert.match(delta, /opcost: 'home_work'/);
  assert.match(delta, /tax: 'receipt_long'/);
});

// ─── S4 · attribution 5×3 ────────────────────────────────────────────────────

test('S4 · severity dots 4-tier + rec chip + padCells "— chưa có mục nào" · 5 rows canonical 602-630', () => {
  assert.match(attr, /export type AttrSeverity = 'crit' \| 'high' \| 'med' \| 'low'/);
  assert.match(attr, /className="ahub-attr-sev-dot" data-sev=/);
  assert.match(attr, /className="ahub-attr-rec-chip"/);
  assert.match(attr, /EMPTY_SIDE_LABEL = '— chưa có mục nào'/);
  for (const sev of ['crit', 'high', 'med']) assert.match(css, new RegExp(`\\.ahub-attr-sev-dot\\[data-sev='${sev}'\\] +\\{ background: var\\(--ahub-attr-sev-${sev}\\); \\}`));
  assert.match(cssBlock(css, '.ahub-attr-sev-dot'), /background: var\(--ahub-attr-sev-low\)/); // low = default fill
  assert.doesNotMatch(attr, /ahub-attribution-legend/);
  const cats = ['Hoa hồng', 'Total Ads', 'Total Pay', 'Tax + Fee', 'OpCost'];
  for (const c of cats) assert.ok(mock.includes(`category: '${c}'`), `S4 row ${c}`);
  assert.match(mock, /\{ name: 'CID 12345', deltaLabel: '−\$13,340', severity: 'crit', href: '\/offers\/health-m04\?tab=ads&cid=12345', rec: 'Tạm dừng CID' \}/);
  assert.match(mock, /rec: 'Mở rộng \+20%'/);
});

// ─── S5 · cashflow 3-tile ────────────────────────────────────────────────────

test('S5 · 3 tiles Chờ về / Chưa trả / Vị thế ròng (NOT runway/burn) · data-good delta · Treasury link', () => {
  assert.match(cashflow, /incoming: 'Chờ về \(đã ghi nhận, chưa thu\)'/);
  assert.match(cashflow, /outstanding: 'Chưa trả \(còn treo\)'/);
  assert.match(cashflow, /netPosition: 'Vị thế ròng \(chờ về − chưa trả\)'/);
  assert.match(cashflow, /data-good=\{t\.deltaGood \? 'true' : 'false'\}/);
  assert.match(cashflow, /TREASURY_HREF = '\/treasury'/);
  assert.match(cashflow, /export type CashflowTileKey = 'incoming' \| 'outstanding' \| 'netPosition'/);
  assert.match(mock, /\{ key: 'incoming', valueLabel: '\$31,600', deltaLabel: '▲ \+\$6,100', deltaGood: true, subLabel: 'so kỳ trước' \}/);
  assert.match(mock, /\{ key: 'outstanding', valueLabel: '\$8,200', deltaLabel: '▲ \+\$1,450', deltaGood: false, subLabel: 'so kỳ trước' \}/);
  assert.match(mock, /\{ key: 'netPosition', valueLabel: '\+\$23,400', deltaLabel: '▲ \+\$4,650', deltaGood: true, subLabel: 'so kỳ trước', positive: true \}/);
});

// ─── S6 · pivot ──────────────────────────────────────────────────────────────

test('S6 · 5 axes offer/cid/gateway/month/cat (no refLink axis) · row counts 6/5/3/4/3 canonical 634-666', () => {
  assert.match(pivot, /export type PivotAxis = 'offer' \| 'cid' \| 'gateway' \| 'month' \| 'cat'/);
  assert.match(mock, /pivotAxes: \['offer', 'cid', 'gateway', 'month', 'cat'\] as const/);
  const count = (axis) => {
    const m = mock.match(new RegExp(`\\n {6}${axis}: \\[([\\s\\S]*?)\\n {6}\\],`));
    assert.ok(m, `axis block ${axis}`);
    return (m[1].match(/\{ id: '/g) || []).length;
  };
  assert.equal(count('offer'), 6);
  assert.equal(count('cid'), 5);
  assert.equal(count('gateway'), 3);
  assert.equal(count('month'), 4);
  assert.equal(count('cat'), 3);
  assert.match(mock, /\{ id: 'o6', name: 'Offer HEALTH-M04', spend: 10680, rev: 8100, net: -4230, delta: -3120, badge: 'DEAD', href: '\/offers\/health-m04' \}/);
});

test('S6 · badge = text chip (SAFE/ILLUSION/IMPOSSIBLE/DEAD) not dot · CID footnote Q1 · USD|Native scoped · moneyS6 ₫B/₫M/₫K', () => {
  assert.match(pivot, /<span className="ahub-pivot-badge" data-badge=\{r\.badge \?\? 'none'\}>\{r\.badge \?\? '—'\}<\/span>/);
  assert.match(pivot, /export type PivotBadge = 'SAFE' \| 'ILLUSION' \| 'IMPOSSIBLE' \| 'DEAD'/);
  assert.match(pivot, /className="ahub-pivot-cid-footnote"/);
  assert.match(pivot, /className="ahub-pivot-currency-toggle"/);
  assert.match(pivot, /export const PIVOT_NATIVE_RATE = 25400/);
  assert.match(pivot, /export function moneyS6\(v: number \| null \| undefined, mode: CurrencyMode\)/);
  assert.match(pivot, /'₫'/);
  assert.match(mock, /cidNaFootnote: 'Commission không tách theo CID vì Aff Network trả gộp cho Offer \(Q1\)\. Đo hiệu quả CID qua cột Chi và Δ\.'/);
});

// ─── S7 · signals ────────────────────────────────────────────────────────────

test('S7 · 4-sev CRIT/HIGH/MED/LOW labels · 10 signals + 3 resolved seed · resolve toast', () => {
  assert.match(signals, /export type SignalSeverity = 'crit' \| 'high' \| 'med' \| 'low'/);
  assert.match(signals, /crit: 'Nguy cấp',\s*high: 'Cao',\s*med: 'Trung',\s*low: 'Thấp'/);
  assert.match(signals, /RESOLVE_TOAST = 'Đã đánh dấu xử lý'/);
  assert.match(signals, /showToast\(RESOLVE_TOAST\)/);
  assert.match(signals, /RESOLVED_TODAY = 'hôm nay'/);
  assert.doesNotMatch(signals, /bonusMarker/);
  const sigBlock = mock.slice(mock.indexOf('signals: ['), mock.indexOf('resolvedSeed: ['));
  assert.equal((sigBlock.match(/\{ id: 'g\d+', severity: /g) || []).length, 10);
  assert.equal((sigBlock.match(/severity: 'crit'/g) || []).length, 2);
  assert.equal((sigBlock.match(/severity: 'high'/g) || []).length, 3);
  assert.equal((sigBlock.match(/severity: 'med'/g) || []).length, 3);
  assert.equal((sigBlock.match(/severity: 'low'/g) || []).length, 2);
  const seed = mock.slice(mock.indexOf('resolvedSeed: ['));
  assert.equal((seed.match(/\{ id: 'r\d', severity: /g) || []).length, 3);
  assert.match(seed, /dateLabel: '12\/08'/);
  assert.match(mock, /text: 'CID 12345 spend spike ×2\.1 vs baseline 3 ngày', estLabel: '−\$4,200'/);
});

// ─── S8 · AI panel ───────────────────────────────────────────────────────────

test('S8 · no native <select> in any v8 source · custom popovers · Enter sends', () => {
  for (const [name, s] of Object.entries(V8_SOURCES)) assert.ok(!s.includes('<select'), `<select in ${name}`);
  assert.match(ai, /e\.key === 'Enter' && !e\.shiftKey/);
  assert.match(ai, /GUARD_NOTICE = 'AI có thể sai — kiểm chứng với số ở S2–S6 \(Q7\)'/);
  assert.match(ai, /placeholder="Viết câu hỏi về số liệu kỳ này…"/);
  assert.match(ai, /name="auto_awesome" size=\{15\} \/> Gửi/);
});

test('S8 · 8 models across 3 wires · 4 scopes all/km/offer/cid · SUBOPTS · 4 efforts · demo 3 CID rows', () => {
  const ids = ['claude-sonnet-4-5', 'claude-opus-4-1', 'claude-haiku-4', 'gpt-5', 'gpt-5-mini', 'o4-mini', 'gemini-2-5-pro', 'gemini-2-5-flash'];
  for (const id of ids) assert.ok(providers.includes(`id: '${id}'`), `model ${id}`);
  assert.equal((providers.match(/wire: 'claude'/g) || []).length, 3);
  assert.equal((providers.match(/wire: 'openai'/g) || []).length, 3);
  assert.equal((providers.match(/wire: 'gemini'/g) || []).length, 2);
  assert.match(providers, /displayName: 'Claude Sonnet 4\.5',\s*defaultEffort: 'med',\s*isDefault: true/);
  for (const [id, label] of [['all', 'Toàn kỳ'], ['km', 'Khoản mục'], ['offer', 'Offer'], ['cid', 'CID']]) {
    assert.ok(providers.includes(`id: '${id}',`) && providers.includes(`label: '${label}'`), `scope ${id}`);
  }
  assert.match(providers, /AI_DEFAULT_SCOPE_ID = 'km'/);
  assert.match(providers, /AI_DEFAULT_SUB = 'Total Ads'/);
  assert.match(providers, /cid: \['CID 12345', 'CID 67890', 'CID 24680', 'CID 13579'\]/);
  assert.match(providers, /AI_EFFORTS = \['low', 'med', 'high', 'max'\]/);
  assert.match(providers, /AI_EFFORT_LABELS = \{ low: 'Low', med: 'Medium', high: 'High', max: 'Max' \}/);
  assert.match(providers, /\{ a: 'CID 12345', b: '\+\$13,340', c: '50%' \}/);
  assert.match(providers, /\{ a: 'CID 67890', b: '\+\$7,820',\s*c: '30%' \}/);
  assert.match(providers, /\{ a: 'CID 24680', b: '\+\$3,110',\s*c: '12%' \}/);
});

// ─── Rail · hamburger · toast · footer ───────────────────────────────────────

test('rail · 8 canonical Vietnamese labels (line 909) · dots have NO visible number · hover chip only', () => {
  const labels = ['Header · Kỳ & quy ước', 'Kết luận', 'Phân rã biến động', 'Winner & Loser', 'Vị thế tiền mặt', 'Xếp hạng nhiều chiều', 'Cảnh báo', 'Trợ lý AI'];
  let cursor = 0;
  for (const l of labels) {
    const at = rail.indexOf(`label: '${l}'`, cursor);
    assert.ok(at >= 0, `rail label ${l}`);
    cursor = at + 1;
  }
  assert.match(rail, /<span className="ahub-anchor-rail-dot" data-active=\{i === activeIdx \? 'true' : 'false'\} \/>/);
  assert.match(rail, /\{hoverIdx === i \? <span className="ahub-anchor-rail-label">\{it\.label\}<\/span> : null\}/);
  assert.doesNotMatch(rail, /ahub-anchor-rail-list|<ul|<li/);
  const dot = cssBlock(css, '.ahub-anchor-rail-dot');
  assert.match(dot, /width: 8px/);
  assert.match(dot, /border-radius: 50%/);
  assert.match(css, /\.ahub-anchor-rail-dot\[data-active='true'\] \{[^}]*width: 10px/);
});

test('rail · scroll active (top <= 140) · goTo scrollY − 84 · keys 1–8 + j/k · matchMedia 900 → hamburger FAB', () => {
  assert.match(rail, /NARROW_QUERY = '\(max-width: 900px\)'/);
  assert.match(rail, /window\.matchMedia\(NARROW_QUERY\)/);
  assert.match(rail, /isContentEditable/);
  assert.match(rail, /e\.key === 'j' \|\| e\.key === 'k'/);
  assert.match(rail, /className="ahub-fab-wrap" data-noprint="1"/);
  assert.match(rail, /className="ahub-fab-menu"/);
  assert.match(rail, /aria-label="Các phần"/);
  assert.match(rail, /<MSIcon name="menu" size=\{22\} \/>/);
  const fab = cssBlock(css, '.ahub-fab');
  assert.match(fab, /width: 46px/);
  assert.match(fab, /height: 46px/);
  assert.match(fab, /background: var\(--ahub-fab-bg\)/);
  assert.match(css, /--ahub-fab-menu-shadow/);
});

test('toast · provider mounted at shell root inside .ahub-root · 2400 ms · fixed bottom 24 z 90', () => {
  const rootAt = shell.indexOf('<div className="ahub-root" data-variant={props.variant}>');
  const providerAt = shell.indexOf('<AhubToastProvider>');
  const headerAt = shell.indexOf('<header id="s1"');
  assert.ok(rootAt >= 0 && providerAt > rootAt && headerAt > providerAt, 'AhubToastProvider must sit between .ahub-root and the S1 header');
  assert.match(toast, /AHUB_TOAST_MS = 2400/);
  assert.match(toast, /clearTimeout\(timer\.current\)/);
  const toastCode = toast.split('\n').filter((l) => !l.trimStart().startsWith('//')).join('\n');
  assert.doesNotMatch(toastCode, /Date\.now/);
  assert.match(toast, /className="ahub-toast" data-noprint="1"/);
  const t = cssBlock(css, '.ahub-toast');
  assert.match(t, /position: fixed;/);
  assert.match(t, /bottom: 24px;/);
  assert.match(t, /z-index: 90;/);
  assert.match(t, /font-size: 12\.5px;/);
  assert.match(t, /padding: 10px 18px;/);
  assert.match(t, /max-width: 80vw;/);
});

test('footer · annotation footer STRIPPED (D445 carve-out) · no "§ Câu hỏi treo" copy shipped', () => {
  assert.doesNotMatch(shell, /AnalyticsHubFooter/, 'shell no longer imports/renders the annotation footer');
  assert.doesNotMatch(barrel, /AnalyticsHubFooter|FOOTER_/, 'barrel no longer re-exports the footer');
  const allV8 = Object.values(V8_SOURCES).join('\n');
  assert.doesNotMatch(allV8, /§ Câu hỏi treo/, 'no hanging-questions footer title shipped');
  assert.doesNotMatch(allV8, /Phím 1–8/, 'no keyboard-hint annotation shipped');
});

// ─── δ.17 · data-comment-anchor tokens (9) ───────────────────────────────────

test('δ.17 · 9 data-comment-anchor tokens present on the canonical elements', () => {
  assert.match(shell, /anchor: 'cab7da41fd-h2'/);
  assert.match(shell, /data-comment-anchor=\{spec\.anchor\}/);
  assert.match(verdict, /className="ahub-health-code" data-comment-anchor="4edc29f44c-div"/);
  assert.match(verdict, /data-comment-anchor="50fc049b00-div"/);
  assert.match(verdict, /data-comment-anchor="070f826140-div"/);
  assert.match(delta, /data-comment-anchor="9e2249be45-div"/);
  assert.match(ai, /data-comment-anchor="eddf2d85f2-div"/);
  assert.match(ai, /data-comment-anchor="dd2936fa40-button"/);
  assert.match(ai, /data-comment-anchor="4ffe73ad3f-button"/);
  assert.match(ai, /data-comment-anchor="077d552700-button"/);
  const all = [shell, verdict, delta, ai].join('\n');
  const tokens = new Set((all.match(/data-comment-anchor="([0-9a-f]{10}-(?:h2|div|button))"/g) || []));
  assert.equal(tokens.size, 8, 'literal anchors (S2 h2 flows via spec.anchor)');
});

// ─── Tokens · D445 route scope · fonts · icons ───────────────────────────────

test('tokens · every --ahub-* declared inside .ahub-root { } · zero inside any :root block (D445 · δ.18#3)', () => {
  const blocks = [...globalsCss.matchAll(/^(:root|\.ahub-root)[^{\n]*\{([\s\S]*?)^\}/gm)];
  const rootDecls = blocks.filter((b) => b[1] === ':root').flatMap((b) => b[2].match(/--ahub-[a-z0-9-]+\s*:/gi) || []);
  assert.equal(rootDecls.length, 0, `--ahub-* inside :root: ${rootDecls.slice(0, 5).join(' ')}`);
  const ahubBlocks = blocks.filter((b) => b[1] === '.ahub-root');
  assert.equal(ahubBlocks.length, 1, 'exactly one .ahub-root token block in globals.css');
  const decls = ahubBlocks[0][2].match(/--ahub-[a-z0-9-]+\s*:/gi) || [];
  assert.ok(decls.length >= 140, `declared ${decls.length}`);
  // route css declares no --ahub-* of its own (all relocated to globals.css)
  assert.equal((css.match(/^\s*--ahub-[a-z0-9-]+\s*:/gim) || []).length, 0, 'v8.css must not declare --ahub-* tokens');
  // E35 · every declared token is consumed by v8 css/tsx
  const consumers = [css, ...Object.values(V8_SOURCES)].join('\n');
  const orphans = decls.map((d) => d.replace(/\s*:$/, '')).filter((t) => !consumers.includes(`var(${t}`));
  assert.deepEqual(orphans, [], 'unconsumed --ahub-* tokens');
});

test('tokens · canonical hex anchors (ink #0f172a · accent #7c3aed · toast #0f172a/#f8fafc · fab shadow .16 · pivot row tints)', () => {
  assert.match(globalsCss, /--ahub-ink: #0f172a;/);
  assert.match(globalsCss, /--ahub-accent: #7c3aed;/);
  assert.match(globalsCss, /--ahub-toast-bg: #0f172a;/);
  assert.match(globalsCss, /--ahub-toast-fg: #f8fafc;/);
  assert.match(globalsCss, /--ahub-fab-menu-shadow: 0 12px 32px rgba\(15, 23, 42, 0\.16\);/);
  assert.match(globalsCss, /--ahub-shadow-menu: 0 12px 32px rgba\(15, 23, 42, 0\.14\);/);
  assert.match(globalsCss, /--ahub-ink-3: #475569;/);
  assert.match(globalsCss, /--ahub-pivot-row-hover-bg: #fafafa;/);
  assert.match(globalsCss, /--ahub-pivot-row-dead-bg: rgba\(220, 38, 38, 0\.04\);/);
  assert.match(globalsCss, /--ahub-pivot-row-illusion-bg: rgba\(217, 119, 6, 0\.04\);/);
  assert.doesNotMatch(globalsCss, /--ahub-kicker-fg/);
});

test('fonts · Geist Mono (globals --font-mono) + Material Symbols (root layout) · no font loading in route', () => {
  assert.match(globalsCss, /--font-mono:\s*'Geist Mono'/);
  assert.match(rootLayout, /Material Symbols/);
  assert.match(rootLayout, /Geist Mono/);
  assert.doesNotMatch(css, /@import|@font-face/);
});

test('icons · MSIcon reused from @/components/shell/icons in every icon-bearing v8 component', () => {
  for (const [name, s] of Object.entries({ verdict, delta, trust, cashflow, pivot, signals, ai, rail, periodPicker, toggle })) {
    assert.match(s, /from '@\/components\/shell\/icons'/, `MSIcon import in ${name}`);
    assert.match(s, /<MSIcon /, `MSIcon usage in ${name}`);
  }
});

// ─── Route wiring · barrel · client boundary ─────────────────────────────────

test('page.tsx · spreads mock trust/verdict/delta · forwards S4–S8 · imports route css', () => {
  assert.match(page, /trustStrip=\{<HeaderTrustStrip variant="ahub" \{\.\.\.data\.trust\} \/>\}/);
  assert.match(page, /verdict=\{<VerdictChipCluster variant="ahub" \{\.\.\.data\.verdict\} \/>\}/);
  assert.match(page, /deltaBreakdown=\{<DeltaBreakdownBars variant="ahub" \{\.\.\.data\.delta\} \/>\}/);
  assert.match(page, /attribution=\{<AttributionPivot variant="ahub" rows=\{data\.attributionRows\} \/>\}/);
  assert.match(page, /cashflow=\{<CashflowTileTriple variant="ahub" tiles=\{data\.cashflowTiles\} \/>\}/);
  assert.match(page, /signals=\{<AnalyticsHubSignalsClient signals=\{data\.signals\} resolvedSeed=\{data\.resolvedSeed\} \/>\}/);
  assert.match(page, /anchorRail=\{<AnalyticsHubAnchorRailClient \/>\}/);
  assert.match(page, /import '\.\/analytics-hub-v8\.css';/);
});

test('barrel · exports helpers + types · annotation exports removed (D445 carve-out)', () => {
  for (const sym of ['buildDeltaBars', 'ahubMoney', 'ahubSignedMoney', 'moneyS6', 'moneyUsd', 'PIVOT_NATIVE_RATE']) {
    assert.ok(barrel.includes(sym), `barrel export ${sym}`);
  }
  for (const t of ['VerdictModeData', 'WhyPart', 'DeltaTerm', 'DeltaModeData', 'PivotBadge', 'ResolvedItem']) {
    assert.ok(barrel.includes(t), `barrel type ${t}`);
  }
  for (const gone of ['SpecAside', 'AnalyticsHubFooter', 'FOOTER_TITLE', 's2SpecText', 'AhubVerdictSummary']) {
    assert.ok(!barrel.includes(gone), `barrel must NOT export removed annotation symbol ${gone}`);
  }
});

test("client boundary · every v8 source using hooks/handlers starts with 'use client' · shell/page stay RSC", () => {
  const hooky = /\buse(State|Effect|Callback|Ref|Context|Id)\b|onClick=|onKeyDown=|onChange=/;
  for (const [name, s] of Object.entries(V8_SOURCES)) {
    if (hooky.test(s)) assert.ok(s.startsWith("'use client';"), `${name} needs 'use client'`);
  }
  for (const [name, s] of Object.entries({ shell, page })) assert.ok(!s.startsWith("'use client'"), `${name} must stay RSC`);
});

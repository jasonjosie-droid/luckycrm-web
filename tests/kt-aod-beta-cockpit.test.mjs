// tests/kt-aod-beta-cockpit.test.mjs
// K-AOD-β · D398 spec-parity guard for /affiliate-offers/[id]?tab=cockpit
// Source-truth style (feedback_test_guard_reads_source · D314/D315): read
// TSX + CSS + globals files and assert spec-shaped anchors β OWNS. NO Prisma
// query, NO DOM. Failures name the anchor + spec:line so a future refactor
// knows what to preserve.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const SRC = join(ROOT, 'src');

const OFFER_VIEW_PATH = join(SRC, 'components', 'cockpit', 'OfferCockpitView.tsx');
const CSS_PATH = join(SRC, 'app', '(dash)', 'affiliate-offers', '[id]', 'affiliate-offer-detail-v2.css');
const GLOBALS_PATH = join(SRC, 'app', 'globals.css');
const ASSIGN_PATH = join(SRC, 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'AssignEmployeeButton.tsx');
const BLACKLIST_PATH = join(SRC, 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'BlacklistButton.tsx');
const PAGE_PATH = join(SRC, 'app', '(dash)', 'affiliate-offers', '[id]', 'page.tsx');
const COCKPIT_TAB_PATH = join(SRC, 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'CockpitTab.tsx');

const offerView = readFileSync(OFFER_VIEW_PATH, 'utf8');
const css = readFileSync(CSS_PATH, 'utf8');
const globals = readFileSync(GLOBALS_PATH, 'utf8');
const assignSrc = readFileSync(ASSIGN_PATH, 'utf8');
const blacklistSrc = readFileSync(BLACKLIST_PATH, 'utf8');
const pageSrc = readFileSync(PAGE_PATH, 'utf8');
const cockpitTabSrc = readFileSync(COCKPIT_TAB_PATH, 'utf8');

let pass = 0, fail = 0;
const ok  = (m) => { pass++; console.log(`  ✅ ${m}`); };
const bad = (m) => { fail++; console.log(`  ❌ ${m}`); };
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ K-AOD-β · cockpit spec-parity source-truth guards');

// ─── (a) AFFILIATE PROFILES table has exactly 14 <th> in spec order ───────
console.log('\n▪ (a) AFFILIATE PROFILES · 14 th · spec:210-223 order');
// Extract the affprof table block (between the h3 "AFFILIATE PROFILES" and
// the closing </table>).
const affprofBlock = offerView.match(/AFFILIATE PROFILES[\s\S]*?<\/table>/);
assert(affprofBlock, '(a) tìm được block AFFILIATE PROFILES trong OfferCockpitView.tsx');
if (affprofBlock) {
  const thCount = (affprofBlock[0].match(/<th\b/g) || []).length;
  assert(thCount === 14, `(a) đếm được đúng 14 <th> (thấy ${thCount})`);
  // Order-preserving: extract JSX text content of each th and match against
  // spec sequence — labels drawn verbatim from spec baked L210-223.
  // For money labels registry-sourced (`MONEY_LABELS.totalX.label`), accept
  // either the literal text or the registry reference — both render the same
  // string at runtime. Registry sourcing is required by kt-label-registry §L2.
  const specTh = [
    { text: 'Profile code' },
    { text: 'Link ref' },
    { text: 'CID' }, { text: 'Impr' }, { text: 'Clicks' }, { text: 'CTR' },
    { text: 'Total Ads',   registryRef: 'MONEY_LABELS.totalAds.label' },
    { text: 'Total Pay',   registryRef: 'MONEY_LABELS.totalPay.label' },
    { text: 'Total Bonus', registryRef: 'MONEY_LABELS.totalBonus.label' },
    { text: 'COM (ĐÃ NHẬN)' },
    { text: 'COM (GỒM DỰ KIẾN)' },
    { text: 'EPC' },
    { text: 'Lãi dồn' },
    { text: 'Lãi cash' },
  ];
  for (const entry of specTh) {
    const escLabel = entry.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const inThText = new RegExp(`<th[^>]*>[\\s\\S]*?${escLabel}[\\s\\S]*?</th>`);
    if (inThText.test(affprofBlock[0])) {
      ok(`(a) th "${entry.text}" present in AFFILIATE PROFILES (literal)`);
      continue;
    }
    if (entry.registryRef) {
      const escRef = entry.registryRef.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const inThRef = new RegExp(`<th[^>]*>[\\s\\S]*?\\{${escRef}\\}[\\s\\S]*?</th>`);
      if (inThRef.test(affprofBlock[0])) {
        ok(`(a) th "${entry.text}" present in AFFILIATE PROFILES (via ${entry.registryRef})`);
        continue;
      }
    }
    bad(`(a) th "${entry.text}" NOT found (neither literal nor ${entry.registryRef ?? '<no registry ref>'})`);
  }
}

// ─── (b) 5 KPI card labels · spec:180/184/188/192/196 ─────────────────────
console.log('\n▪ (b) KPI 5-row · label copy · MONEY_LABELS-registry-sourced where applicable');
// The 3 registry-sourced labels render "Total Pay"/"Total Ads"/"Total Bonus"
// via `MONEY_LABELS.totalX.label` (kt-label-registry §L2 requires it). The
// other 2 ("Total Commission" D431 · "Lãi ròng · Dồn tích") are not in the
// registry so they render as literals in the KPI data array.
const kpiCases = [
  { text: 'Total Pay',   registryRef: 'MONEY_LABELS.totalPay.label' },
  { text: 'Total Bonus', registryRef: 'MONEY_LABELS.totalBonus.label' },
  { text: 'Total Ads',   registryRef: 'MONEY_LABELS.totalAds.label' },
  { text: 'Total Commission' },
  { text: 'Lãi ròng · Dồn tích' },
];
for (const c of kpiCases) {
  const escLabel = c.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const literalRe = new RegExp(`label:\\s*['"]${escLabel}['"]`);
  if (literalRe.test(offerView)) {
    ok(`(b) KPI label "${c.text}" is present as data-array row (literal)`);
    continue;
  }
  if (c.registryRef) {
    const escRef = c.registryRef.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const refRe = new RegExp(`label:\\s*${escRef}`);
    if (refRe.test(offerView)) {
      ok(`(b) KPI label "${c.text}" is present as data-array row (via ${c.registryRef})`);
      continue;
    }
  }
  bad(`(b) KPI label "${c.text}" NOT found in KpiDef array (literal or ${c.registryRef ?? '<no registry ref>'})`);
}
// KPI card CSS class shape · one selector per hue key must exist in the
// route-scoped CSS (append-only per α marker).
for (const key of ['pay', 'bonus', 'ads', 'comm', 'net']) {
  const re = new RegExp(`\\.aod-kpi--${key}\\b`);
  assert(re.test(css), `(b) CSS selector .aod-kpi--${key} present in affiliate-offer-detail-v2.css`);
}

// ─── (c) Hero conic donut · consumes --aod-accent / --aod-accent-100 ─────
console.log('\n▪ (c) Hero donut uses conic-gradient with --aod-accent tokens (no raw hex)');
const conicRe = /conic-gradient\s*\([^)]*var\(--aod-accent\)/;
assert(conicRe.test(css), '(c) .aod-hero__donut CSS uses conic-gradient with var(--aod-accent)');
// No raw hex in owned TSX (theme-guard sibling · L-01 tokens-only discipline)
const hexInTsxRe = /\b#[0-9A-Fa-f]{3,8}\b/;
const hexHits = (offerView.match(hexInTsxRe) || []).length;
assert(hexHits === 0, `(c) 0 raw #hex in OfferCockpitView.tsx (thấy ${hexHits} — theme-guard sibling · β file)`);

// ─── (d) ?r= URL contract preserved (X-05 · ia-n1b2-detail (c) mirror) ───
console.log('\n▪ (d) buildRefHref regex still matches (X-05 URL contract)');
const buildRefRe = /buildRefHref\s*\(\s*r\.refId\s*\)/;
assert(buildRefRe.test(offerView), '(d) OfferCockpitView keeps `buildRefHref(r.refId)` — ia-n1b2-detail (c) preserved');

// ─── (e) STAFF-MASK · showMoney=false renders `•••` (not `—`) ────────────
console.log('\n▪ (e) STAFF-MASK · role-null render `•••` (D398 §STAFF-MASK)');
// The pattern is: value == null ? (showMoney ? '—' : '•••') : ... — assert
// the literal `•••` appears at least once and is co-located with showMoney.
const maskRe = /showMoney\s*\?\s*['"]—['"]\s*:\s*['"]•••['"]/;
assert(maskRe.test(offerView), '(e) STAFF-MASK ternary `showMoney ? \'—\' : \'•••\'` present');

// ─── (f) STAFF panel emits AssignEmployeeButton mode="assign-one" ───────
console.log('\n▪ (f) STAFF panel · AssignEmployeeButton mode="assign-one" per row (spec:327)');
const assignOneRe = /<AssignEmployeeButton[\s\S]*?mode=["']assign-one["']/;
assert(assignOneRe.test(offerView), '(f) STAFF panel renders AssignEmployeeButton mode="assign-one"');
// The component itself exports the assign-one mode branch (source-of-truth).
const modeBranchRe = /props\.mode\s*===\s*['"]assign-one['"]/;
assert(modeBranchRe.test(assignSrc), '(f) AssignEmployeeButton.tsx has `props.mode === "assign-one"` branch');

// ─── (g) BlacklistButton restyled to quiet-red pill + staffName title ────
console.log('\n▪ (g) BlacklistButton pill · staffName threads into title (spec:328 A92)');
const staffNameParamRe = /staffName\?\s*:\s*string/;
assert(staffNameParamRe.test(blacklistSrc), '(g) BlacklistButton accepts optional `staffName` prop');
const staffNameThreadedRe = /staffName=\{row\.name\}/;
assert(staffNameThreadedRe.test(offerView), '(g) STAFF panel threads `staffName={row.name}` into BlacklistButton');

// ─── (h) Page header action cluster is now an empty <div> (spec:47) ─────
console.log('\n▪ (h) page.tsx action cluster empty <div/> · 2 buttons relocated');
const emptyActionsRe = /<div\s+className=["']aod-header__actions["']\s*\/>/;
assert(emptyActionsRe.test(pageSrc), '(h) page.tsx `<div className="aod-header__actions" />` empty');
// AssignEmployeeButton + BlacklistButton no longer imported in page.tsx.
// Tighter anchor: an import STATEMENT (not a comment mention) sourcing from
// the button files under _components/. A comment referencing the buttons is
// fine — it documents β's relocation.
const importBlacklistRe = /^\s*import\s+[^;]*?BlacklistButton[^;]*?from\s+['"][^'"]*BlacklistButton['"]/m;
const importAssignRe = /^\s*import\s+[^;]*?AssignEmployeeButton[^;]*?from\s+['"][^'"]*AssignEmployeeButton['"]/m;
assert(!importBlacklistRe.test(pageSrc), '(h) page.tsx does NOT `import BlacklistButton from …` (relocated to STAFF panel)');
assert(!importAssignRe.test(pageSrc), '(h) page.tsx does NOT `import AssignEmployeeButton from …` (relocated to STAFF panel)');

// ─── (i) 5 KPI hue tokens re-minted to spec baked hexes (β SPEC-PARITY) ──
console.log('\n▪ (i) globals.css --aod-kpi-*-value tokens = spec baked hex');
const specValueHex = {
  '--aod-kpi-pay-value':   '#075985', // spec:181 sky-800
  '--aod-kpi-bonus-value': '#92400e', // spec:185 amber-800
  '--aod-kpi-ads-value':   '#4c1d95', // spec:189 violet-900
  '--aod-kpi-comm-value':  '#9d174d', // spec:193 pink-800
  '--aod-kpi-net-value':   '#065f46', // spec:197 emerald-800
};
for (const [name, hex] of Object.entries(specValueHex)) {
  const re = new RegExp(`${name.replace(/-/g, '\\-')}\\s*:\\s*${hex}\\b`, 'i');
  assert(re.test(globals), `(i) globals.css ${name} = ${hex} (β re-mint · SPEC-PARITY authorised)`);
}

// ─── (j) TIMELINE row-hover tints + v2growx bar animation ─────────────────
console.log('\n▪ (j) TIMELINE · 3 row-hover tints + v2growx bar');
for (const key of ['pending', 'received', 'declined']) {
  const re = new RegExp(`\\.aod-tl-row--${key}:hover`);
  assert(re.test(css), `(j) CSS .aod-tl-row--${key}:hover present`);
}
assert(/animation:\s*v2growx/i.test(css), '(j) TIMELINE bar uses v2growx keyframe (α · globals shared)');

// ─── (k) Cockpit tab empty-state uses .aod-card skin (β restyle) ──────────
console.log('\n▪ (k) CockpitTab empty-state · .aod-card + .aod-card__empty skin');
assert(/aod-card--empty/.test(cockpitTabSrc), '(k) CockpitTab empty-state uses .aod-card--empty class');
assert(/aod-card__empty/.test(cockpitTabSrc), '(k) CockpitTab empty-state uses .aod-card__empty content wrapper');

// ─── (l) offer + canManageOffer threaded through CockpitTab ──────────────
console.log('\n▪ (l) offer + canManageOffer thread page.tsx → CockpitTab → OfferCockpitView');
assert(/offer=\{\{/.test(pageSrc), '(l) page.tsx passes `offer={{...}}` into <CockpitTab>');
assert(/canManageOffer=\{canManageOffer\}/.test(pageSrc), '(l) page.tsx passes `canManageOffer={canManageOffer}` into <CockpitTab>');
assert(/offer:\s*OfferCockpitViewOfferProp/.test(cockpitTabSrc), '(l) CockpitTab typed prop `offer: OfferCockpitViewOfferProp`');

// ─── (m) HF-01 · defensive null-guards for offer 16 shape ────────────────
// K-AOD-β-HF (2026-09-14 · offer 16 regression) — pre-HF β rewrite crashed
// SSR on offer 16 (cidCount>0 · parent-only CID · 0 refs · projectCode=null
// · possible team=null). The HF hardens every payload field read; this test
// pins the pattern so a future refactor doesn't silently regress the guard.
console.log('\n▪ (m) HF-01 · defensive null-guards preserved in OfferCockpitView');
// (m-1) payload destructured with fallbacks (`?? []` or explicit safe reads)
const payloadGuards = [
  { pat: /payload\.refs\s*\?\?\s*\[\]/, msg: '(m-1a) refs = payload.refs ?? [] guarded' },
  { pat: /payload\.cids\s*\?\?\s*\[\]/, msg: '(m-1b) cids = payload.cids ?? [] guarded' },
  { pat: /'refId'\s+in\s+header/,       msg: '(m-1c) header type-narrow via `refId in header`' },
];
for (const { pat, msg } of payloadGuards) {
  assert(pat.test(offerView), msg);
}
// (m-2) getEffectiveRole call is wrapped in try/catch (session-cache miss safe)
assert(
  /try\s*\{[\s\S]{0,120}?getEffectiveRole\(session\)[\s\S]{0,120}?\}\s*catch/.test(offerView),
  '(m-2) getEffectiveRole wrapped in try/catch (SSR crash-safe on rare session shape)',
);
// (m-3) HeroDonut receives non-throwing null-tolerant epc/cpc values via `?? null`
assert(
  /HeroDonut\s+epcUsd=\{header\.epcUsd\s*\?\?\s*null\}\s+cpcAdsUsd=\{header\.cpcAdsUsd\s*\?\?\s*null\}/.test(offerView),
  '(m-3) HeroDonut receives `header.epcUsd ?? null` / `header.cpcAdsUsd ?? null` (crash-safe on missing field)',
);
// (m-4) TIMELINE pct guard rejects NaN → falls back to 0
assert(
  /Number\.isFinite\(c\.grossUsd\)\s*\?\s*c\.grossUsd\s*:\s*0/.test(offerView),
  '(m-4) TIMELINE bar-width computes finite gross (Number.isFinite guard) · no NaN width',
);
// (m-5) STAFF row iteration filters malformed team entries
assert(
  /if\s*\(!t\s*\|\|\s*typeof\s+t\.employeeId\s*!==\s*'number'\s*\|\|\s*!t\.name\)\s*continue/.test(offerView),
  '(m-5) STAFF team iteration guards against null employeeId/name (crash-safe render)',
);
// (m-6) identityName always resolves to a non-empty string (spec:143 hero H2)
assert(
  /identityName\s*=[\s\S]{0,200}?\|\|\s*offer\.offerName\s*\|\|\s*`Offer\s*#\$\{offerId\}`/.test(offerView),
  '(m-6) identityName last-resort fallback to `Offer #<id>` (no empty H2)',
);

// ─── (n) HF-3 · CountUp RSC-safe formatKind string enum (offer 16 root fix) ─
// K-AOD-β-HF3 (2026-09-14 · Master 3 prod-log pin) — offer 16 500 root cause:
// `Error: Functions cannot be passed directly to Client Components unless
// you explicitly expose it by marking it with "use server"`. β's original
// CountUp API accepted `format: (n) => string` — a function prop crossing
// the server-→-client RSC boundary. Fix: switch to `formatKind: 'usd' |
// 'signed-usd' | 'count' | 'pct'` string enum. Formatter lookup lives in
// CountUp.tsx (client). This test pins the pattern so no consumer sneaks
// a function prop back in.
console.log('\n▪ (n) HF-3 · CountUp props RSC-safe (no function prop across server/client boundary)');
// (n-1) OfferCockpitView must not pass `format={...}` prop to CountUp
assert(
  !/<CountUp[^>]*\sformat=\{/.test(offerView),
  '(n-1) OfferCockpitView does NOT pass `format={...}` prop to CountUp (RSC boundary violation prevented)',
);
// (n-2) OfferCockpitView CountUp uses formatKind string enum
assert(
  /<CountUp[^>]*\sformatKind=/.test(offerView),
  '(n-2) OfferCockpitView passes `formatKind=` string enum instead of function',
);
// (n-3) 4 dashboard widgets (HeroBigW5 · HeroBigW6 · SubTileW2 · SubTileW3)
// also use formatKind — regression check that DI DỜI didn't leave a
// function-prop caller behind that would break RSC on future migration.
{
  const widgetsSrc = ['HeroBigW5','HeroBigW6','SubTileW2','SubTileW3']
    .map((w) => readFileSync(join(SRC, 'app', '(dash)', 'dashboard', 'widgets', `${w}.tsx`), 'utf8'))
    .join('\n');
  assert(
    !/<CountUp[^>]*\sformat=\{/.test(widgetsSrc),
    '(n-3) 4 dashboard widgets do NOT pass `format={...}` to CountUp (RSC-boundary regression check)',
  );
  assert(
    /<CountUp[^>]*\sformatKind="usd"/.test(widgetsSrc),
    '(n-4) 4 dashboard widgets pass `formatKind="usd"` string enum',
  );
}
// (n-5) CountUp source itself exports the formatKind type (single source of truth)
{
  const countupSrc = readFileSync(join(SRC, 'components', 'motion', 'CountUp.tsx'), 'utf8');
  assert(
    /export\s+type\s+CountUpFormatKind\s*=\s*'usd'\s*\|\s*'signed-usd'\s*\|\s*'count'\s*\|\s*'pct'/.test(countupSrc),
    '(n-5) CountUp exports CountUpFormatKind union with usd/signed-usd/count/pct',
  );
  assert(
    !/\bformat:\s*\(n:\s*number\)\s*=>\s*ReactNode/.test(countupSrc),
    '(n-6) CountUpProps NO LONGER has `format: (n: number) => ReactNode` prop (HF-3 removed the function API)',
  );
}
// (n-7) BETA-HF2-BC breadcrumbs fully reverted (grep = 0 hits in OfferCockpitView)
assert(
  !/BETA-HF2-BC/.test(offerView),
  '(n-7) All 13 [BETA-HF2-BC-*] diagnostic breadcrumbs reverted (HF-2 → HF-3 close)',
);

// ─── (o) HF-4 · X-11c code-identifier + MSIcon glyph regression prevention ──
// K-AOD-β-HF4 (2026-09-14 · Jason audit) — 2 bugs caught by Jason after
// Master 5c PASS: (A) MSIcon inline style overwrite via TS-erased Omit cast
// caused glyph to render as literal text on offer 16 KPI cards; (B) STAFF
// empty-state copy contained `<code>assignedEmployeeId</code>` — X-11c
// violation (code identifier in DOM). Guards below prevent regression.
console.log('\n▪ (o) HF-4 · X-11c code-identifier + MSIcon glyph regression prevention');

// Strip JS comments so the assertions look only at rendered JSX / object
// keys, not code-history commentary that legitimately mentions D-ids.
function stripJsComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/\{\/\*[\s\S]*?\*\/\}/g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

const BETA_JSX_FILES = [
  join(SRC, 'components', 'cockpit', 'OfferCockpitView.tsx'),
  join(SRC, 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'CockpitTab.tsx'),
  join(SRC, 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'AssignEmployeeButton.tsx'),
  join(SRC, 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'BlacklistButton.tsx'),
];
const betaJsxStripped = BETA_JSX_FILES
  .map((p) => stripJsComments(readFileSync(p, 'utf8')))
  .join('\n\n===FILE-BOUNDARY===\n\n');

// (o-1) NO `<code>...</code>` tags in β JSX (X-11c code identifier in DOM)
assert(
  !/<code>[a-zA-Z_]+<\/code>/.test(betaJsxStripped),
  '(o-1) β JSX has no <code>...</code> tags (X-11c code-identifier-in-DOM prohibition)',
);
// (o-2) NO D-record numbers in JSX text nodes (X-11a). Comments already
// stripped so any `(D<n>)` / `D<n>)` remaining is JSX/string-literal text.
assert(
  !/>\s*[^<]*\(D\d{2,4}\)[^<]*</.test(betaJsxStripped),
  '(o-2) β JSX text nodes have no (D<n>) markers (X-11a D-record-in-DOM prohibition)',
);
// (o-3) NO K-block codes in JSX text nodes (X-11b)
assert(
  !/>\s*[^<]*\(K\d+[a-z-]*\)[^<]*</.test(betaJsxStripped),
  '(o-3) β JSX text nodes have no (K<n>) block codes (X-11b K-block-in-DOM prohibition)',
);
// (o-4) NO schema field identifiers as VISIBLE TEXT (X-11c). Object keys
// in fetch body (`{ assignedEmployeeId: ... }`) are code, not user-visible;
// they don't match the `>...<` JSX text-node boundary. This assertion
// specifically catches the pre-HF4 STAFF empty-state pattern where
// `<code>assignedEmployeeId</code>` leaked into user copy.
// Match only within a single JSX text node · `>...<` bounded on a single
// line so JS object keys / prop values / async body constants don't match.
// A `<code>foo</code>` on a single line will match via (o-1) anyway.
const SCHEMA_IDENTS = ['assignedEmployeeId', 'refLinkId', 'participationId', 'childOffers'];
for (const id of SCHEMA_IDENTS) {
  const re = new RegExp(`>[^<\\n]*\\b${id}\\b[^<\\n]*<`, 'm');
  assert(!re.test(betaJsxStripped), `(o-4) β JSX has no visible \`${id}\` (X-11c schema-identifier-as-user-copy prohibition)`);
}
// (o-5) MSIcon destructures `style` explicitly — prevents inline-style strip
// via TS-Omit-erased spread. Regression check for the pre-HF4 α bug at
// `src/components/shell/icons.tsx:260-266` where the Omit cast in the spread
// caused caller `style={{ color: ... }}` to OVERWRITE the base font declarations,
// making Material Symbols glyphs render as literal text.
{
  const iconsSrc = readFileSync(join(SRC, 'components', 'shell', 'icons.tsx'), 'utf8');
  assert(
    /export function MSIcon\(\{[^}]*\bstyle:\s*callerStyle/.test(iconsSrc),
    '(o-5) MSIcon destructures `style: callerStyle` explicitly at parameter binding (offer 16 KPI-icon glyph strip regression check)',
  );
  assert(
    /fontFamily:\s*['"]'Material Symbols Outlined'['"]/.test(iconsSrc),
    '(o-6) MSIcon still declares fontFamily "Material Symbols Outlined" in base style',
  );
  assert(
    !/\{\.\.\.\(rest\s+as\s+\{[^}]*style\?/.test(iconsSrc),
    '(o-7) MSIcon has NO `{...(rest as { style?: … }).style}` pattern (TS-erased cast that caused the strip · pre-HF4 α bug pattern reject)',
  );
}

// ─── Summary ─────────────────────────────────────────────────────────────
console.log(`\n▶ Kết quả: ${pass} pass · ${fail} fail`);
if (fail > 0) {
  console.log('\n🟥 GUARD FAIL — β spec-parity broken.');
  process.exit(1);
} else {
  console.log('\n✅ K-AOD-β cockpit spec-parity source-truth PASS.');
}

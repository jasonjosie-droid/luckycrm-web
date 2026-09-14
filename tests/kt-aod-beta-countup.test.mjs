// tests/kt-aod-beta-countup.test.mjs
// K-AOD-β · L-02 second-copy law · single rAF-count-up implementation across
// src/. Prior state: 4 identical rAF loops in dashboard widgets W5/W6/W2/W3.
// β DI DỜI to src/components/motion/CountUp.tsx (D148 THỪA KẾ).
// This guard grep-counts `requestAnimationFrame` in src/** and asserts it
// lives in exactly ONE file — CountUp.tsx.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const SRC = join(ROOT, 'src');
const CANONICAL_HOME = join(SRC, 'components', 'motion', 'CountUp.tsx').replace(/\\/g, '/');

let pass = 0, fail = 0;
const ok  = (m) => { pass++; console.log(`  ✅ ${m}`); };
const bad = (m) => { fail++; console.log(`  ❌ ${m}`); };
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ K-AOD-β · countup single-impl guard');

// ─── walk src/**/*.{ts,tsx,mts} and collect files that contain rAF calls ──
const rafRe = /\brequestAnimationFrame\s*\(/;
const rafHits = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    let st;
    try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) {
      // Skip generated / third-party subtrees.
      if (name === 'node_modules' || name === '.next' || name === 'pandora') continue;
      walk(p);
      continue;
    }
    if (!/\.(?:tsx?|mts|mjs)$/.test(name)) continue;
    const src = readFileSync(p, 'utf8');
    if (rafRe.test(src)) rafHits.push(p.replace(/\\/g, '/'));
  }
}
walk(SRC);

// ─── (a) exactly ONE file contains rAF calls ──────────────────────────────
console.log('\n▪ (a) src/** contains exactly ONE file with requestAnimationFrame');
assert(
  rafHits.length === 1,
  `(a) requestAnimationFrame appears in ${rafHits.length} src/** file(s) — expected 1${rafHits.length ? `. Files: ${rafHits.map((p) => relative(ROOT, p)).join(' , ')}` : ''}`,
);

// ─── (b) that one file is @/components/motion/CountUp.tsx ────────────────
console.log('\n▪ (b) that file is the canonical CountUp home');
if (rafHits.length === 1) {
  assert(
    rafHits[0] === CANONICAL_HOME,
    `(b) rAF home = ${relative(ROOT, rafHits[0])} (expected src/components/motion/CountUp.tsx · D148 THỪA KẾ · L-02)`,
  );
}

// ─── (c) CountUp exports { value, format, duration, className, style } ────
console.log('\n▪ (c) CountUp public shape · value + format required, duration/className/style optional');
const countupSrc = readFileSync(CANONICAL_HOME, 'utf8');
assert(/export\s+type\s+CountUpProps/.test(countupSrc), '(c) exports type CountUpProps');
assert(/value:\s*number\s*\|\s*null\s*\|\s*undefined/.test(countupSrc), '(c) value: number | null | undefined');
assert(/formatKind\?:\s*CountUpFormatKind/.test(countupSrc), '(c) formatKind?: CountUpFormatKind (HF-3 · RSC-safe string enum · replaced function prop)');
assert(/duration\?:\s*number/.test(countupSrc), '(c) duration?: number optional');
assert(/prefers-reduced-motion/.test(countupSrc), '(c) reduced-motion respected');
assert(/cancelAnimationFrame/.test(countupSrc), '(c) rAF cancelled on unmount / dep change');

// ─── (d) 4 dashboard widgets consume CountUp (import path stable) ────────
console.log('\n▪ (d) 4 dashboard widgets (HeroBigW5 / HeroBigW6 / SubTileW2 / SubTileW3) import CountUp');
const widgetPaths = [
  ['HeroBigW5', join(SRC, 'app', '(dash)', 'dashboard', 'widgets', 'HeroBigW5.tsx')],
  ['HeroBigW6', join(SRC, 'app', '(dash)', 'dashboard', 'widgets', 'HeroBigW6.tsx')],
  ['SubTileW2',  join(SRC, 'app', '(dash)', 'dashboard', 'widgets', 'SubTileW2.tsx')],
  ['SubTileW3',  join(SRC, 'app', '(dash)', 'dashboard', 'widgets', 'SubTileW3.tsx')],
];
const importRe = /import\s*\{\s*CountUp\s*\}\s*from\s*['"]@\/components\/motion\/CountUp['"]/;
for (const [name, path] of widgetPaths) {
  const src = readFileSync(path, 'utf8');
  assert(importRe.test(src), `(d) ${name}.tsx imports { CountUp } from '@/components/motion/CountUp'`);
  // Widgets no longer own an inline rAF loop (retired to CountUp).
  assert(!rafRe.test(src), `(d) ${name}.tsx does NOT own a local requestAnimationFrame loop`);
}

// ─── (e) OfferCockpitView also consumes CountUp for KPI values ───────────
console.log('\n▪ (e) OfferCockpitView imports CountUp for hero + KPI values');
const offerSrc = readFileSync(join(SRC, 'components', 'cockpit', 'OfferCockpitView.tsx'), 'utf8');
assert(importRe.test(offerSrc), '(e) OfferCockpitView.tsx imports CountUp');
assert(/<CountUp\b/.test(offerSrc), '(e) OfferCockpitView.tsx renders <CountUp .../> at least once');

// ─── Summary ─────────────────────────────────────────────────────────────
console.log(`\n▶ Kết quả: ${pass} pass · ${fail} fail`);
if (fail > 0) {
  console.log('\n🟥 GUARD FAIL — countup DI DỜI incomplete or drifted.');
  process.exit(1);
} else {
  console.log('\n✅ K-AOD-β countup single-impl guard PASS.');
}

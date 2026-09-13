// kt-aod-alpha-tokens (K-AOD-α · 2026-09-13 · D398 §Tokens · E35 orphan check)
//
// Parses the `K-AOD-α · Route-scoped tokens` block in src/app/globals.css and
// asserts that every declared `--aod-*` custom property has AT LEAST ONE
// consumer somewhere in:
//   · src/app/(dash)/affiliate-offers/[id]/**            (route body · α + β + γ + δ + ε land here)
//   · src/app/(dash)/affiliate-offers/[id]/affiliate-offer-detail-v2.css  (route-scoped skin)
//   · src/components/{cockpit,commission,enrichment,motion,shell,timeframe,form,filter-chips}/**
//   · src/components/ExplainButton.tsx  (α consumes for the ? button)
// OR the token's DECLARATION line carries a deferral marker of the form
//   `/* consumer: <β|γ|δ|ε> */`  (or a combined list like `/* consumer: β · γ */`).
//
// The check is source-truth per feedback_test_guard_reads_source HARD — parses
// the LIVE globals.css and greps LIVE consumer files at test time.
//
// Master m4 at kỳ close asserts 0 deferral markers remain (all β/γ/δ/ε
// consumers landed) — that assertion belongs to the KỲ_CLOSE test, not here.
// This α-scope test allows deferral markers; it forbids orphan tokens
// (declared but with neither a consumer nor a marker).
//
// RED→GREEN proof (per RULES_COMMON §3.2 · SHIP §Tests):
//   1. Mint a new token in globals.css with no consumer and no deferral marker.
//   2. Run this test → RED with the orphan token listed.
//   3. Add `/* consumer: β */` at end of the declaration line.
//   4. Re-run → GREEN.
// (Cycled 2026-09-13 by w-aod-a on --aod-footer-ink; see SHIP §Tests.)

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const GLOBALS_CSS = join(ROOT, 'src', 'app', 'globals.css');
const SKIN_CSS = join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', 'affiliate-offer-detail-v2.css');

const CONSUMER_ROOTS = [
  join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]'),
  join(ROOT, 'src', 'components', 'cockpit'),
  join(ROOT, 'src', 'components', 'commission'),
  join(ROOT, 'src', 'components', 'enrichment'),
  join(ROOT, 'src', 'components', 'motion'),
  join(ROOT, 'src', 'components', 'shell'),
  join(ROOT, 'src', 'components', 'timeframe'),
  join(ROOT, 'src', 'components', 'form'),
  join(ROOT, 'src', 'components', 'filter-chips'),
];

// Extract only the K-AOD-α block from globals.css — the `--aod-*` declarations
// live between the `K-AOD-α · Route-scoped tokens` marker and the closing `}`
// of that `:root { … }` block. Read to end-of-block via a `}` at column 0.
function readAodTokens() {
  const src = readFileSync(GLOBALS_CSS, 'utf8');
  const startIdx = src.indexOf('K-AOD-α · /affiliate-offers/[id] route-scoped tokens');
  assert.ok(startIdx > 0, 'K-AOD-α block marker missing from globals.css');
  const rootStart = src.indexOf(':root {', startIdx);
  assert.ok(rootStart > 0, ':root { block after K-AOD-α marker missing');
  const blockEnd = src.indexOf('\n}', rootStart);
  assert.ok(blockEnd > 0, 'closing }  of K-AOD-α :root block missing');
  const body = src.slice(rootStart, blockEnd);
  const tokens = [];
  const DECL = /^(\s*)(--aod-[a-z0-9_-]+)\s*:\s*[^;]+;(.*)$/gm;
  let m;
  while ((m = DECL.exec(body)) !== null) {
    const name = m[2];
    const trailing = m[3] || '';
    // Deferral marker: `/* … consumer: β … */` — anywhere inside a trailing
    // comment (not necessarily its own comment block). The first token after
    // `consumer:` is the receiving block (β|γ|δ|ε|α).
    const deferMatch = trailing.match(/\bconsumer:\s*([βγδεα])/);
    tokens.push({ name, deferred: !!deferMatch, deferredTo: deferMatch ? deferMatch[1].trim() : null });
  }
  return tokens;
}

function* walkFiles(dir) {
  let entries;
  try { entries = readdirSync(dir); } catch { return; }
  for (const name of entries) {
    if (name === 'node_modules' || name === '.next') continue;
    const p = join(dir, name);
    let st;
    try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) yield* walkFiles(p);
    else if (/\.(tsx?|mjs|css)$/.test(name)) yield p;
  }
}

function collectConsumerText() {
  const parts = [];
  for (const root of CONSUMER_ROOTS) {
    for (const f of walkFiles(root)) parts.push(readFileSync(f, 'utf8'));
  }
  // The skin CSS is a first-class consumer surface for tokens the CSS itself
  // resolves via var(). Include it even if it lives inside the app tree.
  try { parts.push(readFileSync(SKIN_CSS, 'utf8')); } catch {}
  // globals.css counts as a consumer surface too: composite tokens like
  // --aod-grad-spine-<slug>-chip resolve --aod-spine-<slug>-chip-a inside
  // globals.css itself (mint pattern). But we EXCLUDE the K-AOD-α block's
  // own declarations (the LHS `--aod-…:` lines) so a token isn't counted as
  // its own consumer. Only value-side references (`var(--aod-…)`) count.
  try {
    const g = readFileSync(GLOBALS_CSS, 'utf8');
    // Strip `--aod-…: …;` LHS occurrences by masking the `--aod-` at column 0
    // of each declaration (leave value-side `var(--aod-…)` intact).
    const masked = g.replace(/^(\s*)--aod-([a-z0-9_-]+)\s*:/gm, '$1__aod_decl_$2:');
    parts.push(masked);
  } catch {}
  return parts.join('\n\n');
}

test('K-AOD-α · every --aod-* token has ≥1 consumer OR carries deferral marker', () => {
  const tokens = readAodTokens();
  assert.ok(tokens.length >= 100, `expected 100+ --aod-* declarations, got ${tokens.length}`);
  const haystack = collectConsumerText();
  const orphans = [];
  for (const t of tokens) {
    if (t.deferred) continue;
    // Consumer reference: `var(--aod-…)` in CSS · or the bare token name in
    // an inline `style={{ … }}` (rare). We match the token name substring.
    if (!haystack.includes(t.name)) orphans.push(t.name);
  }
  assert.equal(
    orphans.length,
    0,
    `[K-AOD-α orphan] ${orphans.length} --aod-* token(s) declared with neither a consumer nor a /* consumer: β|γ|δ|ε */ marker. Add a consumer in the α-owned surface or mark the deferral. First 10:\n  ${orphans.slice(0, 10).join('\n  ')}`,
  );
});

test('K-AOD-α · deferral markers name at least one block (β|γ|δ|ε|α) as the first token', () => {
  // A marker like "β · spec:140" is fine — the first token (before `·`, `,`
  // or whitespace) must be a block letter. Everything after is free-form
  // annotation (usually a spec:line pointer or CR note).
  const tokens = readAodTokens().filter((t) => t.deferred);
  const bad = tokens.filter((t) => {
    const first = (t.deferredTo || '').split(/[·,\s]+/)[0];
    return !/^(?:β|γ|δ|ε|α)$/.test(first);
  });
  assert.equal(
    bad.length,
    0,
    `deferral marker must lead with β|γ|δ|ε|α. Bad markers:\n  ${bad.slice(0, 10).map((t) => `${t.name} → "${t.deferredTo}"`).join('\n  ')}`,
  );
});

test('K-AOD-α · at least the 6 spine slugs each have a full 10-attr token set', () => {
  const SLUGS = ['cockpit', 'profile', 'ads', 'commission', 'cashflow', 'history'];
  const ATTRS = ['bg', 'border', 'chip-a', 'chip-b', 'label-a', 'label-b', 'arrow', 'ring', 'chip-ring', 'shadow'];
  const names = new Set(readAodTokens().map((t) => t.name));
  const missing = [];
  for (const slug of SLUGS) {
    for (const attr of ATTRS) {
      const name = `--aod-spine-${slug}-${attr}`;
      if (!names.has(name)) missing.push(name);
    }
  }
  assert.equal(
    missing.length,
    0,
    `spine token grid incomplete (need 60 = 6 slugs × 10 attrs). Missing:\n  ${missing.join('\n  ')}`,
  );
});

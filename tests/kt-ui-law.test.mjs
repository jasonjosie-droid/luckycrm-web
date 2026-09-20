// kt-ui-law · seven UI_LAW guards (K-UI-BUGFIX · Wave 6 · 2026-08-30).
//
// Guards born here (UI_LAW §6 nợ guard chain):
//   G-01 · S-11 · radius outside {4,6,8}          → forbids rounded-xl/2xl/3xl + rounded-[Npx]
//   G-02 · S-12 · no shadow, hairline only        → forbids shadow-* · boxShadow · ring-* · @keyframes box-shadow
//   G-03 · S-03 · semantic color as chrome        → forbids gradient/hero backgrounds carrying good/bad/warn (info exempt)
//   G-04 · S-13 · gradient as content-block bg    → forbids bg-gradient-* on JSX; CSS .gag-brand-logo exempt (STOP-5 α)
//   G-07 · X-12 · ISO thô ra UI                   → forbids date.slice(0,10) rendered inside JSX
//   G-08 · S-07 · Instrument Serif on VI text     → forbids font-serif className + inline serif fontFamily
//   G-09 · asset loaded but unused                → asserts Google Fonts URL declares only Geist + Geist Mono
//
// Strip-comments preprocessor is reused from tests/_lib/strip-comments.mjs
// (identical bytes across parallel workers · Wave 6 · not the 71 hand-rolled copies).
//
// Baseline ratchet per ARCHITECTURE_CONTRACT §3.3 :
//   - one baseline file per guard at tests/__baselines__/ui-law-<name>.txt
//   - guard is RED when currentHits has any entry not in baseline
//   - guard is GREEN when currentHits ⊆ baseline
//   - baseline entries that no longer match (fixed) emit a WARN so ratchet can co
//
// SHADOW_ALLOWLIST is exported at top (STOP-1 escalated to Jason · currently empty).
// When Jason rules keep --shadow-panel, add the 5 real consumers here and remove
// them from baseline; that is a ONE-LINE edit, not a guard rewrite.
//
// Ⓜ RED→GREEN evidence per guard lives in the ship report, not this file
// (D177/D281 · guard proves mechanism; ship report proves the mutation cycle).

import { readFileSync, readdirSync, statSync, existsSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { stripComments } from './_lib/strip-comments.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');
const BASELINE_DIR = join(__dirname, '__baselines__');
const LAYOUT_TSX = join(ROOT, 'src', 'app', 'layout.tsx');
const GLOBALS_CSS = join(ROOT, 'src', 'app', 'globals.css');

// ─── G-02 shadow allowlist (STOP-1 · Jason ruled β on 2026-08-30) ────────────
// Rule: --shadow-panel is the ONLY legal shadow in the codebase. --m11-shadow-panel
// is its Wave-1 legacy alias, kept alive at globals.css:244. Any line that
// references either token is allowed (both the token DEFINITION and its
// consumption via var(...)). Everything else — Tailwind shadow-*, drop-shadow,
// ring-*, hardcoded rgba box-shadow — is a violation.
// SOURCE: STOP-1 β (Jason ruling 2026-08-30, D-record pending from MASTER).
// Adding a third token here weakens the law; new entries require a new D-record.
// K-DASH-V2-SHELL (2026-09-07 · D371 spec parity) added --dv2-shadow-* tokens
// declared in globals.css :root chrome block · consumed by AppBar / RailNav /
// DrawerNav / NotificationBell inline styles + .gag-drawer-item.active inset
// shadow indicator. Each token names the site verbatim (workspace / toggle /
// search / badge / avatar / appbar / drawer-active) — additions ONLY under
// the D371 justification which is the K-DASH-V2-SHELL sub-block SHIP report.
export const SHADOW_ALLOWLIST = [
  '--shadow-panel', '--m11-shadow-panel',
  '--dv2-shadow-workspace', '--dv2-shadow-toggle', '--dv2-shadow-search',
  '--dv2-shadow-badge', '--dv2-shadow-avatar', '--dv2-shadow-avatar-hi',
  '--dv2-shadow-appbar', '--dv2-drawer-active-shadow', '--dv2-sync-dot-ring',
  '--dv2-ring-accent', '--dv2-ring-emerald', '--dv2-ring-emerald-soft',
  '--dv2-shadow-tip',
  // K-DASH-V2-CHART additions · chart card + donut card + chart tooltip
  '.dv2-chart-card', '.dv2-donut-card', '.dv2-chart-tip',
  // K-DASH-V2-BOTTOM · v2ring alert-icon pulse (globals.css keyframe) +
  // AlertStrip card boxShadow inline (D371 spec §alert-banner elevation).
  '--dv2-ring-v2ring-a', '--dv2-ring-v2ring-b', '--dv2-ring-v2ring-c',
  '--dv2-shadow-alert-card',
  // K-DASH-V2-SHELL · CSS class-based hovers in globals.css :root chrome block
  // use box-shadow directly (no per-hover token). Include the class names as
  // allowlist tokens: any hover style line references the class name.
  '.dv2-chrome-btn', '.dv2-notif-btn', '.dv2-search-btn', '.dv2-workspace-btn',
  // K-AOD-α (2026-09-13 · D398 spec parity) — route-scoped shadow + ring
  // tokens for /affiliate-offers/[id]. Composite shadow values (0 1px 3px
  // rgba(...)+inset 0 1px 0 rgba(...)) mint one token per role so any
  // consumer references a single --aod-* token instead of raw rgba, keeping
  // theme-guard §1c clean. See globals.css K-AOD-α block for the mint.
  '--aod-shadow-card', '--aod-shadow-btn-pill', '--aod-shadow-btn-hover',
  '--aod-shadow-divider-hl',
  '--aod-ring-timeframe-hover',
  '--aod-spine-cockpit-shadow', '--aod-spine-profile-shadow',
  '--aod-spine-ads-shadow', '--aod-spine-commission-shadow',
  '--aod-spine-cashflow-shadow', '--aod-spine-history-shadow',
  '--aod-spine-cockpit-chip-ring', '--aod-spine-profile-chip-ring',
  '--aod-spine-ads-chip-ring', '--aod-spine-commission-chip-ring',
  '--aod-spine-cashflow-chip-ring', '--aod-spine-history-chip-ring',
  '--aod-spine-cockpit-ring', '--aod-spine-profile-ring',
  '--aod-spine-ads-ring', '--aod-spine-commission-ring',
  '--aod-spine-cashflow-ring', '--aod-spine-history-ring',
  '--aod-spine-node-shadow', '--aod-spine-track-inset',
  // KPI hover shadows minted α · consumed β (E35 deferral marker in
  // globals.css — still allowlisted so β's CSS lands without a second
  // allowlist edit round trip).
  '--aod-kpi-pay-hover-shadow', '--aod-kpi-bonus-hover-shadow',
  '--aod-kpi-ads-hover-shadow', '--aod-kpi-comm-hover-shadow',
  '--aod-kpi-net-hover-shadow',
  // .aod-spine__node--focal CSS rules (affiliate-offer-detail-v2.css) use
  // box-shadow directly with token-composed values. Include class names as
  // allowlist tokens so those hover/focal rule lines pass the substring
  // match without embedding a per-rule shadow token.
  '.aod-spine__node--focal', '.aod-card',
  // K-AOD-ε (2026-09-14 · D398 spec:851/858 · D427 5-mắt outcome probe) —
  // money-row inset bar for history audit table. `box-shadow: inset 3px 0 0
  // var(--aod-spine-cashflow-arrow|--aod-th-red-fg)` is the spec-shaped
  // per-row hue marker; adjacent .aod-spine__node--focal precedent shows the
  // class-name-as-token pattern for α's route-scoped shadows.
  '.aod-audit-row--pos', '.aod-audit-row--neg',
  // K-AFFPROFILE-PAGES-V2 kỳ 3 β (2026-09-15 · w-app-b · Canvas 1 spec parity)
  // — route-scoped shadow tokens minted by α at globals.css K-APP block;
  // consumers .app-shell / .app-hero / .app-meta / .app-tabs / .app-tab-body /
  // .app-kpi-tile:hover / .app-side-card / .app-inline-table wrap + .app-search
  // input:focus ring + HandoverPickerModal shadow-btn-hover carry them via var().
  '--app-shadow-card', '--app-shadow-btn-pill', '--app-shadow-btn-hover',
  '--app-shadow-divider-hl', '--app-ring-tf-hover',
  '--app-kpi-participations-hover-shadow', '--app-kpi-accounts-hover-shadow',
  '--app-kpi-reflinks-hover-shadow', '--app-kpi-commission-hover-shadow',
  // K-MONEY-GRAIN kỳ 4 δ (2026-09-20 · Master 9 phán per D382 mechanism ·
  // route-scoped isolated grant) — Analytics Hub v8 uses one composite shadow
  // token for section cards (spec §S2-§S8 elevate). Print media query resets
  // .ahub-section box-shadow to none for A4 export; both lines are single-consumer.
  '--ahub-shadow-card', '.ahub-section',
  // K-MONEY-GRAIN kỳ 4 ε HF-2 (2026-09-21 · Master 9 gap-list ε.2.21 + ε.5 disclosure ·
  // D382 route-scoped grant) — wrap-chip active state box-shadow per canonical
  // NetworkTablist-v2.dc.html · mobile disclosure trigger + panel shadows.
  '--aac-tab-active-shadow', '.aac-tab', '.aac-tablist-mobile-trigger',
  '.aac-tablist-mobile-panel',
];

// ─── G-04 gradient allowlist (STOP-5 α + K-DASH-V2-SHELL D371) ──────────────
// K-DASH-V2-SHELL adds shell surfaces (rail, drawer) + 3-site brand/avatar
// gradients per Dashboard v2 spec parity. All allowlisted here with D371
// justification (see SHIP_K-DASH-V2-SHELL §7 RỦI RO).
export const GRADIENT_ALLOWLIST_SELECTORS = [
  '.gag-brand-logo',          // globals.css:498 · 24×24 decorative brand mark (legacy · retired)
  '.gag-rail',                // D371 spec §rail §3 · violet-50 → violet-100 gradient bg
  '.gag-drawer',              // D371 spec §drawer §3 · fdfcff → f4f0fe gradient bg
  '--rail-bg', '--drawer-bg', // L2 shell tokens holding the gradients
  '--dv2-brand-grad-appbar',  // D371 3-site EXCEPTION site 1 · app-bar brand text
  '--dv2-brand-grad-footer',  // D371 3-site EXCEPTION site 3 · footer brand text
  '--dv2-avatar-grad',        // D371 3-site EXCEPTION site 2 · avatar
  '--dv2-chart-bar-pos',      // K-DASH-V2-CHART · bar gradient token (emerald)
  '--dv2-chart-bar-neg',      // K-DASH-V2-CHART · bar gradient token (red)
  '--dv2-chart-legend-pos-grad', // K-DASH-V2-CHART · legend swatch mirror
  // K-TREASURY-FUND-V2-α (2026-09-08 · D383 spec parity) — 5 route-scoped
  // gradient tokens, all bám 100% Treasury Fund v2.dc.html headline card /
  // hero / formula-result / profit-subblock backgrounds (spec:141/168/229/
  // 203/305). Same "decorative surface accent" class as the K-DASH-V2-SHELL
  // exceptions above — not a content-block gradient, a spec-mandated card
  // surface treatment for the /treasury/fund route only.
  '--tf-kpi-net-grad', '--tf-kpi-pnl-grad', '--tf-hero-grad',
  '--tf-formula-result-grad', '--tf-profit-grad',
  // K-AOD-α (2026-09-13 · D398 spec:72/73/82/83/92/93/102/103/112/113/122/123)
  // — spine chip + spine label gradients for 6 slugs, one token per grad,
  // consumed by .aod-spine__node--<slug> .aod-spine__chip / .aod-spine__label
  // rules in affiliate-offer-detail-v2.css. Same "decorative surface accent"
  // class as the K-DASH-V2-SHELL / K-TREASURY-FUND-V2-α exceptions above.
  '--aod-grad-spine-cockpit-chip', '--aod-grad-spine-cockpit-label',
  '--aod-grad-spine-profile-chip', '--aod-grad-spine-profile-label',
  '--aod-grad-spine-ads-chip', '--aod-grad-spine-ads-label',
  '--aod-grad-spine-commission-chip', '--aod-grad-spine-commission-label',
  '--aod-grad-spine-cashflow-chip', '--aod-grad-spine-cashflow-label',
  '--aod-grad-spine-history-chip', '--aod-grad-spine-history-label',
  // K-AOD-ε (2026-09-14 · D398 spec:851/858 · money-row highlight) — the
  // audit-log positive/negative rows carry a per-hue gradient background
  // (color-mix + arrow-hex fade to transparent) that mirrors the α spine
  // chip precedent above. Two selectors, one per polarity.
  '.aod-audit-row--pos', '.aod-audit-row--neg',
];

// ─── G-10 checkbox allowlist (STOP-3 β · DataTable is deferred to a merge block) ─
// Two <input type="checkbox"> sites inside src/components/skin/DataTable.tsx use
// their own Tailwind palette (accent-*) instead of .lp-checkbox because DataTable
// itself is deferred to a future L-02 merge block (DataTable-vs-lp-table). Once
// that merge happens, these entries come out of the allowlist. Add new entries
// here ONLY with a new D-record naming the reason.
export const CHECKBOX_LP_ALLOWLIST_FILES = [
  'src/components/skin/DataTable.tsx',
];

// ═════════════════ helpers ═════════════════

function walkFiles(dir, exts) {
  const out = [];
  const entries = readdirSync(dir);
  for (const name of entries) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) {
      if (name === 'node_modules' || name === '.next' || name === '__snapshots__') continue;
      out.push(...walkFiles(p, exts));
    } else if (exts.some((e) => name.endsWith(e))) {
      out.push(p);
    }
  }
  return out;
}

function relPath(p) {
  return relative(ROOT, p).replace(/\\/g, '/');
}

// Load a baseline as a Map from `file:line` entry to captured content (or null
// for legacy bare-entry rows). Format upgrade K-CR-TRUTH Vế 3: each row is
// `<file>:<line> · <trimmed-content>` where content was the source line at
// baseline-write time. Legacy rows (bare `<file>:<line>`) parse as content=null
// so old baselines round-trip without a mandatory rewrite.
function loadBaselineWithContent(name) {
  const path = join(BASELINE_DIR, `ui-law-${name}.txt`);
  const out = new Map();
  if (!existsSync(path)) return out;
  const raw = readFileSync(path, 'utf8');
  for (const rawLine of raw.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const sep = line.indexOf(' · ');
    if (sep === -1) { out.set(line, null); continue; }
    const entry = line.slice(0, sep).trim();
    const content = line.slice(sep + 3).trim();
    out.set(entry, content);
  }
  return out;
}

// Legacy shim — most callers only need the Set of entry strings.
function loadBaseline(name) {
  return new Set(loadBaselineWithContent(name).keys());
}

// Read the trimmed content of a source line at a `file:line` entry. Returns
// null if the file cannot be read or the line no longer exists. Used by
// writeBaseline for content-pairing (DEBT-10 · K-CR-TRUTH Vế 3).
function readEntryContent(entry) {
  const [rel, lineNumStr] = entry.split(':');
  const lineNum = Number(lineNumStr);
  if (!rel || !Number.isFinite(lineNum)) return null;
  const abs = join(ROOT, rel);
  if (!existsSync(abs)) return null;
  const src = readFileSync(abs, 'utf8').split('\n');
  const line = src[lineNum - 1];
  return line == null ? null : line.trim();
}

function writeBaseline(name, hits, comment) {
  const path = join(BASELINE_DIR, `ui-law-${name}.txt`);
  const sorted = [...hits].sort();

  // Capture current content for each new hit — needed for both the paired-check
  // and the on-disk baseline row.
  const currentContentByEntry = new Map();
  for (const e of sorted) {
    currentContentByEntry.set(e, readEntryContent(e));
  }

  // DEBT-10 · K-CR-TRUTH Vế 3 · writeBaseline refuses to add a new entry that
  // does NOT pair by CONTENT with a removed baseline entry, unless
  // UI_LAW_BASELINE_ALLOW_NEW=1. Ratchet with an unguarded env-var release
  // lever is not a ratchet. The flag is intentional and must be typed each
  // time — no silent accept.
  //
  // Format upgrade: baseline rows are `<file>:<line> · <trimmed-content>` so
  // that after line-shift we can pair NEW hits by their content against the
  // ORIGINAL content stored in the OLD baseline (reading current source at an
  // old file:line pulls the shifted content, not the original — that would
  // break drift detection). Legacy bare-entry rows load with content=null and
  // are treated as "cannot pair" — the flag is required to migrate them.
  const prev = loadBaselineWithContent(name);
  if (prev.size > 0) {
    // Pool of previously-baselined contents per file. Only entries whose
    // baselined content is known (new format) contribute.
    const prevContentByFile = new Map();
    for (const [entry, content] of prev.entries()) {
      if (content == null) continue; // legacy bare row · no content to pair against
      const [rel] = entry.split(':');
      if (!prevContentByFile.has(rel)) prevContentByFile.set(rel, new Set());
      prevContentByFile.get(rel).add(content);
    }
    const unpaired = [];
    for (const e of sorted) {
      if (prev.has(e)) continue; // same file:line = drift-zero pair by definition
      const content = currentContentByEntry.get(e);
      if (content == null) continue; // shouldn't happen for current hits
      const [rel] = e.split(':');
      const filePool = prevContentByFile.get(rel);
      if (!filePool || !filePool.has(content)) {
        unpaired.push(`${e} · ${content.slice(0, 100)}`);
      }
    }
    if (unpaired.length > 0 && process.env.UI_LAW_BASELINE_ALLOW_NEW !== '1') {
      const msg = `[UI_LAW] REFUSE writeBaseline ${name}: ${unpaired.length} unpaired new entry(s) not present by content in prior baseline. This may indicate REAL new violations from the same block regenerating the baseline. Set UI_LAW_BASELINE_ALLOW_NEW=1 to override (only after verifying each is a genuine addition, e.g. guard-scope extension or first-time creation).\n  ${unpaired.slice(0, 10).join('\n  ')}${unpaired.length > 10 ? `\n  … and ${unpaired.length - 10} more` : ''}`;
      throw new Error(msg);
    }
  }

  const flagNote = process.env.UI_LAW_BASELINE_ALLOW_NEW === '1' ? ' · UI_LAW_BASELINE_ALLOW_NEW=1' : '';
  const header = `# baseline for UI_LAW guard ${name}\n# generated by tests/kt-ui-law.test.mjs UI_LAW_WRITE_BASELINES=1${flagNote} · ${new Date().toISOString()}\n# ${comment}\n# format: <file>:<line> · <trimmed-source-content> (K-CR-TRUTH Vế 3 · content-pairing)\n\n`;
  const rows = sorted.map((e) => {
    const content = currentContentByEntry.get(e);
    return content == null ? e : `${e} · ${content}`;
  });
  writeFileSync(path, header + rows.join('\n') + '\n', 'utf8');
  console.log(`[UI_LAW] wrote baseline ${name}: ${sorted.length} entries${flagNote}`);
}

/**
 * Return the set of new-violation entries (in `hits` but not in `baseline`).
 * Also returns fixed entries (in baseline but not hits) so the caller can WARN.
 */
function ratchet(hits, baseline) {
  const newHits = [];
  for (const h of hits) if (!baseline.has(h)) newHits.push(h);
  const fixed = [];
  for (const b of baseline) if (!hits.has(b)) fixed.push(b);
  return { newHits, fixed };
}

// State-machine extractor for JSX <input ...> opening tags.
// Brace/string/comment aware — necessary because a line-based grep or a naive
// regex `<input[^>]*?>` terminates at the first `>` character it sees, including
// the `>` inside JSX expression arrows like `onChange={(e) => …}`. That is the
// bug MASTER's k14s2 audit exposed: my initial STOP-2γ sweep missed 10 sites
// on files where `<input` and `className` sit on different lines. This extractor
// tracks brace depth, string quotes, and comment scope; the closing `>` only
// counts when depth === 0. Returns an array of `{ tag, startLine }`.
export function extractInputTags(src) {
  const out = [];
  let i = 0;
  while ((i = src.indexOf('<input', i)) !== -1) {
    const after = src.charCodeAt(i + 6);
    if (!(after === 32 || after === 9 || after === 10 || after === 47 || after === 62)) {
      i += 6;
      continue;
    }
    let j = i + 6;
    let depth = 0;
    let inString = null;
    let inLineComment = false;
    let inBlockComment = false;
    while (j < src.length) {
      const c = src[j];
      const c2 = src[j + 1];
      if (inLineComment) {
        if (c === '\n') inLineComment = false;
      } else if (inBlockComment) {
        if (c === '*' && c2 === '/') { inBlockComment = false; j += 2; continue; }
      } else if (inString) {
        if (c === '\\') { j += 2; continue; }
        if (c === inString) inString = null;
      } else {
        if (c === '/' && c2 === '/') { inLineComment = true; j += 2; continue; }
        if (c === '/' && c2 === '*') { inBlockComment = true; j += 2; continue; }
        if (c === '"' || c === "'" || c === '`') { inString = c; }
        else if (c === '{') depth++;
        else if (c === '}') depth--;
        else if (c === '>' && depth === 0) {
          // startLine = 1-indexed line of the '<' at src[i]
          const before = src.slice(0, i);
          const startLine = (before.match(/\n/g)?.length ?? 0) + 1;
          out.push({ tag: src.slice(i, j + 1), startLine });
          j++;
          break;
        }
      }
      j++;
    }
    i = j;
  }
  return out;
}

function scanLines(files, matcher, opts = {}) {
  const hits = new Set();
  for (const f of files) {
    const raw = readFileSync(f, 'utf8');
    const stripped = opts.stripComments === false ? raw : stripComments(raw);
    const lines = stripped.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (matcher(line, i + 1, f)) {
        hits.add(`${relPath(f)}:${i + 1}`);
      }
    }
  }
  return hits;
}

// ═════════════════ file inventories ═════════════════

// Only .tsx/.ts under src/app + src/components (production code).
// tests/ · scripts/ · prisma/ · third-party · fixtures out of scope.
const TSX_FILES = [
  ...(existsSync(join(SRC, 'app')) ? walkFiles(join(SRC, 'app'), ['.tsx', '.ts']) : []),
  ...(existsSync(join(SRC, 'components')) ? walkFiles(join(SRC, 'components'), ['.tsx', '.ts']) : []),
].filter((f) => !f.includes(`${'src' + '/'}lib`));

const CSS_FILES = [
  join(SRC, 'app', 'globals.css'),
  ...walkFiles(join(SRC, 'app'), ['.css']),
  ...walkFiles(join(SRC, 'components'), ['.css']),
].filter((f, i, arr) => arr.indexOf(f) === i && existsSync(f));

// ═════════════════════════════════════════════════════════════════════════════
//  G-01 · S-11 radius outside {4,6,8}
//
//  TSX scan (K-UI-BUGFIX): Tailwind class `rounded-xl/2xl/3xl/[Npx]`.
//  CSS scan (K-PALETTE-ROOT · MASTER caught a blind spot): raw
//  `border-radius: <Npx>` outside {4,6,8}. `50%` and `≥999px` are
//  allowlisted (unambiguously "make this circular" — legit for avatars/dots).
//  Any other value: baseline or fix. Baseline the 4 existing hits found in
//  globals.css (549 12px · 557 16px · 591 20px · 606 24px); do NOT fix in
//  this block — visible change belongs to K-DASH-HEADLINE / consumer work.
// ═════════════════════════════════════════════════════════════════════════════

const G01_TSX_RE = /\brounded-(?:xl|2xl|3xl|\[[^\]]+\])\b/;
// Matches `border-radius: 12px`, `border-radius: 16px 4px`, `border-radius: 20px 20px 0 0`
// Rejects anything with only 0/{4,6,8}px values and `50%`/`999px` (legit circular).
const G01_CSS_RADIUS_RE = /\bborder-radius\s*:\s*([^;{}]+)/g;

function isAllowedRadiusValue(valuesRaw) {
  const tokens = valuesRaw.replace(/\/\*[\s\S]*?\*\//g, '').trim().split(/\s+/);
  for (const t of tokens) {
    if (t === '0' || t === '0px') continue;
    if (/^(4|6|8)px$/.test(t)) continue;
    if (/^50%$/.test(t)) continue;
    if (/^9{3,}(?:px)?$/.test(t)) continue; // 999+ = circular
    if (/^var\(/.test(t)) continue;         // token reference — trusted
    if (/^inherit$/.test(t)) continue;      // inherits from parent's allowed value
    if (/^unset$/.test(t)) continue;
    return false;
  }
  return true;
}

test('G-01 · S-11 · radius outside {4,6,8} scale is forbidden (TSX Tailwind + CSS border-radius)', () => {
  const tsxHits = scanLines(TSX_FILES, (line) => G01_TSX_RE.test(line));
  const cssHits = new Set();
  for (const f of CSS_FILES) {
    const raw = readFileSync(f, 'utf8');
    const lines = raw.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      G01_CSS_RADIUS_RE.lastIndex = 0;
      let m;
      while ((m = G01_CSS_RADIUS_RE.exec(line)) !== null) {
        if (!isAllowedRadiusValue(m[1])) {
          cssHits.add(`${relPath(f)}:${i + 1}`);
        }
      }
    }
  }
  const hits = new Set([...tsxHits, ...cssHits]);
  if (process.env.UI_LAW_WRITE_BASELINES === '1') {
    writeBaseline('g01-radius', hits, 'S-11 · pre-existing rounded-xl/2xl/3xl/[Npx] + CSS border-radius outside {4,6,8}; ratchet only');
    return;
  }
  const baseline = loadBaseline('g01-radius');
  const { newHits, fixed } = ratchet(hits, baseline);
  if (fixed.length > 0) {
    console.warn(`[G-01] baseline can be shrunk — ${fixed.length} entries no longer match:\n  ${fixed.slice(0, 10).join('\n  ')}`);
  }
  assert.deepEqual(
    newHits,
    [],
    `[G-01 RED] ${newHits.length} new radius violation(s) outside baseline. ` +
      `Use rounded-* on {4,6,8} scale (rounded, rounded-md, rounded-lg) in TSX; ` +
      `use border-radius on {4px,6px,8px} (or 50% / 999px for circular) in CSS. First 10:\n  ${newHits.slice(0, 10).join('\n  ')}`,
  );
});

// ═════════════════════════════════════════════════════════════════════════════
//  G-02 · S-12 no shadow · ring-* is a Tailwind back-door for box-shadow
// ═════════════════════════════════════════════════════════════════════════════

// Tailwind class families: shadow-*, drop-shadow, ring-* (compiles to box-shadow).
// Inline style: boxShadow: ...
// CSS: box-shadow: (inside @keyframes counts).
const G02_TSX_RE = /\b(?:shadow-(?:sm|md|lg|xl|2xl|inner|none|\[[^\]]+\])|drop-shadow(?:-(?:sm|md|lg|xl|2xl|none|\[[^\]]+\]))?|ring-[a-z0-9])\b/;
const G02_INLINE_RE = /\bboxShadow\s*:/;
const G02_CSS_RE = /\bbox-shadow\s*:/;

test('G-02 · S-12 · no shadow / no ring-* Tailwind back-door — hairline only', () => {
  // Walk TSX/TS + CSS collecting shadow hits, filter out lines that reference
  // any allowlisted token (--shadow-panel / --m11-shadow-panel per Jason β).
  const filtered = new Set();
  for (const f of TSX_FILES) {
    const raw = readFileSync(f, 'utf8');
    const stripped = stripComments(raw);
    const lines = stripped.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!G02_TSX_RE.test(line) && !G02_INLINE_RE.test(line)) continue;
      if (SHADOW_ALLOWLIST.some((token) => line.includes(token))) continue;
      filtered.add(`${relPath(f)}:${i + 1}`);
    }
  }
  for (const f of CSS_FILES) {
    const raw = readFileSync(f, 'utf8');
    const lines = raw.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!G02_CSS_RE.test(line)) continue;
      if (SHADOW_ALLOWLIST.some((token) => line.includes(token))) continue;
      filtered.add(`${relPath(f)}:${i + 1}`);
    }
  }
  if (process.env.UI_LAW_WRITE_BASELINES === '1') {
    writeBaseline('g02-shadow', filtered, 'S-12 · shadow/ring pre-existing after --shadow-panel allowlist (STOP-1 β)');
    return;
  }
  const baseline = loadBaseline('g02-shadow');
  const { newHits, fixed } = ratchet(filtered, baseline);
  if (fixed.length > 0) {
    console.warn(`[G-02] baseline can be shrunk — ${fixed.length} entries no longer match:\n  ${fixed.slice(0, 10).join('\n  ')}`);
  }
  assert.deepEqual(
    newHits,
    [],
    `[G-02 RED] ${newHits.length} new shadow violation(s) outside baseline. ` +
      `Remove shadow-* / drop-shadow / ring-* / boxShadow / box-shadow, or add to SHADOW_ALLOWLIST in this file with a D-record justification. First 10:\n  ${newHits.slice(0, 10).join('\n  ')}`,
  );
});

// ═════════════════════════════════════════════════════════════════════════════
//  G-03 · S-03 semantic color as chrome
//
//  Semantic color (good/bad/warn) may only appear on chip/pill/dot/badge — never
//  as a hero/panel/card/section background. Info is DELIBERATE chrome (K5a "KEEP info blue"),
//  exempted here.
//
//  Detection strategy: forbid gradient stops and full-background classes that
//  use badge-good/bad/warn or good-*/bad-*/warn-* families. Chips are typically
//  bg-status-good / bg-badge-good on a <span>, which is scanned but permitted
//  because those small elements are on the ALLOW_CHIP_TAGS list further below.
//  For simplicity we forbid the DANGEROUS pattern: gradient from-{good|bad|warn}
//  or from-badge-{good|bad|warn}. That is the surface Wave 5 shipped a violation on.
// ═════════════════════════════════════════════════════════════════════════════

const G03_RE = /\b(?:from|to|via)-(?:badge-)?(?:good|bad|warn)(?:-[a-z0-9-]+)?\b/;

test('G-03 · S-03 · semantic color (good/bad/warn) forbidden as gradient chrome — info exempt', () => {
  const hits = scanLines(TSX_FILES, (line) => G03_RE.test(line));
  if (process.env.UI_LAW_WRITE_BASELINES === '1') {
    writeBaseline('g03-semantic-chrome', hits, 'S-03 · pre-existing semantic-color gradients; ratchet only (HeroBigW6 badge-good gradient retired at K-DASH-HEADLINE 31/08 · D323/D327 category triple)');
    return;
  }
  const baseline = loadBaseline('g03-semantic-chrome');
  const { newHits, fixed } = ratchet(hits, baseline);
  if (fixed.length > 0) {
    console.warn(`[G-03] baseline can be shrunk — ${fixed.length} entries no longer match:\n  ${fixed.slice(0, 10).join('\n  ')}`);
  }
  assert.deepEqual(
    newHits,
    [],
    `[G-03 RED] ${newHits.length} new semantic-color-as-chrome violation(s). ` +
      `Semantic color (good/bad/warn) is for chips/pills/dots only, never gradient chrome. Info is exempt (--info-* is deliberate). First 10:\n  ${newHits.slice(0, 10).join('\n  ')}`,
  );
});

// ═════════════════════════════════════════════════════════════════════════════
//  G-04 · S-13 gradient as content-block background
//
//  TSX: any bg-gradient-* class is forbidden.
//  CSS: linear-gradient() as background is forbidden EXCEPT on selectors in
//  GRADIENT_ALLOWLIST_SELECTORS (per STOP-5 α — .gag-brand-logo is a 24×24
//  decorative brand mark, not "khối nội dung").
// ═════════════════════════════════════════════════════════════════════════════

const G04_TSX_RE = /\bbg-gradient-(?:to-[tblr]{1,2}|conic|radial)\b/;
const G04_CSS_RE = /\blinear-gradient\s*\(/;

test('G-04 · S-13 · gradient as content-block background is forbidden (JSX + CSS)', () => {
  const tsxHits = scanLines(TSX_FILES, (line) => G04_TSX_RE.test(line));

  // CSS: only flag lines that are NOT preceded by an allowlisted selector nearby.
  // For simplicity we treat globals.css line 498 (.gag-brand-logo) as exempt by
  // scanning ~10 lines back for the allowlisted selector.
  const cssHits = new Set();
  for (const f of CSS_FILES) {
    const raw = readFileSync(f, 'utf8');
    const lines = raw.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (!G04_CSS_RE.test(lines[i])) continue;
      // Walk backward up to 10 lines looking for one of the allowlist selectors
      // as the enclosing block's opening selector.
      const window = lines.slice(Math.max(0, i - 10), i + 1).join('\n');
      const exempt = GRADIENT_ALLOWLIST_SELECTORS.some((sel) => window.includes(sel));
      if (!exempt) cssHits.add(`${relPath(f)}:${i + 1}`);
    }
  }

  const all = new Set([...tsxHits, ...cssHits]);
  if (process.env.UI_LAW_WRITE_BASELINES === '1') {
    writeBaseline('g04-gradient', all, 'S-13 · pre-existing hero gradients; ratchet only (both dashboard heros retired at K-DASH-HEADLINE 31/08 · D323 supersedes D16@20260804 · D327 solid category-token backgrounds)');
    return;
  }
  const baseline = loadBaseline('g04-gradient');
  const { newHits, fixed } = ratchet(all, baseline);
  if (fixed.length > 0) {
    console.warn(`[G-04] baseline can be shrunk — ${fixed.length} entries no longer match:\n  ${fixed.slice(0, 10).join('\n  ')}`);
  }
  assert.deepEqual(
    newHits,
    [],
    `[G-04 RED] ${newHits.length} new gradient-background violation(s). ` +
      `Content blocks use flat tokens; only decorative brand marks may use gradient (edit GRADIENT_ALLOWLIST_SELECTORS with a D-record). First 10:\n  ${newHits.slice(0, 10).join('\n  ')}`,
  );
});

// ═════════════════════════════════════════════════════════════════════════════
//  G-07 · X-12 raw ISO date rendered inside JSX
//
//  Detection: line contains .slice(0, 10) OR .slice(0,10) inside a JSX expression
//  (a { ... } context on the same line). We heuristically flag any JSX line that
//  BOTH opens a `{...` expression AND contains .slice(0, 10). lib/ code that uses
//  slice for lookup keys is excluded because TSX_FILES scope skips src/lib.
// ═════════════════════════════════════════════════════════════════════════════

const G07_RE = /\.slice\s*\(\s*0\s*,\s*10\s*\)/;
const G07_JSX_CONTEXT_RE = /[{>]/;

test('G-07 · X-12 · raw ISO date .slice(0,10) forbidden in rendered JSX', () => {
  const hits = scanLines(TSX_FILES.filter((f) => f.endsWith('.tsx')), (line) => {
    if (!G07_RE.test(line)) return false;
    // Rough JSX-context filter: line must contain { or > (indicating JSX expr or child)
    // and must NOT be a `const foo = ...slice(0,10);` variable assignment (those are
    // in lib helpers already skipped, but be safe).
    if (/^\s*(const|let|var|return|function|export)\s/.test(line)) {
      // Still flag return-of-render lines that emit JSX with slice inline:
      // e.g., `return <span>{d.slice(0,10)}</span>`.
      return /<[a-zA-Z]/.test(line) && G07_JSX_CONTEXT_RE.test(line);
    }
    return G07_JSX_CONTEXT_RE.test(line);
  });
  if (process.env.UI_LAW_WRITE_BASELINES === '1') {
    writeBaseline('g07-iso-date', hits, 'X-12 · pre-existing raw ISO renders (ExpenseChipsW13:48 fixed via fmtDate); ratchet only');
    return;
  }
  const baseline = loadBaseline('g07-iso-date');
  const { newHits, fixed } = ratchet(hits, baseline);
  if (fixed.length > 0) {
    console.warn(`[G-07] baseline can be shrunk — ${fixed.length} entries no longer match:\n  ${fixed.slice(0, 10).join('\n  ')}`);
  }
  assert.deepEqual(
    newHits,
    [],
    `[G-07 RED] ${newHits.length} new raw-ISO-date render violation(s). ` +
      `Use the app-wide date formatter; do not print .slice(0,10) of a date into UI. First 10:\n  ${newHits.slice(0, 10).join('\n  ')}`,
  );
});

// ═════════════════════════════════════════════════════════════════════════════
//  G-08 · S-07 Instrument Serif touching Vietnamese text
//
//  Two back doors:
//    (a) className="font-serif" — Tailwind maps `serif` family to Instrument Serif
//        in tailwind.config.ts:99. Any JSX using font-serif on VI-capable content
//        will render broken (no vietnamese subset).
//    (b) inline `fontFamily: 'Instrument Serif'` or `family: 'serif'` in a style
//        object.
//
//  ALLOWED: `.en` className (declared globals.css:261) — controlled EN-only span.
// ═════════════════════════════════════════════════════════════════════════════

const G08_TSX_RE = /\bfont-serif\b/;
// Match only explicit Instrument Serif inline, NOT `sans-serif` (default sans) or `serif`
// (browser-default serif — bypasses the tailwind mapping and does not load Instrument Serif).
const G08_INLINE_RE = /fontFamily\s*:\s*['"`][^'"`]*Instrument Serif/i;

test('G-08 · S-07 · Instrument Serif must not touch Vietnamese text (no font-serif className, no inline serif family)', () => {
  const hits = scanLines(TSX_FILES, (line) => G08_TSX_RE.test(line) || G08_INLINE_RE.test(line));
  if (process.env.UI_LAW_WRITE_BASELINES === '1') {
    writeBaseline('g08-instrument-serif', hits, 'S-07 · Instrument Serif pre-existing violations (currently 0 after TokensForm fix); ratchet only');
    return;
  }
  const baseline = loadBaseline('g08-instrument-serif');
  const { newHits, fixed } = ratchet(hits, baseline);
  if (fixed.length > 0) {
    console.warn(`[G-08] baseline can be shrunk — ${fixed.length} entries no longer match:\n  ${fixed.slice(0, 10).join('\n  ')}`);
  }
  assert.deepEqual(
    newHits,
    [],
    `[G-08 RED] ${newHits.length} new Instrument-Serif-on-VI violation(s). ` +
      `Use .en class only on EN-only spans; never font-serif or fontFamily:'serif' on VI-capable content. First 10:\n  ${newHits.slice(0, 10).join('\n  ')}`,
  );
});

// ═════════════════════════════════════════════════════════════════════════════
//  G-09 · asset loaded but zero MEANINGFUL consumer
//
//  Assert the Google Fonts URL in src/app/layout.tsx declares ONLY families with
//  real coverage. Post-D370 (K-PALETTE-REV3-PURPLE) the URL declares Geist Mono
//  only — Inter Tight (--font-sans consumer) is loaded via next/font/google in
//  layout.tsx (not via this bare <link>), and Geist regular was retired.
//  Loading Instrument Serif without a real consumer is a network+bytes cost that
//  renders zero characters (MASTER: "I would rather have lối α than a decorative
//  span invented to make a test pass").
// ═════════════════════════════════════════════════════════════════════════════

test('G-09 · Google Fonts URL declares only families with real consumers (Geist Mono · D370)', () => {
  const src = readFileSync(LAYOUT_TSX, 'utf8');
  const linkMatch = src.match(/href="(https:\/\/fonts\.googleapis\.com\/css2\?[^"]+)"/);
  assert.ok(linkMatch, 'src/app/layout.tsx: expected a Google Fonts <link> in <head>');

  const url = linkMatch[1];
  // Extract every family=XXX parameter
  const familyRe = /[?&]family=([^&]+)/g;
  const families = [];
  let m;
  while ((m = familyRe.exec(url)) !== null) {
    const name = decodeURIComponent(m[1]).split(':')[0].replace(/\+/g, ' ');
    families.push(name);
  }
  assert.ok(families.length >= 1, `G-09: no font families parsed from URL ${url}`);

  const FORBIDDEN = ['Instrument Serif'];
  const violations = families.filter((f) => FORBIDDEN.includes(f));
  assert.deepEqual(
    violations,
    [],
    `[G-09 RED] Google Fonts URL declares ${violations.join(', ')} but no meaningful consumer exists in src/. ` +
      `Either remove the family from the URL or wire ≥3 real consumers via .en class and update this guard's FORBIDDEN list.`,
  );

  // Positive coverage: assert the families we DO expect are declared.
  // D370 · Inter Tight moved to next/font/google (not in Google Fonts URL) · Geist retired.
  const REQUIRED = ['Geist Mono'];
  for (const req of REQUIRED) {
    assert.ok(
      families.includes(req),
      `[G-09] Google Fonts URL missing required family "${req}". Current families: ${families.join(', ')}`,
    );
  }
});

// ═════════════════════════════════════════════════════════════════════════════
//  G-10 · every <input type="checkbox"> in JSX carries lp-checkbox
//
//  Born after MASTER's k14s2-audit FIX-1 discovery that the initial STOP-2γ pass
//  missed 10 multi-line JSX inputs (my line-based grep saw `type="checkbox"` on
//  its own line and no `className` on the same line, so no match). The next
//  `<input type="checkbox">` someone adds MUST NOT go back to the OS-default
//  blue silently — this guard now flags it.
//
//  🟥 MULTILINE state-machine extractor is mandatory. A line-based or naive
//  `<input[^>]*?>` regex reproduces the bug this guard exists to prevent —
//  it stops at the first `>` in an arrow function inside a JSX expression.
//  See `extractInputTags` above for the brace/string-aware implementation.
//
//  ALLOWLIST — CHECKBOX_LP_ALLOWLIST_FILES · currently only src/components/skin/DataTable.tsx
//  because that file is on the STOP-3 defer list. Do NOT add new files without
//  a new D-record.
// ═════════════════════════════════════════════════════════════════════════════

test('G-10 · every JSX <input type="checkbox"> carries lp-checkbox (DataTable.tsx exempt per STOP-3 β defer)', () => {
  const bare = [];
  for (const f of TSX_FILES.filter((p) => p.endsWith('.tsx'))) {
    const rel = relPath(f);
    if (CHECKBOX_LP_ALLOWLIST_FILES.includes(rel)) continue;
    const src = readFileSync(f, 'utf8');
    for (const { tag, startLine } of extractInputTags(src)) {
      if (!/type=["']checkbox["']/.test(tag)) continue;
      if (!/\blp-checkbox\b/.test(tag)) {
        bare.push(`${rel}:${startLine}`);
      }
    }
  }
  assert.deepEqual(
    bare,
    [],
    `[G-10 RED] ${bare.length} bare <input type="checkbox"> without .lp-checkbox class. ` +
      `Add className="lp-checkbox" (or extend an existing className with lp-checkbox). ` +
      `If the input intentionally uses a different palette, add its file path to ` +
      `CHECKBOX_LP_ALLOWLIST_FILES at the top of this guard file with a D-record justification. First 10:\n  ${bare.slice(0, 10).join('\n  ')}`,
  );
});

// ═════════════════════════════════════════════════════════════════════════════
//  G-11 · S-15 · category triple integrity
//
//  For every FIXED slot: assert 3 tokens (-stroke, -fill, -text) exist in
//  globals.css AND fill's OKLCH hue matches stroke's OKLCH hue within tolerance
//  (fill is stroke @ α.18 on paper — the archify idiom). Catches "typed the
//  wrong hex for fill" cases where fill would drift off-hue.
// ═════════════════════════════════════════════════════════════════════════════

import { hexToOKLCH, hueDistanceOKLCH, compositeOnPaper, channelDistanceSRGB, luminanceSRGB, contrastRatio } from './_lib/oklch.mjs';

const HUE_SLOTS = ['cyan', 'orange', 'violet', 'green', 'rose'];

function extractCssVarHex(css, tokenName) {
  const re = new RegExp(`${tokenName.replace(/[-]/g, '\\-')}\\s*:\\s*(#[0-9a-fA-F]{3,8})`);
  const m = css.match(re);
  return m ? m[1] : null;
}

test('G-11 · S-15 · every --cat-<slot>-* is a complete triple; fill IS stroke @ α.18 on paper', () => {
  const css = readFileSync(GLOBALS_CSS, 'utf8');
  const paper = '#fafafa';
  const alpha = 0.18;
  const errors = [];
  for (const slot of HUE_SLOTS) {
    const stroke = extractCssVarHex(css, `--cat-${slot}-stroke`);
    const fill = extractCssVarHex(css, `--cat-${slot}-fill`);
    const text = extractCssVarHex(css, `--cat-${slot}-text`);
    if (!stroke) errors.push(`missing --cat-${slot}-stroke`);
    if (!fill) errors.push(`missing --cat-${slot}-fill`);
    if (!text) errors.push(`missing --cat-${slot}-text`);
    if (!stroke || !fill) continue;
    // Fill IS the stroke @ α.18 composited on paper #fafafa (what CSS actually does
    // when it paints rgba(stroke, .18) on #fafafa ground). A typo would exceed
    // 2-unit per-channel drift; the 3-unit tolerance permits rounding of 8-bit
    // channels but rejects a wrong hex.
    const expected = compositeOnPaper(stroke, alpha, paper);
    const drift = channelDistanceSRGB(expected, fill);
    if (!Number.isFinite(drift) || drift > 3) {
      errors.push(`--cat-${slot}: fill ${fill} not stroke ${stroke} @ α${alpha} on ${paper} (expected ${expected}, per-channel drift ${drift})`);
    }
  }
  assert.deepEqual(errors, [], `[G-11 RED] triple integrity failed:\n  ${errors.join('\n  ')}`);
});

// ═════════════════════════════════════════════════════════════════════════════
//  G-12 · S-16 · focal = ĐỘ DÀY only, not sắc
//
//  Forbid combining --focus-ring / --nav-active-* semantics with a category
//  slot on the SAME JSX className. If both appear on the same className, a
//  category-colored node is asked to render focus/active as a HUE (the accent),
//  which S-16 forbids — focus must be a WEIGHT change (1px→2px border /
//  1.0→1.2 SVG stroke).
// ═════════════════════════════════════════════════════════════════════════════

const G12_CAT_RE = /\bcat-(?:cyan|orange|violet|green|rose)-(?:stroke|fill|text)\b/;
const G12_FOCUS_RE = /\b(?:focus|nav-active|nav-active-fg)\b/;

test('G-12 · S-16 · focal is ĐỘ DÀY (border weight), not sắc — cấm --focus-ring/--nav-active on cat-* node', () => {
  const bad = [];
  for (const f of TSX_FILES.filter((p) => p.endsWith('.tsx'))) {
    const raw = readFileSync(f, 'utf8');
    const stripped = stripComments(raw);
    const lines = stripped.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (G12_CAT_RE.test(lines[i]) && G12_FOCUS_RE.test(lines[i])) {
        bad.push(`${relPath(f)}:${i + 1}`);
      }
    }
  }
  assert.deepEqual(
    bad,
    [],
    `[G-12 RED] ${bad.length} identity-token (--focus-ring / --nav-active) mixed with a category slot on the same className. ` +
      `S-16: focus/active is a WEIGHT change (border 1px→2px, SVG stroke 1.0→1.2), NEVER a hue change. First 10:\n  ${bad.slice(0, 10).join('\n  ')}`,
  );
});

// ═════════════════════════════════════════════════════════════════════════════
//  G-13 · S-17 helper · OKLCH hue-distance computable + pairwise minimum report
//
//  Q5(a) MASTER ruling · reading (ii): S-17 is CONSUMER-time adjacency, not
//  MINT-time all-pairs. This guard REPORTS the pairwise minimum from minted
//  tokens (does not fail on distance); adjacency enforcement lives in the
//  consumer's own guard where a spine sequence actually exists. Export
//  `hueDistanceOKLCH` from tests/_lib/oklch.mjs so consumer guards import it.
// ═════════════════════════════════════════════════════════════════════════════

test('G-13 · S-17 helper · pairwise OKLCH hue distance is finite for every cat slot (report only)', () => {
  const css = readFileSync(GLOBALS_CSS, 'utf8');
  const strokes = HUE_SLOTS.map((s) => ({ slot: s, hex: extractCssVarHex(css, `--cat-${s}-stroke`) }));
  const missing = strokes.filter((s) => !s.hex).map((s) => s.slot);
  assert.deepEqual(missing, [], `[G-13] --cat-<slot>-stroke missing for: ${missing.join(', ')}`);

  const pairs = [];
  for (let i = 0; i < strokes.length; i++) {
    for (let j = i + 1; j < strokes.length; j++) {
      const d = hueDistanceOKLCH(strokes[i].hex, strokes[j].hex);
      pairs.push({ a: strokes[i].slot, b: strokes[j].slot, d });
    }
  }
  pairs.sort((x, y) => x.d - y.d);
  console.log(`[G-13] pairwise OKLCH hue distances (sorted asc, first 3):`);
  for (const p of pairs.slice(0, 3)) console.log(`   ${p.a} ↔ ${p.b}: ${p.d.toFixed(2)}°`);
  console.log(`[G-13] consumer S-17: adjacent stage assignments must have distance ≥25°.`);
  assert.ok(
    pairs.every((p) => Number.isFinite(p.d)),
    `[G-13 RED] hueDistanceOKLCH returned non-finite for a pair — check hex format in --cat-*-stroke tokens.`,
  );
});

// ═════════════════════════════════════════════════════════════════════════════
//  G-14 · S-18 · category hues stay on headline cards + axis stages ONLY
//
//  DENY-BY-DEFAULT allowlist (MASTER's inversion note): a shell component added
//  next month is unguarded if we hardcode a FORBIDDEN scope list, so we allowlist
//  the two places category hues are PERMITTED and forbid everywhere else. Adding
//  a new consumer to the allowlist requires a new D-record.
//
//  Currently permitted (K-PALETTE-ROOT is mint-only; no consumer touches yet):
//    - the offer axis (K-AXIS-DIAGRAM territory · worker `-bd`)
//    - the four headline metric cards (K-DASH-HEADLINE territory · D324/D325)
//  Both are FUTURE consumers; nothing in src today should reference --cat-* yet.
// ═════════════════════════════════════════════════════════════════════════════

// K-PALETTE-ROOT minted the tokens with an empty allowlist. K-AXIS-DIAGRAM FIX-2
// (D327 · worker -bd) is the FIRST consumer to land, adding OfferSpine.tsx below.
// Second future consumer will be K-DASH-HEADLINE (four money headline cards ·
// D324/D325 area) — that block adds its own path with its own D-record entry.
// Do NOT preemptively add commented-out entries — a commented-out allowlist
// entry is a live loaded gun (someone uncomments without reading D-record).
// Add per commit, per D-record, per surface.
// Deny-by-default per MASTER's inversion note: a shell component added next month
// is unguarded if we hardcode a FORBIDDEN list, so we allowlist PERMITTED paths.
export const CAT_HUE_ALLOWED_PATHS = [
  // D327 FIX-2 (31/08) · K-AXIS-DIAGRAM · MASTER-ruled per-stage hue mapping (cockpit
  // neutral · profile cyan · ads orange · commission violet · cashflow green · history
  // rose · adjacencies all clear S-17 25° floor · verified by G-06 #6 in
  // tests/kt-axis-single-nav.test.mjs).
  'src/app/(dash)/affiliate-offers/[id]/_components/OfferSpine.tsx',
  // D323/D324/D325/D327/D332 (31/08) · K-DASH-HEADLINE · four money headline cards
  // adopt per-slot hues: HeroBigW6 orange (Commission Received/Commission per D332
  // mode-aware · Jason phán #e14a0e) · HeroBigW5 green (Net Profit · Business ·
  // profit convention + on Jason's chosen 4) · SubTileW3 rose (Total Pay · payment-
  // out) · SubTileW2 violet (Total Ads). Row 1 solid `bg-cat-<slot>-text` cõng chữ
  // trắng (D331 · white on -text clears 7+ all five hues); row 2 nền giấy + viền
  // `border-cat-<slot>-stroke` + số `text-cat-<slot>-text`. Cross-row and in-row
  // adjacency: orange↔green 146° · rose↔violet 84° · orange↔violet 116° · green↔
  // rose 182° — all clear S-17 25° floor with wide margin.
  'src/app/(dash)/dashboard/widgets/HeroBigW6.tsx',
  'src/app/(dash)/dashboard/widgets/HeroBigW5.tsx',
  'src/app/(dash)/dashboard/widgets/SubTileW3.tsx',
  'src/app/(dash)/dashboard/widgets/SubTileW2.tsx',
  // D357 (2026-09-06) · K-ADS-SCANNER-UX-EXTRACT CP-3+CP-6 · S-18 EXCEPTION for filter
  // chip rows ≤6 (StatusChipRow · Đang chạy=cat-orange · Winner=cat-green · VIP=cat-violet ·
  // Tất cả chrome mono) + status banner (BatchStatusBanner · Extract All uses cat-orange
  // as the running-batch highlight, matching Đang chạy semantic). PARTIAL D316 clause 1 +
  // PARTIAL UI_LAW S-18. Adjacency measured OKLCH ≥25° (G-13 tests/ads-scanner/g13-hue-adjacency).
  'src/components/filter-chips/StatusChipRow.tsx',
  'src/components/batch/BatchStatusBanner.tsx',
];

const G14_CAT_HUE_RE = /\bcat-(?:cyan|orange|violet|green|rose)-(?:stroke|fill|text)\b/;

test('G-14 · S-18 · category hues used ONLY inside allowlisted consumer paths (deny-by-default)', () => {
  const bad = [];
  for (const f of TSX_FILES.filter((p) => p.endsWith('.tsx') || p.endsWith('.ts'))) {
    const rel = relPath(f);
    if (CAT_HUE_ALLOWED_PATHS.some((allowed) => rel === allowed || rel.startsWith(allowed + '/'))) continue;
    const raw = readFileSync(f, 'utf8');
    const stripped = stripComments(raw);
    const lines = stripped.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (G14_CAT_HUE_RE.test(lines[i])) {
        bad.push(`${relPath(f)}:${i + 1}`);
      }
    }
  }
  assert.deepEqual(
    bad,
    [],
    `[G-14 RED] ${bad.length} category-hue usage outside allowlist. S-18: category hues stay on headline cards + axis stages ONLY. ` +
      `To add a new consumer path, extend CAT_HUE_ALLOWED_PATHS at the top of this guard file with a D-record justification. First 10:\n  ${bad.slice(0, 10).join('\n  ')}`,
  );
});

// ═════════════════════════════════════════════════════════════════════════════
//  G-15 · CR annotations in globals.css must recompute to the value they claim
//
//  Convention (K-CR-TRUTH · single source · document at top):
//    /* CR --token-a ↔ --token-b = N.NN:1[ · <optional trailing prose>] */
//
//  Grammar admits an optional trailing ` · <prose>` before `*/` so notes like
//  "non-text ≥3.0 ✓" or "S-19 SAFE" can sit next to the number where they
//  document which floor applies. The grammar is written down HERE as the one
//  definition; Ⓜ evidence includes a trailing-prose case to prove the tolerance
//  is real not assumed.
//
//  Guard steps:
//    (a) Parse token table from globals.css: `--x: #hex` OR `--x: var(--y)`,
//        resolve `var()` chains recursively to a leaf hex.
//    (b) Scan every `/* CR ... */` comment.
//    (c) If a comment starts with `/* CR ` but does NOT match the grammar,
//        REJECT (unparseable = RED · "im lặng bỏ qua là cách một guard tự loại
//        mình khỏi việc" per prompt).
//    (d) For each parseable annotation, resolve --a and --b to hex, compute real
//        CR via contrastRatio() from tests/_lib/oklch.mjs, compare to claimed.
//        Drift > 0.05 in EITHER DIRECTION (over or under) → RED. Single-direction
//        proof = FIX per §GUARD.
// ═════════════════════════════════════════════════════════════════════════════

// The grammar. Kept anchored explicitly for machine readability by tools other
// than this test file (e.g. a future editor plugin). Trailing prose is `· <text>`
// where <text> is anything except `*/`.
const G15_CR_ANNOT_RE = /\/\*\s*CR\s+(--[\w-]+)\s+↔\s+(--[\w-]+)\s+=\s+(\d+(?:\.\d+)?):1(?:\s+·\s+[^*]*?)?\s*\*\//g;

// A softer regex to detect `/* CR ...` prefixes so we can flag malformed CR
// comments that don't match the grammar (the "unparseable = RED" case).
const G15_CR_PREFIX_RE = /\/\*\s*CR\s+[^*]*\*\//g;

function resolveTokenTable(css) {
  const lines = css.split('\n');
  const table = new Map(); // name → {kind:'hex'|'var'|'alpha', value}
  const HEX_RE = /^\s*(--[\w-]+):\s*(#[0-9a-fA-F]{3,8})\s*(?:;|$)/;
  const VAR_RE = /^\s*(--[\w-]+):\s*var\((--[\w-]+)\)/;
  // K-GUARD-ALPHA-RESOLVE (D353): parse CSS Color 4 alpha syntax so alpha-terminal
  // tokens like `--ink-1: rgb(0 0 0 / 0.88)` become first-class table entries.
  // Covers all four variants: `rgb(r g b / a)` · `rgb(r,g,b,a)` · `rgba(r,g,b,a)` · `rgb(r g b / N%)`.
  const ALPHA_RE = /^\s*(--[\w-]+):\s*rgba?\(\s*(\d+)\s*[,\s]\s*(\d+)\s*[,\s]\s*(\d+)\s*[,/]\s*(\d+(?:\.\d+)?%?)\s*\)/;
  for (const line of lines) {
    // Handle multi-declaration lines like `--n-0:#fff; --n-25:#fafafa;` by
    // splitting on `;` first.
    for (const chunk of line.split(';')) {
      let m = chunk.match(HEX_RE) ?? chunk.match(/^\s*(--[\w-]+):\s*(#[0-9a-fA-F]{3,8})\s*$/);
      if (m) { table.set(m[1], { kind: 'hex', value: m[2].toLowerCase() }); continue; }
      m = chunk.match(ALPHA_RE);
      if (m) {
        const alphaStr = m[5];
        const a = alphaStr.endsWith('%') ? Number(alphaStr.slice(0, -1)) / 100 : Number(alphaStr);
        table.set(m[1], { kind: 'alpha', value: { r: Number(m[2]), g: Number(m[3]), b: Number(m[4]), a } });
        continue;
      }
      m = chunk.match(VAR_RE);
      if (m) { table.set(m[1], { kind: 'var', value: m[2] }); continue; }
    }
  }
  return table;
}

// K-GUARD-ALPHA-RESOLVE (D353): Porter-Duff source-over composite of an alpha rgb
// over an opaque hex background. `alpha = {r,g,b,a}` with rgb 0-255 and a 0-1.
// Formula per-channel: out = round(bg + (fg - bg) * a) = round(fg*a + bg*(1-a)).
// Reproduces Worker B_new's Wave-1 allowlist hex exactly: --ink-1 (α=0.88) over
// #fff = #1f1f1f · --ink-2 (α=0.65) over #fff = #595959.
function compositeAlphaOverHex(alpha, bgHex) {
  const bg = bgHex.replace('#', '');
  const bgR = parseInt(bg.slice(0, 2), 16);
  const bgG = parseInt(bg.slice(2, 4), 16);
  const bgB = parseInt(bg.slice(4, 6), 16);
  const oR = Math.round(bgR + (alpha.r - bgR) * alpha.a);
  const oG = Math.round(bgG + (alpha.g - bgG) * alpha.a);
  const oB = Math.round(bgB + (alpha.b - bgB) * alpha.a);
  const toHex = (n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return `#${toHex(oR)}${toHex(oG)}${toHex(oB)}`;
}

// K-GUARD-ALPHA-RESOLVE (D353): peek the terminal entry kind of a var() chain
// so the CR loop can detect alpha-vs-alpha pairs (adversarial #1) BEFORE calling
// resolveToHex — an alpha-vs-alpha pair cannot composite against a hex surface
// on either side and must fail deterministically.
function terminalKind(table, name, seen = new Set()) {
  if (seen.has(name)) return null;
  seen.add(name);
  const entry = table.get(name);
  if (!entry) return null;
  if (entry.kind === 'hex' || entry.kind === 'alpha') return entry.kind;
  return terminalKind(table, entry.value, seen);
}

// K-GUARD-ALPHA-RESOLVE (D353): resolveToHex with optional surfaceHex. When the
// var() chain terminates in an alpha entry, composite it over surfaceHex and
// return the resulting opaque hex. Without a surfaceHex, an alpha terminal
// returns null (backward-compatible UNRESOLVABLE). Callers that pair two tokens
// (e.g. the G-15 CR loop) pass the partner's opaque hex as the surface.
function resolveToHex(table, name, surfaceHex = null, seen = new Set()) {
  if (seen.has(name)) return null; // cycle
  seen.add(name);
  const entry = table.get(name);
  if (!entry) return null;
  if (entry.kind === 'hex') return entry.value;
  if (entry.kind === 'alpha') {
    if (!surfaceHex) return null;
    return compositeAlphaOverHex(entry.value, surfaceHex);
  }
  return resolveToHex(table, entry.value, surfaceHex, seen);
}

// K-GUARD-ALPHA-RESOLVE (D353) removed D352 mechanism 2 allowlist atomically with
// the alpha-composite resolver landing. The four alpha-terminal tokens
// (--text-primary · --text-secondary · --chart-label · --ink) now resolve via
// resolveToHex(table, name, surfaceHex) with surfaceHex sourced from the CR
// annotation's paired token — no per-token allowlist entry required. Adding one
// would recreate the drift D352 GUARD "no half-life" clause forbade.

test('G-15 · CR annotations in globals.css recompute to their claimed values (both directions · unparseable = RED)', () => {
  const css = readFileSync(GLOBALS_CSS, 'utf8');
  const table = resolveTokenTable(css);
  const errors = [];
  const lines = css.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Collect ALL `/* CR ... */` occurrences on this line (some lines have two)
    const prefixMatches = [...line.matchAll(G15_CR_PREFIX_RE)];
    if (prefixMatches.length === 0) continue;

    // Try to grammar-match each occurrence
    for (const pm of prefixMatches) {
      const raw = pm[0];
      G15_CR_ANNOT_RE.lastIndex = 0;
      const gm = G15_CR_ANNOT_RE.exec(raw);
      if (!gm) {
        errors.push(`${relPath(GLOBALS_CSS)}:${i + 1} · UNPARSEABLE CR annotation (grammar: /* CR --a ↔ --b = N.NN:1[ · prose] */): ${raw.trim().slice(0, 120)}`);
        continue;
      }
      const [, a, b, claimedStr] = gm;
      const claimed = Number(claimedStr);
      // D353: alpha-terminal tokens composite over the paired token's opaque hex.
      // Two alpha terminals in one pair is undefined behaviour → fail deterministically.
      const kindA = terminalKind(table, a);
      const kindB = terminalKind(table, b);
      if (kindA === 'alpha' && kindB === 'alpha') {
        errors.push(`${relPath(GLOBALS_CSS)}:${i + 1} · UNRESOLVABLE alpha-vs-alpha pair for ${a} ↔ ${b} (no defined composite surface)`);
        continue;
      }
      const surfaceForA = kindA === 'alpha' ? resolveToHex(table, b) : null;
      const surfaceForB = kindB === 'alpha' ? resolveToHex(table, a) : null;
      const hexA = resolveToHex(table, a, surfaceForA);
      const hexB = resolveToHex(table, b, surfaceForB);
      if (!hexA) { errors.push(`${relPath(GLOBALS_CSS)}:${i + 1} · UNRESOLVABLE token ${a} in annotation`); continue; }
      if (!hexB) { errors.push(`${relPath(GLOBALS_CSS)}:${i + 1} · UNRESOLVABLE token ${b} in annotation`); continue; }
      const real = contrastRatio(hexA, hexB);
      if (!Number.isFinite(real)) { errors.push(`${relPath(GLOBALS_CSS)}:${i + 1} · contrastRatio returned non-finite for ${a} (${hexA}) ↔ ${b} (${hexB})`); continue; }
      const drift = Math.abs(claimed - real);
      if (drift > 0.05) {
        const dir = claimed > real ? 'OVERSTATED (claim higher than real)' : 'UNDERSTATED (claim lower than real)';
        errors.push(`${relPath(GLOBALS_CSS)}:${i + 1} · CR --${a.slice(2)} ↔ --${b.slice(2)}: claim ${claimed.toFixed(2)} vs real ${real.toFixed(2)} (drift ${drift.toFixed(2)} · ${dir}) [hex ${hexA} ↔ ${hexB}]`);
      }
    }
  }

  assert.deepEqual(
    errors,
    [],
    `[G-15 RED] ${errors.length} CR annotation error(s) in globals.css. Guard checks BOTH directions (overstates AND understates fail). First 10:\n  ${errors.slice(0, 10).join('\n  ')}`,
  );
});

// ═════════════════════════════════════════════════════════════════════════════
//  Debug helper — set UI_LAW_WRITE_BASELINES=1 to (re)generate baselines
//  from current hits. Use once per intentional promotion; then commit the
//  baseline files so future runs are ratchet-only.
// ═════════════════════════════════════════════════════════════════════════════

if (process.env.UI_LAW_WRITE_BASELINES === '1') {
  // The tests above will already have collected hits and asserted; if you need
  // a from-scratch baseline write, run this file with the env var set AFTER
  // manually deleting the existing baselines. The tests will fail once because
  // baselines are empty; the failure output contains the exact violation list
  // you paste into tests/__baselines__/ui-law-<name>.txt.
  console.log('[UI-LAW] baseline (re)generation mode — read the FAIL output above and paste into tests/__baselines__/ui-law-<name>.txt');
}

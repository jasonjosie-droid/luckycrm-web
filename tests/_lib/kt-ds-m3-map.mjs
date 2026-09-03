// SHARED · M3 (guard ≡ survey) reconcile map + keying rules · K-DS-GUARD block.
//
// SOURCE: K-DS_EXECUTOR §DS-3 · "Phán ca 9 · LÔ 0-S" (Q5-B):
//   · class-based cats reconcile by `${cat}::${file}::${norm(value)}` with LINE IGNORED
//     (survey pass-A ghi dòng utility · pass-B ghi dòng mở JSX ⇒ khoá này pair chúng về một)
//   · globals.css cats reconcile by NỘI DUNG dòng (drift-tolerant to line shift)
//   CLASS_CAT list ported verbatim from HANDOFF_worker-07-DS-4.md §2 (worker `-07`'s M3
//   keyOf refactor recommendation); scan/merge.mjs sweep-side keyOf stays parked.
//
// L-02 CONTRACT: this module is the SINGLE source of truth for the map and the keyer.
//   · tests/kt-ds-m3-reconcile.test.mjs imports both here (and re-exports for legacy)
//   · DS-4 counter / any future reader imports directly from this file
//   · zero side effects: no top-level file I/O, no process.exit, no console output.
//     `import('./tests/_lib/kt-ds-m3-map.mjs')` is safe from any importer.
//
// Adding a new class-cat extractor or a new content-cat gate happens HERE only.

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// ── Guard ↔ survey `cat` map ────────────────────────────────────────────────
// Each landed KHUNG guard maps to zero-or-more ds-survey.ndjson `cat` slugs.
// `[]` means "no direct survey category" (K-DS-only structural guard; M3 reconcile
// prints N/A). Slugs match the on-disk baseline basename (kt-ds-<slug>.txt).
//
// G-02 alias · NGƯỠNG LÔ 0 vòng 2 · 0.c β (MASTER phán ca 9 · 03/09):
// G-02 (shadow · S-12 · DR-08 · DR-31) has its canonical scanner at
// `tests/kt-ui-law.test.mjs` (with `SHADOW_ALLOWLIST` + `ui-law-g02-shadow.txt`
// baseline). DRV-02 recognises it via `GUARD_ALIAS = { 'G-02': 'kt-ui-law.test.mjs' }`
// in tests/kt-ds-derivation.test.mjs. NO `kt-ds-g02*.test.mjs` file is created
// (L-02 — no second scanner) and no entry for G-02 appears in this map because
// G-02's cat-side reconcile lives in kt-ui-law's own baseline; adding it here
// would fork the source of truth for shadow coverage.
//
// g25b · 2e-dup-selector note (Ⓜ-D2 A semantic · MASTER_ADJUDICATIONS §2 +
// phán ca 9 · 03/09): survey rollup rows record the FIRST occurrence per file
// with a summary like ".th-workspace ×2 lines 4,517"; guard records intra-scope
// 2nd+ dups (correct A semantic). Content-line pairing (below) tolerates line
// shifts but does NOT collapse the shape difference — a non-zero delta for
// g25b is EXPECTED and part of the Ⓜ-D2 record, not a coverage gap. The
// cross-media-query dups postcss counts (B semantic) stay OUT per Jason phán;
// scan/merge.mjs is not edited (5C parked per BLIND_ZONES §3).
export const GUARD_TO_SURVEY_CATS = Object.freeze({
  'g16-fontsize':             Object.freeze([]), // K-DS-only structural (L1-SPEC §1.5 · R9-1 9-nấc) · no direct survey cat (1g-fontsize-inline covered by DS-1 verify · G-16 focuses on off-scale values not shape)
  'g16b-fontweight':          Object.freeze([]), // K-DS-only structural (L1-SPEC §1.5 · DR-27 Ant 2-nét + S-19 vi-tint) · no direct survey cat (1i-fontweight-{class,css,inline} rows enumerate ALL weights; guard fires only on OFF-scale — same lossy shape as g16)
  'g16c-lh-ls':               Object.freeze([]), // K-DS-only structural (L1-SPEC §1.5b · DR-61 line-height 3 nấc · DR-62 letter-spacing 3 nấc) · no direct survey cat (1j-lineheight-* and 1k-letterspacing-* enumerate ALL values; guard fires only off-scale · FIX-1: Tailwind NAMED classes now in scope · bridged keys treated as on-scale)
  'g17-motion-duration':      Object.freeze([]), // K-DS-only structural (L1-SPEC §1.9 · DR-05 Ant 0.1/0.2/0.3s + DR-57 MUI enter/leave asymmetric) · no direct survey cat (1f-motion-{css,hardcoded} enumerate ALL durations; guard fires only off-scale · shorthand transition:/animation: parsing included)
  'g17b-easing':              Object.freeze([]), // K-DS-only structural (L1-SPEC §1.9 · DR-34 Ant no-bespoke-bezier + DR-58 MUI intent-named) · no direct survey cat (survey rows for easing sit inside 1f-motion-* under the shorthand; guard fires only on cubic-bezier() literals not matching the 4 declared tuples · bootstrap=0 · forward-looking)
  'g19-spacing':              Object.freeze([]), // K-DS-only structural (L1-SPEC §1.6 · DR-04 LKCRM-measured 13-value scale + β D340 --sp-2b:6px) · no direct survey cat (1p-spacing-{arbitrary,css,inline} enumerate ALL 1072 spacing rows; guard fires only off-scale · Tailwind NAMED classes intentionally out of scope per survey cat list which has no `1p-spacing-class`)
  'g19b-zindex-manual':       Object.freeze(['1l-zindex', '1l-zindex-css']),
  'g19c-media-outside-l4':    Object.freeze([]), // K-DS-only structural (BD-12 · @media cannot resolve var → L4-SPEC sanctioned home) · no direct survey cat (5c-media-raw exists but its scope includes feature queries + inside-L4 sanctioned @media that G-19c excludes · scoped-subset filter for map-refinement deferred as NÂNG-LUẬT #9) · TWO scanners (CSS: breakpoint @media outside L4-SPEC markers in ds-layers.css or in any other .css · CFG: raw @media strings in tailwind.config.ts) · feature queries (prefers-reduced-motion/hover/orientation) excluded via BREAKPOINT_FEATURES filter · L4 markers scanned from RAW text per NÂNG-LUẬT #8
  'g23-radius':               Object.freeze([]), // K-DS-only structural (L1-SPEC §1.7 · DR-02 Ant/daisyUI role radius + DR-45 shadcn algorithmic + S-11 explicit rounded-xl/2xl/3xl ban) · no direct survey cat (1m-radius-{class,css,inline} in CLASS_CAT but guard fires only off-scale · bridge-first named class check · % / em / rem / vh / vw units treated as pill-like/container-relative ON-scale)
  'g23b-control-heights':     Object.freeze([]), // K-DS-only structural (§DS-3 BỔ SUNG G-23 chiều cao điều khiển · Phán ca 10 báo cáo #5) · no direct survey cat · TWO scanners (CSS: control selectors + height/min-height literal · JSX: control tags + h-[Npx]/h-N/inline height) · scale = --ctl-{xs,sm,md,lg} ∪ --sel-{sm,md} = {16,20,24,28,32,40}px read from globals.css bridge · bridged classes h-ctl-*/h-sel-* accepted
  'g20-component-l1-color':   Object.freeze([]), // K-DS-only structural (BD-02) · no direct survey cat
  'g20b-component-l2-color':  Object.freeze([]), // K-DS-only structural (BD-03) · no direct survey cat · L2 + legacy business tokens · chart/data exempt
  'g22-pair-bg-ink':          Object.freeze([]), // K-DS-only structural (BD-09 · D316 cơ chế ①) · no direct survey cat
  'g22b-ink-opaque':          Object.freeze([]), // K-DS-only structural (D338 · alpha over surface) · no direct survey cat
  'g22c-cat-cells':           Object.freeze([]), // K-DS-only structural (L2-SPEC §2.5 · 5×8 palette) · no direct survey cat
  'g24-variant-block':        Object.freeze([]), // K-DS-only structural (BD-10 · DR-11 daisyUI 2-param variant + DR-39 chakra 3-axis orthogonal) · no direct survey cat · scans @layer lp.variant · RED clauses: >2 decls or raw color
  'g24b-classname-override':  Object.freeze([]),
  'g24c-template-ternary':    Object.freeze([]),
  'g25-important':            Object.freeze(['2c-important']),
  'g25b-dup-selector':        Object.freeze(['2e-dup-selector']),
  'g27-dark-variant':         Object.freeze([]),
  'g28-focus-within':         Object.freeze([]),
  'g29-component-anatomy':    Object.freeze([]), // K-DS-only structural (BD-10 · DR-14..DR-18 chakra+premium-lib+ui-ux-pro-max component anatomy contracts) · no direct survey cat · scans .tsx/.ts for hand-rolled divider (<hr> · fires on ANY hr regardless of className/style) + hand-rolled skeleton (animate-pulse without lp-skeleton compose) · starter shape; widening to lonely-border-divider / empty-state / chip / nav-item deferred pending DS-4 evidence
  'g29b-space-size':          Object.freeze([]),
  'g30-info-by-color':        Object.freeze([]), // K-DS-only structural (DR-19 · WCAG 1.4.1 info not by colour alone · D330/D331 · UI_LAW S-15) · no direct survey cat · scans .tsx/.ts for self-closing <span>/<div>/<i> carrying bg-*/text-* colour class (Tailwind chromatic + neutral + LKCRM semantic {good|bad|warn|danger|success|info|badge-*|state-*|status-*|cat-*}) WITHOUT accessibility hook (aria-label/labelledby/describedby/hidden · title · role={status|alert|img|separator} · sr-only class) · aria-hidden accepted as decorative-delegation per MASTER ca 11 ruling
  'g30b-data-aria':           Object.freeze([]),
  'g31-accent-uniqueness':    Object.freeze([]), // K-DS-only structural (DR-20 · accent uniqueness · WCAG-adjacent semantic emphasis rule) · no direct survey cat · scans .tsx/.ts JSX lowercase tags for className containing lp-btn--solid token · RED when a file has >1 such tag · forward-looking (bootstrap=0 · fires when DS-4 migration adopts L3 button classes · precedent G-17b easing shape)
  'r8-exemptions':            Object.freeze([]),
  'r15-system-extension':     Object.freeze([]),
  'render-viewports':         Object.freeze([]), // G-R* — render-time, no static survey
});

// ── CLASS_CAT · line-dropped keying for class-based survey cats ─────────────
// Verbatim from plans/_ship-reports/20260829-lkcrm-v2/HANDOFF_worker-07-DS-4.md §2.
export const CLASS_CAT = Object.freeze(new Set([
  '1h-fontsize-arbitrary', '1i-fontweight-class',
  '1j-lineheight-class',   '1k-letterspacing-class',
  '1l-zindex',             '1m-radius-class',
  '1n-shadow-class',       '1n-ring-backdoor',
  '1o-opacity-class',      '1p-spacing-arbitrary',
  '6b-transition-class',   '6b-animate-class',
  '6c-hover-pseudo',       '6c-focus-pseudo', '6c-active-pseudo',
]));

// Per-class-cat value extractor. Runs against a trimmed source line and returns
// the matched substring (used for the `norm(value)` key component). Returns null
// if the line does not carry the cat's pattern (hit is NOT in this cat). Only
// cats with a currently-landed guard need an extractor; the rest return null on
// the guard side (safe to skip).
export const CLASS_CAT_EXTRACT = Object.freeze({
  '1l-zindex': (line) => {
    // Same three shapes the g19b guard catches for .tsx/.ts:
    //   Tailwind arbitrary  z-[N] / z-[Npx]  (with optional leading `-` for negative)
    //   Tailwind bare       z-N / z-auto     (bounded to avoid mid-identifier matches)
    //   Inline style        zIndex: N
    // The CSS shape (z-index:) lives in cat 1l-zindex-css.
    const m = line.match(/(-?z-\[\d+(?:\.\d+)?(?:px)?\]|(?:^|[^\w-])-?z-(?:auto|\d+)(?![\w-])|\bzIndex\s*:\s*(?:\d+|['"`]?\d+px['"`]?))/);
    if (!m) return null;
    return m[1].replace(/^[^-\w]/, '').trim(); // strip boundary prefix if any
  },
});

// Content-cat gate: per-cat (extension allowlist + optional identifying rx)
// - `ext` gates the file type (so a .tsx z-index hit is not double-counted as
//   1l-zindex-css). Applied to BOTH sides for symmetry.
// - `rx` (when present) is used as an EXTRACTOR for BOTH sides so a short
//   survey `r.current` fragment and a long guard source line converge to the
//   same key — the key is `norm(rx.match[0])` from either side. This is
//   line-shift tolerant by construction: it never re-reads the source at the
//   SURVEY row's line (only at the guard's own line, which the guard produced).
//   Ruling: MASTER phán ca 9 · 03/09 M3 drift fix (rebase-fixup follow-up).
// - `rx: null` (only 2e-dup-selector today) falls through to `norm(r.current)`
//   on survey side and `norm(source-at-guard-line)` on guard side; the cat's
//   Ⓜ-D2 A-semantic reconcile is handled by verify2eDupExempt() downstream,
//   so a nominally-large delta here is not a coverage gap — residual after
//   verify is the number that matters.
export const CONTENT_CAT_GATE = Object.freeze({
  '1l-zindex-css':   { ext: Object.freeze(new Set(['.css'])), rx: /\bz-index\s*:\s*(?:auto|\d+)/i },
  '2c-important':    { ext: Object.freeze(new Set(['.css'])), rx: /!important/ },
  '2e-dup-selector': { ext: Object.freeze(new Set(['.css'])), rx: null },
});

// Per-cat post-processor applied to the value component of the key BEFORE the
// final normVal() strips whitespace + lowercases. Only registered when survey
// and guard formats diverge enough that raw text won't pair — the normalizer
// trims the divergent bits so a semantic identity survives.
//
// 2e-dup-selector: survey rollup format ":root ×4 lines 36,156,288,469"
//                  vs guard source line   ":root {" → both trim to ":root".
//                  MASTER phán ca 9 · 03/09 report-#1 correction 3.
export const CONTENT_CAT_VALUE_NORM = Object.freeze({
  '2e-dup-selector': (text) => String(text)
    .replace(/\s*×\d+\s+lines\s+[\d,\s]*$/i, '') // strip survey rollup suffix
    .replace(/\s*\{[\s\S]*$/, ''),               // strip everything from opening brace onward
});

// ── Helpers ─────────────────────────────────────────────────────────────────
export function normVal(v) { return String(v || '').replace(/\s+/g, '').toLowerCase(); }
export function extOf(fileRel) { const m = /\.\w+$/.exec(fileRel); return m ? m[0].toLowerCase() : ''; }

// Read a specific line from a source file rooted at `repoRoot`. Returns the
// trimmed line, or null if the file/line is missing. `repoRoot` MUST be
// passed by the caller (this module is pure — it does not derive REPO_ROOT).
export function readSourceLine(fileRel, line, repoRoot) {
  const abs = resolve(repoRoot, fileRel);
  if (!existsSync(abs)) return null;
  try {
    const src = readFileSync(abs, 'utf8').split('\n');
    return (src[line - 1] || '').trim();
  } catch { return null; }
}

// Given a cat + (file, line, currentValue?), produce the key used for that cat's
// reconcile. `currentValue` is provided on the survey side (from `r.current`),
// null on the guard side (must be extracted from source).
//   CLASS_CAT     : `${cat}::${file}::${norm(extract-from-source-or-value)}`
//                   Line dropped · pairs pass-A/pass-B duplicates.
//                   Guard-side skips if CLASS_CAT_EXTRACT[cat] returns null.
//   CONTENT_CAT   : line-shift-tolerant. Survey side keys from `r.current` (NEVER
//                   re-reads source at the survey's line — that path went stale on
//                   every DS-2 lot). Guard side reads source at guard's OWN line.
//                   If the cat has an `rx`, extract via rx from BOTH sides so a
//                   short survey `r.current` fragment and a long guard line
//                   converge (rx = /!important/ · both sides → "!important" key;
//                   rx = /z-index:\s*N/ · both sides → "z-index:40" key). Rows
//                   whose current does not match rx are reported as unmatched at
//                   the caller (`list RAW`, no invented fallback).
//                   `rx: null` uses norm(current) on survey and norm(source-line)
//                   on guard — the two sides can differ (e.g. 2e-dup-selector
//                   survey rollups vs guard's dup-line source); MASTER accepts
//                   this because the residual is handled by a separate verifier.
// Returns null if the (cat, file, line) trio is not in this cat.
export function keyForCat(cat, fileRel, line, currentValue, repoRoot) {
  const f = fileRel.replace(/\\/g, '/');
  if (CLASS_CAT.has(cat)) {
    let value = currentValue;
    if (!value) {
      const src = readSourceLine(f, line, repoRoot);
      if (!src) return null;
      const extractor = CLASS_CAT_EXTRACT[cat];
      if (!extractor) return null; // no extractor · guard side cannot classify
      value = extractor(src);
      if (!value) return null;      // line does not carry cat's pattern
    }
    return `${cat}::${f}::${normVal(value)}`;
  }
  const gate = CONTENT_CAT_GATE[cat];
  if (gate) {
    if (!gate.ext.has(extOf(f))) return null;
  }
  // Survey side: use `r.current` directly (never re-read source at survey's line).
  // Guard side: read source at GUARD's own line (the guard produced this line).
  let text;
  if (currentValue) {
    text = String(currentValue);
  } else {
    text = readSourceLine(f, line, repoRoot);
    if (!text) return null;
  }
  let extracted;
  if (gate && gate.rx) {
    const m = text.match(gate.rx);
    if (!m) return null;
    extracted = m[0];
  } else {
    extracted = text;
  }
  const postNorm = CONTENT_CAT_VALUE_NORM[cat];
  if (postNorm) extracted = postNorm(extracted);
  return `${cat}::${f}::${normVal(extracted)}`;
}

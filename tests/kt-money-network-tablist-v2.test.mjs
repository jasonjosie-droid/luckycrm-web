// kt-money-network-tablist-v2 (K-MONEY-GRAIN HF-2 · v3 wrap-chip · 21/09)
// Master 9 authoritative gap-list §ε.7 · replaces v2 scroll+snap + <select>
// with wrap-chip + mobile disclosure component. Assertions read component +
// route CSS + globals.css tokens.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const componentPath = join(
  __dirname,
  '..',
  'src',
  'components',
  'master-data-detail',
  'NetworkTablist.tsx',
);
const cssPath = join(
  __dirname,
  '..',
  'src',
  'app',
  '(dash)',
  'affiliate-accounts',
  'affiliate-accounts-v3.css',
);
const globalsPath = join(__dirname, '..', 'src', 'app', 'globals.css');
const src = readFileSync(componentPath, 'utf8');
const css = readFileSync(cssPath, 'utf8');
const globals = readFileSync(globalsPath, 'utf8');

test('v3 · component preserves "use client" boundary directive', () => {
  assert.match(src, /^'use client';/m);
});

test('v3 · component preserves prop signature {networks, activeKey, onSelect, children}', () => {
  assert.match(src, /networks:\s*NetworkTab\[\]/);
  assert.match(src, /activeKey:\s*string/);
  assert.match(src, /onSelect:\s*\(key:\s*string\)\s*=>\s*void/);
  assert.match(src, /children:\s*React\.ReactNode/);
});

test('v3 · .aac-tablist wrapper preserves role="tablist" + aria-label', () => {
  assert.match(
    src,
    /className="aac-tablist"[\s\S]{0,200}role="tablist"[\s\S]{0,200}aria-label="Affiliate networks"/,
  );
});

test('v3 · per-tab role="tab" + aria-selected + data-active + data-net + tabIndex', () => {
  assert.match(src, /role="tab"/);
  assert.match(src, /aria-selected=\{net\.key === activeKey\}/);
  assert.match(src, /data-active=\{net\.key === activeKey \? ['"]true['"] : undefined\}/);
  assert.match(src, /data-net=\{net\.hueSlug\}/);
  assert.match(src, /tabIndex=\{net\.key === activeKey \? 0 : -1\}/);
});

test('v3 · roving tabindex keyboard nav: onKeyDown + ArrowLeft/Right/Up/Down/Home/End', () => {
  assert.match(src, /onKeyDown=/);
  assert.match(src, /ArrowRight/);
  assert.match(src, /ArrowLeft/);
  assert.match(src, /ArrowUp/);
  assert.match(src, /ArrowDown/);
  assert.match(src, /Home/);
  assert.match(src, /End/);
});

test('v3 · icon skipped when net.key === "all"', () => {
  assert.match(src, /net\.key !== ['"]all['"] &&[\s\S]*?<span className="aac-tab-icon"/);
});

test('v3 · mobile disclosure trigger button + aria-expanded state', () => {
  assert.match(src, /className="aac-tablist-mobile-trigger"/);
  assert.match(src, /aria-expanded=\{open\}/);
  assert.match(src, /aria-controls="aac-tablist-mobile-panel"/);
});

test('v3 · mobile disclosure panel with role="tablist" + aria-orientation vertical', () => {
  assert.match(src, /className="aac-tablist-mobile-panel"/);
  assert.match(
    src,
    /className="aac-tablist-mobile-panel"[\s\S]{0,200}role="tablist"[\s\S]{0,200}aria-orientation="vertical"/,
  );
});

test('v3 · mobile panel item buttons carry role="tab" + aria-selected', () => {
  assert.match(src, /className="aac-tablist-mobile-item"[\s\S]{0,400}role="tab"/);
  assert.match(src, /className="aac-tablist-mobile-item"[\s\S]{0,400}aria-selected=/);
});

test('v3 · mobile trigger keyboard: Escape closes + Enter/Space/ArrowDown opens', () => {
  assert.match(src, /handleTriggerKey/);
  assert.match(src, /Escape/);
});

test('v3 · tab-body renderer with role="tabpanel" unchanged (α parity)', () => {
  assert.match(src, /className="aac-tab-body" role="tabpanel"/);
});

test('v3 CSS · .aac-tablist declares flex-wrap: wrap (no scroll+snap)', () => {
  assert.match(css, /\.aac-tablist\s*\{[\s\S]*?flex-wrap:\s*wrap/);
  assert.doesNotMatch(css, /scroll-snap-type:\s*x\s+mandatory/);
});

test('v3 CSS · .aac-tablist container padding:8px gap:8px align-items:center', () => {
  assert.match(
    css,
    /\.aac-tablist\s*\{[\s\S]*?padding:\s*8px[\s\S]*?gap:\s*8px[\s\S]*?align-items:\s*center/,
  );
});

test('v3 CSS · .aac-tab ghost button: white bg + line token border + 8px radius + min-height 36px', () => {
  assert.match(
    css,
    /^\s*\.aac-tab\s*\{[\s\S]*?padding:\s*5px 12px 5px 6px[\s\S]*?min-height:\s*36px[\s\S]*?background:\s*#fff[\s\S]*?border:\s*1px solid var\(--aac-line\)[\s\S]*?border-radius:\s*8px/m,
  );
});

test('v3 CSS · .aac-tab font-size uses --aac-fs-14 (14px canonical)', () => {
  assert.match(
    css,
    /^\s*\.aac-tab\s*\{[\s\S]*?font-size:\s*var\(--aac-fs-14\)/m,
  );
});

test('v3 CSS · .aac-tab[data-net="all"] padding 5px 14px (Tất cả symmetric)', () => {
  assert.match(css, /\.aac-tab\[data-net="all"\]\s*\{\s*padding:\s*5px 14px/);
});

test('v3 CSS · .aac-tab:hover consumes --aac-line-soft + --aac-mute-3 tokens', () => {
  assert.match(css, /\.aac-tab:hover\s*\{[\s\S]*?background:\s*var\(--aac-line-soft\)[\s\S]*?border-color:\s*var\(--aac-mute-3\)/);
});

test('v3 CSS · .aac-tab:focus-visible declares 2px solid --aac-accent + outline-offset:2px', () => {
  assert.match(
    css,
    /\.aac-tab:focus-visible\s*\{[\s\S]*?outline:\s*2px solid var\(--aac-accent\)[\s\S]*?outline-offset:\s*2px/,
  );
});

test('v3 CSS · active tab box-shadow via --aac-tab-active-shadow token', () => {
  assert.match(
    css,
    /\.aac-tab\[data-active="true"\]\s*\{[\s\S]*?box-shadow:\s*var\(--aac-tab-active-shadow\)/,
  );
});

test('v3 CSS · active tab per-hue triad tokens declared for 11 canonical networks', () => {
  const nets = [
    'everbee',
    'impact',
    'rewardful',
    'uppromote',
    'cj',
    'shareasale',
    'goaffpro',
    'refersion',
    'post-affiliate-pro',
    'leadbolt',
    'custom',
  ];
  for (const net of nets) {
    assert.match(
      css,
      new RegExp(`\\.aac-tab\\[data-active="true"\\]\\[data-net="${net}"\\][\\s\\S]*?background:\\s*var\\(--aac-net-${net}-50\\)`),
      `missing bg-50 for data-net="${net}"`,
    );
    assert.match(
      css,
      new RegExp(`\\.aac-tab\\[data-active="true"\\]\\[data-net="${net}"\\][\\s\\S]*?border-color:\\s*var\\(--aac-net-${net}-300\\)`),
      `missing border-300 for data-net="${net}"`,
    );
    assert.match(
      css,
      new RegExp(`\\.aac-tab\\[data-active="true"\\]\\[data-net="${net}"\\][\\s\\S]*?color:\\s*var\\(--aac-net-${net}-800\\)`),
      `missing text-800 for data-net="${net}"`,
    );
  }
});

test('v3 CSS · icon hue rules cover 11 networks (α 7 + HF-2 4 new)', () => {
  const nets = ['impact', 'cj', 'shareasale', 'everbee', 'uppromote', 'rewardful', 'goaffpro', 'refersion', 'post-affiliate-pro', 'leadbolt', 'custom'];
  for (const net of nets) {
    assert.match(
      css,
      new RegExp(`\\.aac-tab-icon\\[data-net="${net}"\\]\\s*\\{\\s*background:\\s*var\\(--aac-net-${net}\\)`),
      `missing icon-hue rule for data-net="${net}"`,
    );
  }
});

test('v3 CSS · .aac-tab-badge 6px radius (NOT 999px pill) + padding 1px 7px', () => {
  assert.match(
    css,
    /\.aac-tab-badge\s*\{[\s\S]*?padding:\s*1px 7px[\s\S]*?border-radius:\s*6px/,
  );
});

test('v3 CSS · active badge bg:#fff + per-hue text color', () => {
  assert.match(css, /\.aac-tab\[data-active="true"\]\s*\.aac-tab-badge\s*\{\s*background:\s*#fff/);
  assert.match(
    css,
    /\.aac-tab\[data-active="true"\]\[data-net="everbee"\]\s*\.aac-tab-badge\s*\{\s*color:\s*var\(--aac-net-everbee-800\)/,
  );
});

test('v3 CSS · @media (max-width: 479px) hides tablist + shows mobile disclosure trigger', () => {
  assert.match(
    css,
    /@media\s*\(max-width:\s*479px\)\s*\{[\s\S]*?\.aac-tablist\s*\{\s*display:\s*none/,
  );
  assert.match(
    css,
    /@media\s*\(max-width:\s*479px\)\s*\{[\s\S]*?\.aac-tablist-mobile-trigger\s*\{[\s\S]*?display:\s*flex/,
  );
});

test('v3 CSS · mobile trigger [aria-expanded="true"] rotates chevron + purple focus ring', () => {
  assert.match(
    css,
    /\.aac-tablist-mobile-trigger\[aria-expanded="true"\]\s+\.aac-tablist-mobile-chevron\s*\{[\s\S]*?transform:\s*rotate\(180deg\)/,
  );
});

test('v3 CSS · mobile panel slides in with keyframe aac-mobile-panel-in', () => {
  assert.match(css, /@keyframes\s+aac-mobile-panel-in\s*\{/);
});

test('v3 globals.css · 12 solid --aac-net-* declared (α 7 + ε 5 new + all-neutral)', () => {
  const solid = [
    'impact',
    'cj',
    'shareasale',
    'everbee',
    'uppromote',
    'rewardful',
    'goaffpro',
    'refersion',
    'post-affiliate-pro',
    'leadbolt',
    'custom',
    'all',
  ];
  for (const net of solid) {
    assert.match(
      globals,
      new RegExp(`--aac-net-${net}\\s*:`),
      `globals.css missing --aac-net-${net} declaration`,
    );
  }
});

test('v3 globals.css · 11 triads (--aac-net-<slug>-{50,300,800}) declared', () => {
  const nets = ['everbee', 'rewardful', 'uppromote', 'impact', 'cj', 'shareasale', 'goaffpro', 'refersion', 'post-affiliate-pro', 'leadbolt', 'custom'];
  for (const net of nets) {
    for (const shade of ['50', '300', '800']) {
      assert.match(
        globals,
        new RegExp(`--aac-net-${net}-${shade}\\s*:`),
        `globals.css missing --aac-net-${net}-${shade}`,
      );
    }
  }
});

test('v3 globals.css · --aac-tab-active-shadow token declared', () => {
  assert.match(globals, /--aac-tab-active-shadow\s*:\s*0 1px 2px rgba\(24,\s*24,\s*27,\s*0\.06\)/);
});

/* ══════════ ε.5.10 · mobile count-chip follows active hue (D444) ══════════ */

test('v3 · mobile trigger button carries data-net={active.hueSlug}', () => {
  assert.match(
    src,
    /className="aac-tablist-mobile-trigger"[\s\S]{0,120}data-net=\{active\?\.hueSlug\}/,
    'the mobile disclosure trigger must expose active.hueSlug as data-net for CSS hue cascade',
  );
});

test('v3 · mobile trigger button matches canonical attribute set: role="tab" + aria-selected + aria-expanded + aria-controls', () => {
  const start = src.indexOf('Mobile <480 disclosure trigger');
  const end = src.indexOf('Mobile <480 disclosure panel');
  assert.ok(start > 0 && end > start, 'trigger + panel comment anchors must be present');
  const mobile = src.slice(start, end);
  assert.match(mobile, /role="tab"/,
    'canonical mockup line 200 sets role="tab" on the disclosure trigger — parity required per w-money-d prod probe');
  assert.match(mobile, /aria-selected="true"/,
    'canonical mockup line 200 sets aria-selected="true" on the trigger (only one trigger per active tab)');
  assert.match(mobile, /aria-expanded=\{open\}/,
    'trigger still binds aria-expanded to open state');
  assert.match(mobile, /aria-controls="aac-tablist-mobile-panel"/,
    'trigger still points aria-controls at the panel id');
});

test('v3 route CSS · .aac-tablist-mobile-count default is neutral (line-soft + ink-3)', () => {
  assert.match(
    css,
    /\.aac-tablist-mobile-count\s*\{[^}]*background:\s*var\(--aac-line-soft\)[\s\S]*?color:\s*var\(--aac-ink-3\)/,
    'default count-chip must NOT hard-code any network hue (was Everbee triad before ε.5.10)',
  );
});

test('v3 · desktop "Tất cả" active chip is zinc-neutral (ε.3.11/3.12 · not violet accent)', () => {
  // Triad tokens must exist in globals.css
  assert.match(globals, /--aac-net-all-50\s*:\s*#fafafa/i);
  assert.match(globals, /--aac-net-all-300\s*:\s*#d4d4d8/i);
  assert.match(globals, /--aac-net-all-800\s*:\s*#27272a/i);
  // The [data-active][data-net="all"] rule must consume the zinc triad,
  // NOT the violet --aac-accent-* fallback (prod probe caught the drift).
  assert.match(
    css,
    /\.aac-tab\[data-active="true"\]\[data-net="all"\]\s*\{[^}]*background:\s*var\(--aac-net-all-50\)[^}]*border-color:\s*var\(--aac-net-all-300\)[^}]*color:\s*var\(--aac-net-all-800\)/,
    '"Tất cả" active chip must bind to --aac-net-all-{50,300,800}, not --aac-accent-*',
  );
  assert.doesNotMatch(
    css,
    /\.aac-tab\[data-active="true"\]\[data-net="all"\]\s*\{[^}]*var\(--aac-accent-/,
    'no --aac-accent-* leak allowed on "Tất cả" active chip',
  );
  // Badge inside must also carry the neutral 800.
  assert.match(
    css,
    /\.aac-tab\[data-active="true"\]\[data-net="all"\][^{]*\.aac-tab-badge\s*\{[^}]*color:\s*var\(--aac-net-all-800\)/,
    '"Tất cả" active badge color must bind to --aac-net-all-800, not --aac-accent-ink',
  );
});

test('v3 route CSS · 11 per-hue overrides + \'all\' neutral pair for mobile count chip', () => {
  const nets = [
    ['everbee', 'everbee'],
    ['rewardful', 'rewardful'],
    ['uppromote', 'uppromote'],
    ['impact', 'impact'],
    ['cj', 'cj'],
    ['shareasale', 'shareasale'],
    ['goaffpro', 'goaffpro'],
    ['refersion', 'refersion'],
    ['post-affiliate-pro', 'post-affiliate-pro'],
    ['leadbolt', 'leadbolt'],
    ['custom', 'custom'],
  ];
  for (const [slug, token] of nets) {
    assert.match(
      css,
      new RegExp(
        `\\.aac-tablist-mobile-trigger\\[data-net="${slug.replace(/-/g, '\\-')}"\\]\\s+\\.aac-tablist-mobile-count\\s*\\{[^}]*background:\\s*var\\(--aac-net-${token}-50\\)[\\s\\S]*?color:\\s*var\\(--aac-net-${token}-800\\)`,
      ),
      `mobile-count hue override missing or wrong tokens for data-net="${slug}"`,
    );
  }
  assert.match(
    css,
    /\.aac-tablist-mobile-trigger\[data-net="all"\]\s+\.aac-tablist-mobile-count\s*\{[^}]*background:\s*var\(--aac-line-soft\)[\s\S]*?color:\s*var\(--aac-ink-3\)/,
    'the "all" tab must keep the neutral (line-soft + ink-3) count chip',
  );
});

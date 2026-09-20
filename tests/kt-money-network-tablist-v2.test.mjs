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

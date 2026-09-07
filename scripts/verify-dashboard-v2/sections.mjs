// sections.mjs — Dashboard v2 section definitions for verify harness.
// One entry per spec key; verify.mjs iterates this array.
// Selectors target BOTH the mockup DOM (Dashboard-v2.clean.html) and the LKCRM
// /dashboard DOM. Some selectors differ per side — use `mockupSelector` and
// `lkcrmSelector` when they diverge. Threshold = max % of pixels different
// allowed between baseline crop and actual crop before FAIL. See VERIFY_HARNESS
// §3 for rationale per threshold.

export const SECTIONS = [
  {
    key: 'app-bar',
    mockupSelector: '[data-screen-label="Dashboard v2"] > header',
    lkcrmSelector: 'header.gag-appbar, header:has(.gag-appbar)',
    threshold: 0.01,
    notes: 'Sticky top 52px chrome — crisp expectation',
  },
  {
    key: 'rail',
    mockupSelector: '[data-screen-label="Dashboard v2"] > div > aside:nth-of-type(1)',
    lkcrmSelector: 'aside.gag-rail',
    threshold: 0.01,
    notes: '76px violet gradient rail',
  },
  {
    key: 'drawer',
    mockupSelector: '[data-screen-label="Dashboard v2"] > div > aside:nth-of-type(2)',
    lkcrmSelector: 'aside.gag-drawer',
    threshold: 0.01,
    notes: '200px section drawer',
  },
  {
    key: 'main-header',
    mockupSelector: '[data-screen-label="Dashboard v2"] > div > main > div > header',
    lkcrmSelector: 'main.gag-main > * > header:first-of-type',
    threshold: 0.01,
    notes: 'H1 Tổng quan + timeframe segmented',
  },
  {
    key: 'alert-banner',
    mockupSelector: '[data-screen-label="Dashboard v2"] > div > main > div > div:nth-of-type(1)',
    lkcrmSelector: '[role="region"][aria-label*="Cảnh báo"]',
    threshold: 0.02,
    notes: 'Red border-left card · v2ring pulse phase may vary at capture',
  },
  {
    key: 'headline-commission',
    mockupSelector: '[data-screen-label="Dashboard v2"] > div > main > div > div:nth-of-type(2) > article:nth-of-type(1)',
    lkcrmSelector: 'article[data-hero="w6"]',
    threshold: 0.02,
    notes: 'Row 1 left · violet card · count-up may capture different value',
  },
  {
    key: 'headline-np',
    mockupSelector: '[data-screen-label="Dashboard v2"] > div > main > div > div:nth-of-type(2) > article:nth-of-type(2)',
    lkcrmSelector: 'article[data-hero="w5"]',
    threshold: 0.02,
    notes: 'Row 1 right · green card',
  },
  {
    key: 'headline-pay',
    mockupSelector: '[data-screen-label="Dashboard v2"] > div > main > div > div:nth-of-type(3) > article:nth-of-type(1)',
    lkcrmSelector: 'article[data-sub="w3"]',
    threshold: 0.02,
    notes: 'Row 2 left · rose card',
  },
  {
    key: 'headline-ads',
    mockupSelector: '[data-screen-label="Dashboard v2"] > div > main > div > div:nth-of-type(3) > article:nth-of-type(2)',
    lkcrmSelector: 'article[data-sub="w2"]',
    threshold: 0.02,
    notes: 'Row 2 right · amber card',
  },
  {
    key: 'monthly-pl-chart',
    mockupSelector: '[data-screen-label="Dashboard v2"] > div > main > div > section:nth-of-type(1)',
    lkcrmSelector: 'section[data-widget="w8"]',
    threshold: 0.03,
    notes: 'Div-based bars · bar-grow animation phase varies + font metrics',
  },
  {
    key: 'opcost-donut',
    mockupSelector: '[data-screen-label="Dashboard v2"] > div > main > div > section:nth-of-type(2)',
    lkcrmSelector: 'section[data-widget="w13"]',
    threshold: 0.02,
    notes: 'SVG donut + legend list',
  },
  {
    key: 'top-offers-table',
    mockupSelector: '[data-screen-label="Dashboard v2"] > div > main > div > section:nth-of-type(3)',
    lkcrmSelector: 'section[data-widget="w11"]',
    threshold: 0.02,
    notes: 'Top Offers table + toggle',
  },
  {
    key: 'bottom-tasks',
    mockupSelector: '[data-screen-label="Dashboard v2"] > div > main > div > div:nth-of-type(4) > section:nth-of-type(1)',
    lkcrmSelector: 'section[data-side="tasks"]',
    threshold: 0.02,
    notes: 'Tasks checklist',
  },
  {
    key: 'bottom-team-activity',
    mockupSelector: '[data-screen-label="Dashboard v2"] > div > main > div > div:nth-of-type(4) > section:nth-of-type(2)',
    lkcrmSelector: 'section[data-side="team-activity"]',
    threshold: 0.02,
    notes: 'Team activity live feed',
  },
  {
    key: 'bottom-cid-risk',
    mockupSelector: '[data-screen-label="Dashboard v2"] > div > main > div > div:nth-of-type(4) > section:nth-of-type(3)',
    lkcrmSelector: 'section[data-side="cid-risk"]',
    threshold: 0.02,
    notes: 'CID risk severity list',
  },
  {
    key: 'bottom-new-offers',
    mockupSelector: '[data-screen-label="Dashboard v2"] > div > main > div > div:nth-of-type(4) > section:nth-of-type(4)',
    lkcrmSelector: 'section[data-side="new-offers"]',
    threshold: 0.02,
    notes: 'New offers empty state',
  },
  {
    key: 'footer',
    mockupSelector: '[data-screen-label="Dashboard v2"] > div > main > div > footer',
    lkcrmSelector: 'main.gag-main > * > footer',
    threshold: 0.01,
    notes: 'Brand + links + sync pill · mask timestamp for diff',
    maskLkcrm: ['.sync-timestamp'],
  },
  {
    key: 'composition-shell',
    mockupSelector: '[data-screen-label="Dashboard v2"]',
    lkcrmSelector: 'body',
    threshold: 0.03,
    notes: 'Full page composite — sum of all above',
  },
];

// Expected token values checked via page.evaluate on LKCRM /dashboard.
// Every entry is a fail-fast DOM assertion; script exits non-zero on mismatch.
export const TOKEN_ASSERTIONS = [
  { name: 'D369 · --accent-500', prop: '--accent-500', expect: '#7c3aed' },
  { name: 'D369 · --accent-100', prop: '--accent-100', expect: '#ede9fe' },
  { name: 'D369 · --accent-800', prop: '--accent-800', expect: '#4c1d95' },
  { name: 'D369 · --accent-700', prop: '--accent-700', expect: '#5b21b6' },
  { name: 'D369 · --c-anchor',   prop: '--c-anchor',   expect: '#7c3aed' },
  { name: 'D370 · --font-sans references Inter Tight', prop: '--font-sans', matches: /Inter Tight/i },
];

// Structural DOM assertions — checked via page.evaluate + locator counts.
// Each is `{ name, run: async(page) => boolean or throws }`.
export const STRUCTURAL_ASSERTIONS = [
  {
    name: 'D318 · H1 = "Tổng quan"',
    run: async (page) => {
      const h1 = (await page.textContent('h1'))?.trim();
      if (h1 !== 'Tổng quan') throw new Error(`H1 = "${h1}" expected "Tổng quan"`);
    },
  },
  {
    name: 'Spec §app-bar §1: header height 52px',
    run: async (page) => {
      const h = await page.evaluate(() => document.querySelector('header')?.offsetHeight);
      if (h !== 52) throw new Error(`header height = ${h} expected 52`);
    },
  },
  {
    name: 'Spec §rail §1: rail width 76px',
    run: async (page) => {
      const w = await page.evaluate(() => document.querySelector('aside.gag-rail')?.offsetWidth);
      if (w !== 76) throw new Error(`rail width = ${w} expected 76`);
    },
  },
  {
    name: 'Spec §drawer §1: drawer width 200px',
    run: async (page) => {
      const w = await page.evaluate(() => document.querySelector('aside.gag-drawer')?.offsetWidth);
      if (w !== 200) throw new Error(`drawer width = ${w} expected 200`);
    },
  },
  {
    name: '4 headline cards render (Commission · NP · Pay · Ads)',
    run: async (page) => {
      const n = await page.locator('article[data-hero], article[data-sub]').count();
      if (n !== 4) throw new Error(`headline cards = ${n} expected 4`);
    },
  },
  {
    name: 'Spec §rail §11: 6 rail nav sections',
    run: async (page) => {
      const n = await page.locator('aside.gag-rail button.gag-rail-item').count();
      if (n !== 6) throw new Error(`rail sections = ${n} expected 6`);
    },
  },
  {
    name: 'Commission count-up completed (value != $0)',
    run: async (page) => {
      const v = await page.textContent('article[data-hero="w6"] [data-headline-value]');
      if (!v || /^\$0$/.test(v.trim())) throw new Error(`W6 value = "${v}" · count-up did not complete`);
    },
  },
  {
    name: 'Sparkline SVG present in all 4 headline cards',
    run: async (page) => {
      for (const key of ['w6', 'w5', 'w3', 'w2']) {
        const sel = ['w6', 'w5'].includes(key)
          ? `article[data-hero="${key}"] svg`
          : `article[data-sub="${key}"] svg`;
        const n = await page.locator(sel).count();
        if (n === 0) throw new Error(`${key}: no sparkline SVG`);
      }
    },
  },
  {
    name: 'Flag 4 · W8 chart bars are div-based (no SVG rect bars)',
    run: async (page) => {
      const divBars = await page.locator('section[data-widget="w8"] [data-chart-bar]').count();
      const svgBars = await page.locator('section[data-widget="w8"] svg rect').count();
      if (divBars < 7) throw new Error(`W8 div bars = ${divBars} expected ≥ 7`);
      if (svgBars !== 0) throw new Error(`W8 SVG rect bars = ${svgBars} expected 0 (per Flag 4)`);
    },
  },
  {
    name: 'W13 donut has 5 concentric SVG circles (track + 4 segments)',
    run: async (page) => {
      const n = await page.locator('section[data-widget="w13"] svg circle').count();
      if (n < 5) throw new Error(`W13 donut circles = ${n} expected ≥ 5`);
    },
  },
  {
    name: 'v2fade opacity=1 on main header after 1500ms',
    run: async (page) => {
      const op = await page.evaluate(() => {
        const el = document.querySelector('main.gag-main > * > header');
        return el ? getComputedStyle(el).opacity : null;
      });
      if (op !== '1') throw new Error(`main header opacity = ${op} expected 1`);
    },
  },
  {
    name: 'Ctrl+K opens command palette / focuses search',
    run: async (page) => {
      await page.keyboard.press('Control+K');
      // Wait up to 500ms for either a dialog to appear or search input to focus
      const ok = await page.waitForFunction(() => {
        const dialog = document.querySelector('[role="dialog"]');
        if (dialog && dialog.getBoundingClientRect().width > 0) return true;
        const active = document.activeElement;
        if (active && (active.tagName === 'INPUT' || active.getAttribute('role') === 'searchbox')) return true;
        return false;
      }, { timeout: 500 }).catch(() => null);
      if (!ok) throw new Error('Ctrl+K did not open palette or focus search within 500ms');
    },
  },
  {
    name: 'Alert banner v2ring animation applied to icon tile',
    run: async (page) => {
      const anim = await page.evaluate(() => {
        const alert = document.querySelector('[role="region"][aria-label*="Cảnh báo"]');
        if (!alert) return null;
        const tile = alert.querySelector('[data-alert-icon]') || alert.querySelector('span[class*="icon"]');
        return tile ? getComputedStyle(tile).animationName : null;
      });
      if (anim && !/v2ring/.test(anim)) throw new Error(`alert icon animation = "${anim}" expected v2ring`);
    },
  },
];

// Viewport used for both baseline and actual captures.
export const VIEWPORT = { width: 1440, height: 900, deviceScaleFactor: 1 };

// Where files live. Prefer the baked HTML (all template tokens resolved with
// spec-sample values via bake.mjs) — falls back to the clean source if the
// baked file is absent. Override with DASHBOARD_V2_MOCKUP env var to point
// at any custom rendering.
import fs from 'node:fs';
const SCRATCHPAD = 'C:/Users/TGC/AppData/Local/Temp/claude/k--CBC-CODE-LuckyCRM-and-LuckyPlayer/ee55fb51-d2b5-410c-8e2c-50de5488b34e/scratchpad/dashv2-workflow';
const BAKED = `${SCRATCHPAD}/Dashboard-v2.baked.html`;
const CLEAN = `${SCRATCHPAD}/Dashboard-v2.clean.html`;
export const PATHS = {
  mockupHtml: process.env.DASHBOARD_V2_MOCKUP
    ?? (fs.existsSync(BAKED) ? BAKED : CLEAN),
  baselineDir: 'scripts/verify-dashboard-v2/baseline',
  outDir: 'scripts/verify-dashboard-v2/out',
};

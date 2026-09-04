// tests/e2e/kt-ds-render-viewports.spec.ts
// K-DS-GUARD · G-R1..G-R5 assertions · Playwright-native under chromium-desktop project.
//
// SOURCE: K-DS_EXECUTOR §DS-3 · LÔ 0 · 0.a · MASTER Q5-5A ruling hybrid (a′).
// Anchor invoker: tests/kt-ds-render-viewports.test.mjs (spawnSync npx playwright test).
// Contract   : tests/_lib/render-contract.mjs (VIEWPORTS · MANDATED_WIDTHS · RENDER_GUARDS).
// Login      : reuse `loginAs` from ./fixtures — L-02 satisfied (single implementation).
// Contrast   : `contrastRatio` from ../_lib/oklch.mjs (single source · L-02).
// Baseline   : tests/_lib/ratchet.mjs — one baseline file per render guard, keyed by
//              `<route>@<viewport>|<detail>` (pipe separator; ` · ` is reserved for
//              ratchet's content column so we intentionally do NOT use it in render keys).
// Gate       : the entire spec is `test.skip`-ped unless KT_DS_RENDER=1, so the existing
//              `npm run test:e2e` suite is unaffected. Invoke via the anchor:
//              `KT_DS_RENDER=1 node tests/kt-ds-render-viewports.test.mjs`

import { test, expect } from '@playwright/test';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loginAs } from './fixtures';
import { VIEWPORTS } from '../_lib/render-contract.mjs';
import { loadBaseline, ratchet, writeBaseline } from '../_lib/ratchet.mjs';
import { contrastRatio } from '../_lib/oklch.mjs';

// ── Gate: opt-in only ────────────────────────────────────────────────────────
const RENDER_ON = process.env.KT_DS_RENDER === '1';
const MUTATIONS_ON = process.env.KT_DS_MUTATIONS === '1';
const WRITE_MODE = process.env.UPDATE_KT_DS_BASELINES === '1';
test.skip(!RENDER_ON && !MUTATIONS_ON, 'kt-ds render harness is opt-in — set KT_DS_RENDER=1 or KT_DS_MUTATIONS=1');

// ── Repo layout ──────────────────────────────────────────────────────────────
const SPEC_DIR = dirname(fileURLToPath(import.meta.url));                     // tests/e2e
const REPO_ROOT = resolve(SPEC_DIR, '..', '..');                              // repo root
const BASELINE_DIR = resolve(REPO_ROOT, 'tests', '__baselines__');
const NAV_DATA_PATH = resolve(REPO_ROOT, 'src', 'components', 'shell', 'nav-data.ts');

// ── Route set: fs-parse nav-data.ts so route churn auto-propagates ──────────
function loadRoutesFromNavData(): string[] {
  if (!existsSync(NAV_DATA_PATH)) throw new Error(`nav-data.ts not found at ${NAV_DATA_PATH}`);
  const src = readFileSync(NAV_DATA_PATH, 'utf8');
  const HREF = /href:\s*'([^']+)'/g;
  const out: string[] = [];
  const seen = new Set<string>();
  let m: RegExpExecArray | null;
  while ((m = HREF.exec(src)) !== null) {
    const h = m[1];
    if (!h.startsWith('/') || seen.has(h)) continue;
    // Deny-list GLOSSARY §5 — do NOT render payroll surfaces or stealth-sync APIs.
    if (h === '/payroll' || h.startsWith('/payroll/')) continue;
    if (h.startsWith('/api/lpp/')) continue;
    // Dashboard first (login lands here); nav order otherwise.
    seen.add(h);
    out.push(h);
  }
  // Ensure /dashboard is probed first for warm-cache benefit.
  out.sort((a, b) => (a === '/dashboard' ? -1 : b === '/dashboard' ? 1 : 0));
  return out;
}
const ROUTES = loadRoutesFromNavData();

// ── Baseline plumbing ────────────────────────────────────────────────────────
function baselinePath(slug: string): string {
  return resolve(BASELINE_DIR, `kt-ds-render-${slug}.txt`);
}
function makeKey(route: string, viewport: string, detail: string): string {
  // NB: use `|` (never ` · `) between route@viewport and detail — ratchet reserves ` · `
  // for the human-readable content column, so any ` · ` inside a key would be parsed
  // as a content boundary.
  const clean = detail.replace(/ · /g, ' - ');
  return `${route}@${viewport}|${clean}`;
}

// Module-level hits collector — workers=1 in playwright.config.ts guarantees sequential
// test execution within the file, so these Sets accumulate cleanly across the six viewport
// tests and are consumed by the final baseline-check test.
const HITS: Record<string, Set<string>> = {
  'g-r1': new Set<string>(),
  'g-r2': new Set<string>(),
  'g-r3': new Set<string>(),
  'g-r4': new Set<string>(),
  'g-r5': new Set<string>(),
};

// ── Serial describe so all viewport tests run in order (single browser) ─────
test.describe.configure({ mode: 'serial' });

// ── Per-viewport iteration ──────────────────────────────────────────────────
for (const v of VIEWPORTS) {
  test(`viewport ${v.name} (${v.width}x${v.height}) — probe ${ROUTES.length} routes`, async ({ page }) => {
    test.skip(!RENDER_ON, 'render viewport probes require KT_DS_RENDER=1 (a test DB + running app)');
    test.setTimeout(15 * 60_000); // 15 min per viewport: 40 routes × <~20s each
    await page.setViewportSize({ width: v.width, height: v.height });
    await loginAs(page);

    for (const route of ROUTES) {
      let response;
      try {
        response = await page.goto(route, { waitUntil: 'domcontentloaded', timeout: 20_000 });
      } catch (err) {
        test.info().annotations.push({ type: 'route-nav-fail', description: `${route}@${v.name}: ${(err as Error).message}` });
        continue;
      }
      if (!response || response.status() >= 400) {
        test.info().annotations.push({ type: 'route-http-skip', description: `${route}@${v.name} status=${response?.status()}` });
        continue;
      }
      // Some routes stream via SSE and never idle. 3s ceiling is enough for layout.
      await page.waitForLoadState('networkidle', { timeout: 3_000 }).catch(() => { /* pages with SSE never idle */ });
      // D351 · Edit 1 · Await document.fonts.ready + one paint tick before any
      // measurement: `networkidle` alone doesn't wait for CSS-chunk load or the
      // font-swap paint, so the G-R5 ancestor-bg walker used to climb while
      // `.lp-btn` CSS hadn't cascaded yet — non-deterministic bg across renders.
      // SOURCE-CASE: K-CI-E2E-PATHS-GATE ca 15 · push CI 33895287695 retries 1→5→5.
      await page.evaluate(() => document.fonts.ready).catch(() => { /* fonts.ready may reject on rare pages */ });
      await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));

      // ── G-R1 · touch target ≥ 44×44 at ≤480px ───────────────────────────
      if (v.width <= 480) {
        const smallTargets = await page.evaluate(() => {
          const bad: Array<{ sel: string; w: number; h: number }> = [];
          const nodes = document.querySelectorAll(
            'button, a[href], input[type=button], input[type=submit], input[type=checkbox], input[type=radio], [role=button], [role=link]',
          );
          nodes.forEach((n) => {
            const el = n as HTMLElement;
            const r = el.getBoundingClientRect();
            if (r.width === 0 && r.height === 0) return; // hidden
            if (r.width < 44 || r.height < 44) {
              const tag = el.tagName.toLowerCase();
              const id = el.id ? `#${el.id}` : '';
              const cls = el.classList[0] ? `.${el.classList[0]}` : '';
              bad.push({ sel: `${tag}${id}${cls}`, w: Math.round(r.width), h: Math.round(r.height) });
            }
          });
          return bad;
        });
        for (const { sel, w, h } of smallTargets) {
          HITS['g-r1'].add(makeKey(route, v.name, `${sel} (${w}x${h}<44)`));
        }
      }

      // ── G-R2 · no horizontal overflow ──────────────────────────────────
      const overflow = await page.evaluate((vw) => {
        const sw = document.documentElement.scrollWidth;
        return sw > vw ? { sw, vw } : null;
      }, v.width);
      if (overflow) {
        HITS['g-r2'].add(makeKey(route, v.name, `scrollWidth=${overflow.sw}>${overflow.vw}`));
      }

      // ── G-R3 · every focusable control has a visible focus ring ────────
      // Note: focusing every element in every route on every viewport is expensive; cap at 60.
      const noFocus = await page.evaluate(() => {
        const bad: string[] = [];
        const focusables = Array.from(
          document.querySelectorAll<HTMLElement>(
            'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
          ),
        ).slice(0, 60);
        for (const el of focusables) {
          const r = el.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) continue;
          el.focus();
          const cs = getComputedStyle(el);
          const outline = cs.outlineStyle !== 'none' && cs.outlineWidth !== '0px';
          const shadow = cs.boxShadow !== 'none';
          const tw = cs.getPropertyValue('--tw-ring-shadow').trim();
          const ring = tw !== '' && tw !== '0 0 #0000';
          if (!outline && !shadow && !ring) {
            const tag = el.tagName.toLowerCase();
            const id = el.id ? `#${el.id}` : '';
            const cls = el.classList[0] ? `.${el.classList[0]}` : '';
            bad.push(`${tag}${id}${cls}`);
          }
          el.blur();
        }
        return bad;
      });
      for (const sel of noFocus) {
        HITS['g-r3'].add(makeKey(route, v.name, `${sel} (no focus)`));
      }

      // ── G-R4 · every button/link has an accessible name ────────────────
      const nameless = await page.evaluate(() => {
        const bad: string[] = [];
        const nodes = Array.from(
          document.querySelectorAll<HTMLElement>('button, a[href], [role=button], [role=link]'),
        ).slice(0, 200);
        for (const n of nodes) {
          const r = n.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) continue;
          const text = (n.textContent || '').trim();
          const aria = n.getAttribute('aria-label') || n.getAttribute('aria-labelledby') || n.getAttribute('title');
          const altImg = n.querySelector('img[alt]:not([alt=""])');
          if (!text && !aria && !altImg) {
            const tag = n.tagName.toLowerCase();
            const id = n.id ? `#${n.id}` : '';
            const cls = n.classList[0] ? `.${n.classList[0]}` : '';
            bad.push(`${tag}${id}${cls}`);
          }
        }
        return bad;
      });
      for (const sel of nameless) {
        HITS['g-r4'].add(makeKey(route, v.name, `${sel} (nameless)`));
      }

      // ── G-R5 · text contrast on real background after cascade ──────────
      // D351 · Edit 2 · Full walk + sort + slice(300) instead of the old
      // `if (out.length >= 80) return` early-return. The old cap fired at
      // different DFS depths across identical renders when hydration timing
      // perturbed which text nodes were "text-bearing" first — 2 of 6 viewports
      // for /security span.text-xs were baselined and the other 4 flapped between
      // discovered and missed. Sort-then-slice makes the kept 300 leaves
      // viewport-invariant.
      // D351 · Edit 3 · One extra rAF pair inside the evaluate right before the
      // walk — belt+braces with Edit 1's outer rAF against any final settling.
      const contrastSamples = await page.evaluate(async () => {
        await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
        const out: Array<{ sel: string; fg: string; bg: string }> = [];
        const walk = (node: Element) => {
          const hasText = Array.from(node.childNodes).some(
            (c) => c.nodeType === 3 && (c.textContent || '').trim().length > 0,
          );
          if (hasText) {
            const cs = getComputedStyle(node as HTMLElement);
            let bg = cs.backgroundColor;
            let p: HTMLElement | null = (node as HTMLElement).parentElement;
            let hops = 0;
            while (bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent') {
              if (!p || hops > 20) { bg = 'rgb(250, 250, 250)'; break; }
              bg = getComputedStyle(p).backgroundColor;
              p = p.parentElement;
              hops += 1;
            }
            const el = node as HTMLElement;
            const tag = el.tagName.toLowerCase();
            const id = el.id ? `#${el.id}` : '';
            const cls = el.classList[0] ? `.${el.classList[0]}` : '';
            out.push({ sel: `${tag}${id}${cls}`, fg: cs.color, bg });
          }
          for (const c of Array.from(node.children)) walk(c);
        };
        walk(document.body);
        // Deterministic cap: sort by (sel, fg, bg) then slice — same DOM ⇒ same
        // 300 leaves selected regardless of walk timing.
        out.sort((a, b) => {
          if (a.sel !== b.sel) return a.sel.localeCompare(b.sel);
          if (a.fg !== b.fg) return a.fg.localeCompare(b.fg);
          return a.bg.localeCompare(b.bg);
        });
        return out.slice(0, 300);
      });
      const rgbToHex = (rgb: string): string | null => {
        const m = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?\)/);
        if (!m) return null;
        const a = m[4] === undefined ? 1 : parseFloat(m[4]);
        if (a < 0.5) return null; // near-transparent text — skip
        const c = (n: string) => parseInt(n, 10).toString(16).padStart(2, '0');
        return `#${c(m[1])}${c(m[2])}${c(m[3])}`;
      };
      for (const s of contrastSamples) {
        const fg = rgbToHex(s.fg);
        const bg = rgbToHex(s.bg);
        if (!fg || !bg) continue;
        const cr = contrastRatio(fg, bg);
        if (!Number.isFinite(cr) || cr >= 4.5) continue;
        HITS['g-r5'].add(makeKey(route, v.name, `${s.sel} ${cr.toFixed(2)}/1 (fg=${fg} bg=${bg})`));
      }
    }
  });
}

// ── Baseline check / write ──────────────────────────────────────────────────
test('baseline check · ratchet or bootstrap', async () => {
  test.skip(!RENDER_ON, 'baseline check requires KT_DS_RENDER=1 (needs viewport hits)');
  const lines: string[] = [];
  const failures: string[] = [];
  for (const slug of Object.keys(HITS)) {
    const path = baselinePath(slug);
    const hits = HITS[slug];
    if (WRITE_MODE) {
      const count = writeBaseline(
        path,
        hits,
        `kt-ds-render-${slug} · G-R render guard baseline`,
        {
          rootDir: REPO_ROOT,
          // Render keys have no line drift — a route/viewport/selector is either the
          // exact same entry or a genuinely new one. Correct pairing is exact-key:
          // the key IS its own content, so new keys are unpaired ⇒ refused unless
          // KT_DS_BASELINE_ALLOW_NEW=1 (MASTER B+ pre-commit correction 1).
          getContent: (e) => e,
        },
      );
      lines.push(`[${slug}] wrote baseline · ${count} entries`);
    } else {
      const baseline = loadBaseline(path);
      const { newHits, fixed } = ratchet(hits, baseline);
      lines.push(`[${slug}] hits=${hits.size} baseline=${baseline.size} new=${newHits.length} fixed=${fixed.length}`);
      if (newHits.length > 0) {
        failures.push(
          `[${slug}] ${newHits.length} new violation(s) outside baseline:\n  ` + newHits.slice(0, 12).join('\n  '),
        );
      }
    }
  }
  // Print summary so the anchor's stdio:inherit captures it.
  console.log('\n' + lines.join('\n'));
  if (failures.length > 0) {
    throw new Error('\n' + failures.join('\n\n'));
  }
});

// ── Ⓜ RED→GREEN · per-guard mutation checks (opt-in via KT_DS_MUTATIONS=1) ──
// Runs a fixture page for each G-R predicate that is intentionally in violation,
// asserts the predicate detects it, then a clean fixture asserts it does not.
// Kept behind a second env flag so the standard render run doesn't pay the cost.
test.describe('Ⓜ RED→GREEN mutations', () => {
  test.skip(process.env.KT_DS_MUTATIONS !== '1', 'set KT_DS_MUTATIONS=1 to run per-guard mutations');

  test('Ⓜ G-R1 · a <44 button is detected on 360w', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.setContent('<!DOCTYPE html><html><body><button style="width:40px;height:40px">x</button></body></html>');
    const badRed = await page.evaluate(() => {
      const r = (document.querySelector('button') as HTMLElement).getBoundingClientRect();
      return r.width < 44 || r.height < 44;
    });
    expect(badRed).toBe(true);
    await page.setContent('<!DOCTYPE html><html><body><button style="width:48px;height:48px">x</button></body></html>');
    const badGreen = await page.evaluate(() => {
      const r = (document.querySelector('button') as HTMLElement).getBoundingClientRect();
      return r.width < 44 || r.height < 44;
    });
    expect(badGreen).toBe(false);
  });

  test('Ⓜ G-R2 · scrollWidth > viewport is detected', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.setContent('<!DOCTYPE html><html><body><div style="width:2000px;height:10px;background:red"></div></body></html>');
    const overflowRed = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflowRed).toBe(true);
    await page.setContent('<!DOCTYPE html><html><body><div style="width:200px;height:10px;background:green"></div></body></html>');
    const overflowGreen = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflowGreen).toBe(false);
  });

  test('Ⓜ G-R3 · a button without focus ring is detected', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.setContent(
      '<!DOCTYPE html><html><head><style>button{outline:none;box-shadow:none}</style></head><body><button>x</button></body></html>',
    );
    const noFocusRed = await page.evaluate(() => {
      const el = document.querySelector('button') as HTMLElement;
      el.focus();
      const cs = getComputedStyle(el);
      const outline = cs.outlineStyle !== 'none' && cs.outlineWidth !== '0px';
      const shadow = cs.boxShadow !== 'none';
      return !outline && !shadow;
    });
    expect(noFocusRed).toBe(true);
    await page.setContent(
      '<!DOCTYPE html><html><head><style>button:focus{outline:2px solid blue}</style></head><body><button>x</button></body></html>',
    );
    const noFocusGreen = await page.evaluate(() => {
      const el = document.querySelector('button') as HTMLElement;
      el.focus();
      const cs = getComputedStyle(el);
      const outline = cs.outlineStyle !== 'none' && cs.outlineWidth !== '0px';
      const shadow = cs.boxShadow !== 'none';
      return !outline && !shadow;
    });
    expect(noFocusGreen).toBe(false);
  });

  test('Ⓜ G-R4 · a nameless icon-only button is detected', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.setContent('<!DOCTYPE html><html><body><button><svg width="10" height="10"></svg></button></body></html>');
    const namelessRed = await page.evaluate(() => {
      const n = document.querySelector('button') as HTMLElement;
      const text = (n.textContent || '').trim();
      const aria = n.getAttribute('aria-label') || n.getAttribute('aria-labelledby') || n.getAttribute('title');
      const altImg = n.querySelector('img[alt]:not([alt=""])');
      return !text && !aria && !altImg;
    });
    expect(namelessRed).toBe(true);
    await page.setContent('<!DOCTYPE html><html><body><button aria-label="close"><svg width="10" height="10"></svg></button></body></html>');
    const namelessGreen = await page.evaluate(() => {
      const n = document.querySelector('button') as HTMLElement;
      const text = (n.textContent || '').trim();
      const aria = n.getAttribute('aria-label') || n.getAttribute('aria-labelledby') || n.getAttribute('title');
      const altImg = n.querySelector('img[alt]:not([alt=""])');
      return !text && !aria && !altImg;
    });
    expect(namelessGreen).toBe(false);
  });

  test('Ⓜ G-R5 · #aaa on #fff is detected under 4.5:1, #111 on #fff passes', async () => {
    // Pure-fn Ⓜ against oklch.contrastRatio · no page needed.
    const red = contrastRatio('#aaaaaa', '#ffffff');
    expect(red).toBeLessThan(4.5);
    const green = contrastRatio('#111111', '#ffffff');
    expect(green).toBeGreaterThan(4.5);
  });
});

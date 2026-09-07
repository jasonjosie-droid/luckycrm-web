#!/usr/bin/env node
// verify.mjs — Dashboard v2 visual parity verify harness.
// Strategy A · Puppeteer local render of Dashboard-v2.clean.html (MASTER phán).
//
// Usage:
//   node scripts/verify-dashboard-v2/verify.mjs --capture-baseline
//     Copies Dashboard-v2.clean.html + support.js to tmp, serves via http,
//     renders in headless Chromium at 1440×900, saves baseline PNGs to
//     scripts/verify-dashboard-v2/baseline/.
//
//   node scripts/verify-dashboard-v2/verify.mjs --check
//     Assumes npm run dev is up on :3000. Loads /dashboard, screenshots full
//     page + per-section crops, diffs each crop against baseline via pixelmatch,
//     runs DOM + token + structural assertions. Non-zero exit on any FAIL.
//
//   node scripts/verify-dashboard-v2/verify.mjs --check --keep-artifacts
//     Same as --check but keeps out/ PNGs on success (debug aid).
//
// Prerequisites:
//   npm install                          # once (adds pixelmatch + pngjs)
//   npx playwright install chromium      # once (~150MB browser binary)
//   VERIFY_SESSION_COOKIE=... (or verify-storage-state.json — see §7 VERIFY_HARNESS.md)

import { chromium } from '@playwright/test';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { SECTIONS, TOKEN_ASSERTIONS, STRUCTURAL_ASSERTIONS, VIEWPORT, PATHS } from './sections.mjs';

// Resolve which chromium binary to launch. Newer Playwright defaults to
// `chromium_headless_shell-<rev>` for headless=true; if that isn't installed
// (e.g. Windows dev machine with only the full `chromium-<rev>` present) we
// fall back to launching the full build via `executablePath`. Documented
// prereq is `npx playwright install chromium` — this fallback only trips
// when the shell build is missing.
function resolveChromiumLaunch() {
  const isWin = process.platform === 'win32';
  const home = process.env.LOCALAPPDATA
    ?? (isWin ? path.join(process.env.USERPROFILE ?? '', 'AppData', 'Local') : path.join(process.env.HOME ?? '', '.cache'));
  const root = path.join(home, 'ms-playwright');
  const entries = fs.existsSync(root) ? fs.readdirSync(root) : [];
  const shellDir = entries.find((e) => /^chromium_headless_shell-\d+$/.test(e));
  if (shellDir) return {}; // default launcher works
  const fullDir = entries.find((e) => /^chromium-\d+$/.test(e));
  if (fullDir) {
    const fullExe = isWin
      ? path.join(root, fullDir, 'chrome-win', 'chrome.exe')
      : path.join(root, fullDir, 'chrome-linux', 'chrome');
    if (fs.existsSync(fullExe)) {
      console.warn(`  chromium_headless_shell not installed — falling back to full chromium at ${fullExe}`);
      return { executablePath: fullExe };
    }
  }
  // Last resort: system-installed Chrome (Playwright supports `channel: 'chrome'`).
  // Works when Playwright's bundled chromium extraction is broken (Windows fsync
  // race, antivirus quarantine, etc.).
  if (isWin) {
    const chromeCandidates = [
      path.join('C:\\', 'Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join('C:\\', 'Program Files (x86)', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    ];
    for (const c of chromeCandidates) {
      if (fs.existsSync(c)) {
        console.warn(`  Playwright bundled chromium unavailable — using system Chrome at ${c}`);
        return { channel: 'chrome' };
      }
    }
    const edgeCandidates = [
      path.join('C:\\', 'Program Files', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join('C:\\', 'Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    ];
    for (const c of edgeCandidates) {
      if (fs.existsSync(c)) {
        console.warn(`  Playwright bundled chromium unavailable — using system Edge at ${c}`);
        return { channel: 'msedge' };
      }
    }
  }
  return {}; // neither present; let default launcher throw its clear error
}
const CHROMIUM_LAUNCH = resolveChromiumLaunch();

const args = new Set(process.argv.slice(2));
const CAPTURE = args.has('--capture-baseline');
const CHECK = args.has('--check');
const KEEP = args.has('--keep-artifacts');
const LKCRM_URL = process.env.LKCRM_URL ?? 'http://localhost:3000/dashboard';

if (!CAPTURE && !CHECK) {
  console.error('Usage: verify.mjs --capture-baseline | --check');
  process.exit(2);
}

const REPO_ROOT = process.cwd(); // must be run from lucky-crm-w3 root
const BASELINE_DIR = path.resolve(REPO_ROOT, PATHS.baselineDir);
const OUT_DIR = path.resolve(REPO_ROOT, PATHS.outDir);
await fsp.mkdir(BASELINE_DIR, { recursive: true });
await fsp.mkdir(OUT_DIR, { recursive: true });

// -------- helpers --------

async function serveDir(dir, port = 0) {
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '');
    const file = path.resolve(dir, rel || 'index.html');
    if (!file.startsWith(dir)) { res.writeHead(403); res.end(); return; }
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) { res.writeHead(404); res.end(); return; }
      const ext = path.extname(file).toLowerCase();
      const ct = ext === '.html' ? 'text/html; charset=utf-8'
               : ext === '.js'   ? 'text/javascript; charset=utf-8'
               : ext === '.css'  ? 'text/css; charset=utf-8'
               : 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': ct });
      fs.createReadStream(file).pipe(res);
    });
  });
  await new Promise((res) => server.listen(port, '127.0.0.1', res));
  return { server, port: server.address().port };
}

async function copyMockupToTmp() {
  const src = PATHS.mockupHtml;
  if (!fs.existsSync(src)) throw new Error(`Mockup not found: ${src}`);
  const supportJs = path.resolve(path.dirname(src), 'support.js');
  const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'dashv2-'));
  await fsp.copyFile(src, path.join(tmp, 'Dashboard-v2.clean.html'));
  if (fs.existsSync(supportJs)) {
    await fsp.copyFile(supportJs, path.join(tmp, 'support.js'));
  } else {
    console.warn(`WARN: support.js not found next to mockup at ${supportJs} — script won't run, screenshots may miss count-up`);
  }
  return tmp;
}

async function screenshotSection(page, selector, outFile) {
  const el = await page.$(selector);
  if (!el) { console.warn(`SKIP: selector "${selector}" not found`); return false; }
  const box = await el.boundingBox();
  if (!box || box.width < 1 || box.height < 1) {
    console.warn(`SKIP: no valid boundingBox for "${selector}"`);
    return false;
  }
  // elementHandle.screenshot() scrolls the element into view automatically —
  // works for below-fold sections that page.screenshot({clip}) cannot reach.
  await el.screenshot({ path: outFile });
  return true;
}

function readPng(file) {
  return PNG.sync.read(fs.readFileSync(file));
}

function diffPng(baselineFile, actualFile, diffOutFile) {
  const a = readPng(baselineFile);
  const b = readPng(actualFile);
  // Resize the smaller image if dims differ (pixelmatch requires equal dims)
  if (a.width !== b.width || a.height !== b.height) {
    return { skipped: true, reason: `dim mismatch a=${a.width}×${a.height} b=${b.width}×${b.height}` };
  }
  const diff = new PNG({ width: a.width, height: a.height });
  const numDiff = pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: 0.1 });
  fs.writeFileSync(diffOutFile, PNG.sync.write(diff));
  return { skipped: false, numDiff, total: a.width * a.height, pctDiff: numDiff / (a.width * a.height) };
}

// -------- capture baseline (Dashboard-v2.clean.html) --------

async function captureBaseline() {
  console.log('== Capture baseline (Dashboard v2 mockup) ==');
  const tmp = await copyMockupToTmp();
  const { server, port } = await serveDir(tmp);
  console.log(`Serving mockup at http://127.0.0.1:${port}`);

  const browser = await chromium.launch(CHROMIUM_LAUNCH);
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: VIEWPORT.deviceScaleFactor });
  const page = await context.newPage();

  try {
    await page.goto(`http://127.0.0.1:${port}/Dashboard-v2.clean.html`, { waitUntil: 'domcontentloaded' });
    // Wait for fonts + fade cascade
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1500);

    const fullFile = path.join(BASELINE_DIR, 'dashboard-v2-baseline.png');
    await page.screenshot({ path: fullFile, fullPage: true });
    console.log(`  full page → ${path.relative(REPO_ROOT, fullFile)}`);

    let ok = 0, skip = 0;
    for (const s of SECTIONS) {
      const out = path.join(BASELINE_DIR, `section-${s.key}.png`);
      const done = await screenshotSection(page, s.mockupSelector, out);
      if (done) { console.log(`  ✓ ${s.key.padEnd(24)} ${path.relative(REPO_ROOT, out)}`); ok++; }
      else      { console.log(`  ⚠ ${s.key.padEnd(24)} SKIPPED (selector miss)`); skip++; }
    }
    console.log(`\nBaseline captured: ${ok} sections OK · ${skip} skipped`);
  } finally {
    await browser.close();
    server.close();
    await fsp.rm(tmp, { recursive: true, force: true });
  }
}

// -------- session cookie / storage state --------

async function loadContextOptions() {
  const opts = { viewport: VIEWPORT, deviceScaleFactor: VIEWPORT.deviceScaleFactor };
  const stateFile = path.resolve(REPO_ROOT, 'scripts/verify-dashboard-v2/verify-storage-state.json');
  if (fs.existsSync(stateFile)) {
    opts.storageState = stateFile;
    console.log(`  session: storageState ${path.relative(REPO_ROOT, stateFile)}`);
    return opts;
  }
  const cookie = process.env.VERIFY_SESSION_COOKIE;
  if (cookie) {
    opts.extraHTTPHeaders = { Cookie: cookie };
    console.log('  session: VERIFY_SESSION_COOKIE env var');
    return opts;
  }
  console.warn('  session: NONE — /dashboard may redirect to login. Use verify-storage-state.json or VERIFY_SESSION_COOKIE.');
  return opts;
}

// -------- check LKCRM /dashboard against baseline --------

async function checkLkcrm() {
  console.log(`== Check LKCRM /dashboard against baseline ==`);
  console.log(`Target: ${LKCRM_URL}`);

  // Baseline sanity
  const missing = SECTIONS.filter((s) => !fs.existsSync(path.join(BASELINE_DIR, `section-${s.key}.png`)));
  if (missing.length > 0) {
    console.error(`Missing baselines: ${missing.map((m) => m.key).join(', ')}`);
    console.error(`Run: node scripts/verify-dashboard-v2/verify.mjs --capture-baseline`);
    process.exit(2);
  }

  const browser = await chromium.launch(CHROMIUM_LAUNCH);
  const ctxOpts = await loadContextOptions();
  const context = await browser.newContext(ctxOpts);
  const page = await context.newPage();

  let sectionPasses = 0, sectionFails = 0;
  const sectionResults = [];
  let assertPasses = 0, assertFails = 0;
  const assertResults = [];

  try {
    const resp = await page.goto(LKCRM_URL, { waitUntil: 'domcontentloaded' }).catch((e) => e);
    if (resp && typeof resp === 'object' && 'message' in resp) {
      console.error(`\nDev server unreachable: ${resp.message}`);
      console.error(`Start it with: npm run dev (in another terminal)`);
      process.exit(2);
    }
    if (page.url().includes('/login') || page.url().includes('/limbo')) {
      console.error(`\nRedirected to ${page.url()} — session missing. See VERIFY_HARNESS.md §7.`);
      process.exit(2);
    }

    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1500);

    // Full-page actual
    const actualFull = path.join(OUT_DIR, `actual-full.png`);
    await page.screenshot({ path: actualFull, fullPage: true });

    // Per-section diffs
    for (const s of SECTIONS) {
      const actualFile = path.join(OUT_DIR, `actual-${s.key}.png`);
      const diffFile = path.join(OUT_DIR, `diff-${s.key}.png`);
      const done = await screenshotSection(page, s.lkcrmSelector, actualFile);
      if (!done) {
        sectionFails++;
        sectionResults.push({ key: s.key, status: 'SELECTOR_MISS', pct: null, threshold: s.threshold });
        continue;
      }
      const baseFile = path.join(BASELINE_DIR, `section-${s.key}.png`);
      const r = diffPng(baseFile, actualFile, diffFile);
      if (r.skipped) {
        sectionFails++;
        sectionResults.push({ key: s.key, status: 'DIM_MISMATCH', pct: null, threshold: s.threshold, reason: r.reason });
        continue;
      }
      const pass = r.pctDiff <= s.threshold;
      if (pass) sectionPasses++; else sectionFails++;
      sectionResults.push({ key: s.key, status: pass ? 'PASS' : 'FAIL', pct: r.pctDiff, threshold: s.threshold });
    }

    // Token assertions
    const tokenValues = await page.evaluate((props) => {
      const rs = getComputedStyle(document.documentElement);
      const out = {};
      for (const p of props) out[p] = rs.getPropertyValue(p).trim();
      return out;
    }, TOKEN_ASSERTIONS.map((t) => t.prop));

    for (const t of TOKEN_ASSERTIONS) {
      const got = tokenValues[t.prop];
      try {
        if (t.expect) assert.strictEqual(got, t.expect, `${t.name} · expected ${t.expect} got ${got}`);
        if (t.matches) assert.match(got, t.matches, `${t.name} · pattern ${t.matches} not in ${got}`);
        assertPasses++;
        assertResults.push({ name: t.name, status: 'PASS' });
      } catch (err) {
        assertFails++;
        assertResults.push({ name: t.name, status: 'FAIL', err: err.message });
      }
    }

    // Structural assertions
    for (const a of STRUCTURAL_ASSERTIONS) {
      try {
        await a.run(page);
        assertPasses++;
        assertResults.push({ name: a.name, status: 'PASS' });
      } catch (err) {
        assertFails++;
        assertResults.push({ name: a.name, status: 'FAIL', err: err.message });
      }
    }
  } finally {
    await browser.close();
  }

  // Report
  console.log('');
  console.log('Section              Diff %    Threshold  Status');
  console.log('----------------------------------------------------');
  for (const r of sectionResults) {
    const pctStr = r.pct == null ? '   —   ' : (r.pct * 100).toFixed(2).padStart(6) + '%';
    const thrStr = (r.threshold * 100).toFixed(1).padStart(5) + '%';
    const statusStr = r.status === 'PASS' ? '✓ PASS' : `✗ ${r.status}${r.reason ? ' · ' + r.reason : ''}`;
    console.log(`${r.key.padEnd(20)} ${pctStr}    ${thrStr}    ${statusStr}`);
  }

  console.log('');
  console.log(`DOM + Token assertions (${assertResults.length}):`);
  for (const a of assertResults) {
    console.log(`  ${a.status === 'PASS' ? '✓' : '✗'} ${a.name}${a.err ? ' — ' + a.err : ''}`);
  }

  const allPass = sectionFails === 0 && assertFails === 0;
  console.log('');
  console.log(`RESULT: ${allPass ? 'PASS' : 'FAIL'} · ${sectionPasses}/${SECTIONS.length} sections pass · ${assertPasses}/${assertResults.length} assertions pass`);

  if (allPass && !KEEP) {
    // Clean up out/ on success unless --keep-artifacts
    await fsp.rm(OUT_DIR, { recursive: true, force: true });
    await fsp.mkdir(OUT_DIR, { recursive: true });
  }

  process.exit(allPass ? 0 : 1);
}

// -------- main --------

try {
  if (CAPTURE) await captureBaseline();
  if (CHECK) await checkLkcrm();
} catch (err) {
  console.error(`\nInfrastructure error: ${err.stack || err.message}`);
  process.exit(2);
}

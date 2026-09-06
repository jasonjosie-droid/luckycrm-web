# scripts/verify-dashboard-v2 · Dashboard v2 parity harness

Automated visual + DOM parity gate for /dashboard against `Dashboard-v2.clean.html` per D371 (kỳ 20260907-dashboard-v2).

Full design doc: `plans/20260907-dashboard-v2/VERIFY_HARNESS.md` (in doc repo).

## Files

- `verify.mjs` — main entry. Two modes:
  - `--capture-baseline` renders the Dashboard v2 mockup HTML at 1440×900, saves reference PNGs to `baseline/`.
  - `--check` renders LKCRM `/dashboard` at same viewport, diffs per-section crops against baseline via pixelmatch, runs DOM/token/structural assertions. Non-zero exit on any FAIL.
- `sections.mjs` — declarative section definitions (18 sections · selectors for mockup + LKCRM · pixel-diff thresholds · DOM assertions). Edit this to tune what verifies without touching `verify.mjs`.
- `baseline/` — captured Dashboard v2 mockup PNGs. Committed to git after MASTER m4 review; regenerated only when Dashboard v2 spec changes.
- `out/` — per-run screenshots + diff PNGs (gitignored). Kept on FAIL for debugging; cleared on PASS unless `--keep-artifacts`.
- `verify-storage-state.json` — Playwright storage state (session cookies) for LKCRM `/dashboard`. Gitignored. See §Prereq below.

## Prerequisites

**One-time:**

```bash
cd lucky-crm-w3
npm install                       # installs pixelmatch + pngjs (added to devDeps)
npx playwright install chromium   # ~150MB browser binary; skip if already installed
```

**Session (needed for `--check` · `/dashboard` requires login):**

Easiest — capture a signed-in session state via Playwright inspector:

```bash
npx playwright codegen http://localhost:3000/login --save-storage=scripts/verify-dashboard-v2/verify-storage-state.json
# ... log in through the codegen browser ... close it.
```

The file is gitignored. Alternative: set `VERIFY_SESSION_COOKIE=<name=value; ...>` env var.

## Run

Capture baseline (once, or after Dashboard-v2.clean.html changes):

```bash
node scripts/verify-dashboard-v2/verify.mjs --capture-baseline
```

Verify LKCRM /dashboard:

```bash
# Terminal 1: dev server
npm run dev

# Terminal 2: verify (assumes localhost:3000/dashboard)
node scripts/verify-dashboard-v2/verify.mjs --check
```

Override the LKCRM URL (e.g. staging):

```bash
LKCRM_URL=https://staging.lucky-crm.internal/dashboard node scripts/verify-dashboard-v2/verify.mjs --check
```

Keep out/ artifacts on PASS (for debugging):

```bash
node scripts/verify-dashboard-v2/verify.mjs --check --keep-artifacts
```

## Exit codes

- `0` — all sections within threshold; all assertions pass.
- `1` — at least one section over threshold OR one assertion violated. Report printed to stdout.
- `2` — infrastructure error (dev server unreachable · session missing · Playwright browser not installed · mockup file not found).

## Interpreting the report

```
Section              Diff %    Threshold  Status
----------------------------------------------------
app-bar                0.24%     1.0%    ✓ PASS
rail                   0.08%     1.0%    ✓ PASS
drawer                 1.72%     1.0%    ✗ FAIL
...

DOM + Token assertions (N):
  ✓ D369 · --accent-500 = #7c3aed
  ✓ D318 · H1 = "Tổng quan"
  ✗ Spec §rail §1: rail width 76px — rail width = 78 expected 76
  ...

RESULT: FAIL · 17/18 sections pass · 12/13 assertions pass
```

- Per-section PNGs in `out/actual-<key>.png` · diff overlay in `out/diff-<key>.png` — pink pixels show what differs.
- DIM_MISMATCH usually means selector clipped to a different bounding box (e.g. wrong widget matched); check the `lkcrmSelector` in `sections.mjs`.
- SELECTOR_MISS means the section root wasn't found in DOM (e.g. widget not rendered because of a permission gate or refactor moved the container).

## Data attribute contract

`sections.mjs` selects LKCRM sections via `data-*` attributes. Widgets added or restyled in K-DASH-V2-* sub-blocks MUST expose:

| Widget | `data-*` attribute |
|---|---|
| HeroBigW6 | `data-hero="w6"` |
| HeroBigW5 | `data-hero="w5"` |
| SubTileW3 | `data-sub="w3"` |
| SubTileW2 | `data-sub="w2"` |
| MonthlyPLBarsW8 | `data-widget="w8"` |
| ExpenseChipsW13 | `data-widget="w13"` |
| TopProjectsW11 | `data-widget="w11"` |
| TasksCard | `data-side="tasks"` |
| TeamActivityCard | `data-side="team-activity"` |
| CidRiskW12 | `data-side="cid-risk"` |
| NewProjectsW18 | `data-side="new-offers"` |
| AlertStripW15 | (uses existing `role="region" aria-label*="Cảnh báo"`) |

Also required for chart bars: each bar element carries `data-chart-bar` for Flag-4 div-based check.
Count-up target element: `[data-headline-value]` inside each headline card.
Alert icon tile: `[data-alert-icon]` for v2ring animation assertion.

Adding these attrs is a one-line change per widget; documented in the K-DASH-V2-* sub-block prompts.

## CI hook

Add to `.github/workflows/verify-dashboard-v2.yml` (not created yet; scaffold in `VERIFY_HARNESS.md` §10). Runs on PRs touching `/dashboard`, shell files, `globals.css`, or the harness itself.

## Roadmap

- Add dark-mode variant capture (mockup is light-only; extension: force `data-theme=dark` on LKCRM and diff separately).
- Add mobile viewport capture (Dashboard v2 mockup is desktop-only; LKCRM's mobile responsive is out of D371 scope for now).
- Wire a GitHub bot to comment PR with pass/fail table + diff PNG links.

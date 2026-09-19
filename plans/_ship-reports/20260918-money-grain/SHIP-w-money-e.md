# SHIP-w-money-e · K-MONEY-GRAIN kỳ 4 · ε slot · HF-Bug2 NetworkTablist v2

## §1 · Meta

- Kỳ: K-MONEY-GRAIN (chuỗi K-AFFILIATE-V2 kỳ 4/5 · D428)
- Slot: ε (design · single-item HF slot)
- Session: `luckycrm-and-luckyplayer-f9` mapped to `w-money-e`
- Branch: `k-money-grain/w-money-e`
- Worktree: `../lucky-crm-w-money-e/`
- Base main tip: `42eb3559` (origin/main · post kỳ 3 K-APP-β close · PR#44)
- Post-merge main tip: `<POST-MERGE-SHA>` *(fill after Master squash-merge)*
- PR: `#<N>` *(fill after `gh pr create`)*
- Commits: `<SHA1..SHAn>` *(fill after push)*

## §2 · Scope · §6-VẾ-COMPLIANCE (ARCH §0 · D150 · D310 mắt 3)

| Vế | Bám thế nào | Evidence |
|---|---|---|
| ① LINH HOẠT | Dual-path render (scroll+snap tablist ≥480 · native `<select>` dropdown <480) sharing one prop signature. Consumer γ (`AffiliateAccountsListClient`) passes identical props · zero call-site change. | `src/components/master-data-detail/NetworkTablist.tsx:38-73` |
| ② CHẶT CHẼ | CSS scope `.aac-tablist*` route-scoped in `affiliate-accounts-v3.css` · zero `.app-*`/`.aod-*` leak · hue chip contract preserved bit-for-bit (7 `data-net` rules unchanged) · `.aac-tablist` line 106-115 block byte-identical to α mint (baseline-shift-zero). | `src/app/(dash)/affiliate-accounts/affiliate-accounts-v3.css:106-115` (unchanged) + `:1031-1078` (appended EOF) |
| ③ DỄ MỞ RỘNG | Adding 8th network = 1 row in `NETWORK_PROVIDER_MAP` (α owns) + 1 hue-chip CSS rule (α owns) · tablist auto-scrolls (scroll-snap) · dropdown auto-adopts new `<option>`. Zero fixed grid. | `NetworkTablist.tsx:64-68` (map over `networks`) |
| ④ DI DỜI/THỪA KẾ | Nav slug `/affiliate-accounts` (`src/lib/nav-data.ts`) unchanged · component export path unchanged · β route not a current consumer (grep verified — see §7) · zero lib-layer slug leak. | `git diff src/lib/` → no changes |
| ⑤ THỪA KẾ CONDITIONAL | Props `{networks: NetworkTab[], activeKey: string, onSelect: (key:string)=>void, children: React.ReactNode}` TS-strict · omitting required prop = tsc compile fail. Type imported from `./types` (α mint · unchanged). | `NetworkTablist.tsx:24-34` |
| ⑥ RESPONSE TIME | Breakpoint swap CSS-only (`@media` visibility) · zero JS `window.matchMedia` listener · zero hydration mismatch · no CLS on breakpoint cross. Playwright viewport spec asserts `document.body.scrollWidth <= clientWidth` at 360. | `NetworkTablist.tsx` no `useEffect`/`useState` · `tests/e2e/kt-money-network-tablist-responsive.spec.ts` |

## §3 · Files touched (diffstat)

```
 src/app/(dash)/affiliate-accounts/affiliate-accounts-v3.css    +48 -0
 src/components/master-data-detail/NetworkTablist.tsx           +25 -3
 tests/kt-money-network-tablist-v2.test.mjs                     +112 -0 (NEW)
 tests/e2e/kt-money-network-tablist-responsive.spec.ts          +68 -0 (NEW)
 tests/__baselines__/kt-ds-g19c-media-outside-l4.txt            +2 -0  (D382 grant · Master 9 phán 20/09)
```

Scope preserved (matches EXECUTOR_PROMPT §2 does-NOT list):
- Zero Prisma schema change
- Zero endpoint route change
- Zero new hex primitive (all values via existing `--aac-*` var family)
- Zero data-attribute rename
- Zero `.aac-net-*` hue value re-mint
- Zero `.aac-tab-body` renderer change

## §4 · Assertions (worker outcome probe)

Static component test `tests/kt-money-network-tablist-v2.test.mjs`: **14 pass / 0 fail**
- Client boundary preserved
- Props signature preserved
- `.aac-tablist` root role="tablist" + aria-label bit-for-bit
- `.aac-tablist-dropdown` sibling + `.aac-tablist-select` native `<select>` shape
- `<option>` per network with displayName + count
- per-tab role="tab" + aria-selected + data-active preserved
- `.aac-tab-icon[data-net=<hueSlug>]` chip contract preserved
- `.aac-tab-body` role="tabpanel" renderer unchanged
- scroll-snap-type inside `@media (min-width:480px)` (Ⓜ-D2 A distinct scope)
- `.aac-tab` scroll-snap-align start inside ≥480 scope
- dropdown display:none default (≥480 tablist wins)
- `.aac-tablist-select` width:100% + font-size token
- `@media (max-width:479px)` swaps to dropdown-only path
- hue chip contract preserved (7 network `data-net` rules · α parity)

Kỳ 3 α parity test `tests/kt-app-network-tablist.test.mjs`: **8 pass / 0 fail** (all α assertions still green)

npm test full: **284 pass / 1 fail** — theme-guard.test.mjs is pre-existing infra failure documented §Debt (K-TEST-INFRA-JITI).

`npm run build`: `✓ Compiled successfully`

Playwright viewport spec `tests/e2e/kt-money-network-tablist-responsive.spec.ts` (gated `KT_MONEY_RESPONSIVE=1` · not in default CI · docs invocation): 3 test cases at 1440 / 768 / 360 viewports.

Outcome scenario aggregate: `plans/20260918-money-grain/VERIFY/outcome-w-money-e-<sha>.json` *(fill after Master merge + Deploy success)*

## §5 · Master m4 (mắt 4 gate + mắt 5c post-Deploy)

- Master m4 pre-merge review: **pending**
- Master m4-5c post-Deploy Chrome MCP independent re-probe: **pending**
- Baseline artifact for comparison: `plans/20260915-affprofile-pages-v2/VERIFY/master-6axis-{β-42eb3559,γ-349c877d}.json`

## §6 · 6-axis probe (D443 · ALWAYS applies for `src/components/master-data-detail/*`)

Worker pre-merge probe: **pending push** (probe fires after CI green + before READY message)

Post-Deploy probe artifacts to save at `plans/20260918-money-grain/VERIFY/`:
- `worker-6axis-w-money-e-<sha>.json`
- `worker-6axis-w-money-e-tab{1..6}.png` (cockpit · profile · ads · commission · cashflow · history at `/affiliate-offers/16`)
- `worker-responsive-w-money-e-<sha>.json`
- `worker-responsive-w-money-e-vp{360,768,1440}.png`

Regression on ANY trục 1-6 = HotFix same branch (D443 rule · never new kỳ).

## §7 · E35 disclosure (every token minted / classes introduced)

Classes introduced (all `.aac-*` route-scoped, appended EOF · line 1031+):
- `.aac-tablist-dropdown` — mobile fallback wrapper for native `<select>` · default `display:none`
- `.aac-tablist-select` — native `<select>` inside dropdown wrapper · width:100% + font token

CSS rules touched / added:
- `@media (min-width:480px)` new block — scroll-snap-type + scroll-padding + scrollbar-width on `.aac-tablist` · scroll-snap-align + flex-shrink on `.aac-tablist .aac-tab` (route-scoped · same-selector Ⓜ-D2 A permits @media-scoped duplicate)
- `@media (max-width:479px)` new block — `.aac-tablist { display:none }` + `.aac-tablist-dropdown { display:block }`

Zero token minted (reused `--aac-surface`, `--aac-ink`, `--aac-line`, `--aac-radius`, `--aac-radius-lg`, `--aac-fs-13`, `--aac-accent`).

β consumer status: **not-a-consumer** at kỳ-4 base tip. Grep verified `src/app/(dash)/affiliate-profiles/` returns 0 hits for `NetworkTablist`. Component v2 shape auto-adopts if β route wires future.

γ consumer preservation: `src/app/(dash)/affiliate-accounts/AffiliateAccountsListClient.tsx:65-80` — passes `networks / rowsByNetwork / totalAccounts` unchanged. Zero call-site edit.

## §8 · Debt (deferred to kỳ 5 or later · Master phán)

- **K-TEST-INFRA-JITI**: `tests/theme-guard.test.mjs` FAILS at 42eb3559 baseline (`Cannot find module 'jiti'`). Pre-existing infra concern (verified via `git stash` on my branch — same failure before my changes). NOT ε responsibility. Recommend Jason resolve at wakeup or spawn separate infra kỳ.
- **K-CHROME-MCP-INFRA-UNAVAILABLE (Option 4 · Master 9 phán 20/09)**: Chrome DevTools port 127.0.0.1:9222 unavailable in kỳ 4 session · Master-launch classifier DENIED · Jason offline blocks manual launch. Consequence:
  - ε mắt-5b post-Deploy prod outcome probe **DEFERRED**
  - ε 6-axis pre-merge probe on `/affiliate-offers/16` **DEFERRED** (D443 mắt-6a not enforceable this kỳ)
  - ε responsive probe at 360/768/1440 on `/affiliate-accounts` **DEFERRED**
  - Static component test `tests/kt-money-network-tablist-v2.test.mjs` (14 asserts · all pass) covers structural invariants
  - Playwright viewport spec `tests/e2e/kt-money-network-tablist-responsive.spec.ts` (opt-in `KT_MONEY_RESPONSIVE=1`) provides ratchet for post-infra-resolve manual invocation
  - Jason resolves Chrome infra at wakeup · runs deferred probes for all 5 sub-blocks (α/β/γ/δ/ε) · HotFix same branch if any regression per D443 discipline. Applies uniformly across kỳ 4.

## §9 · §NÂNG-LUẬT candidates

- **§NÂNG-LUẬT-ε-1 (SOFT · Jason phán)**: Route-scoped narrow-mobile breakpoints (<480px · `@media (max-width:479px)`) recur in v2 responsive designs (ε kỳ 4 first · likely β/γ future). Consider adding `479px` to L4-SPEC of `ds-layers.css` (`@layer lp.layout` block :271-280) for future kỳ · Jason phán promote to LAW versus keep as route-scoped grandfather pattern via D382 mechanism.
- **§NÂNG-LUẬT-ε-2 (SOFT · Jason phán)**: When a shared client component gains a sibling render path (dropdown-fallback pattern), the `Ⓜ-D2 A same-selector` guard (`kt-ds-g25b`) requires wrapping the extension in a distinct @media scope even when the visibility logic already differs. Consider documenting this "extend a shared selector · always wrap in @media" pattern in `_standing/UI_LAW.md` § composition rules.
- **§NÂNG-LUẬT-ε-3 (HARD candidate · promote to LAW post-Jason-audit)**: When appending EOF CSS to a shared component's route file to preserve baseline line numbers, worker MUST verify Ⓜ-D2 A g25b compliance BEFORE `git add` — same-selector without @media scope wrapper is a landmine that costs 1 FIX round. This is a mắt-3 self-audit that generalizes across worker slots.

## §10 · Placeholders (fill post-Deploy · §NÂNG-LUẬT #20 SOFT)

- Post-merge main tip SHA: `<POST-MERGE-SHA>`
- PR number: `#<N>`
- Commit chain: `<SHA1..SHAn>`
- Deploy run URL: `<gh run view URL>`
- Outcome JSON pointer: `plans/20260918-money-grain/VERIFY/outcome-w-money-e-<sha>.json`
- Master mắt-5c re-probe JSON pointer: `plans/20260918-money-grain/VERIFY/master-6axis-w-money-e-<sha>.json`

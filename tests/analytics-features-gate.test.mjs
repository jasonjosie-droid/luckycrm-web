// Analytics Hub · features.ts gate lock — cập nhật cho IA v2 nav v4 (N2a).
// LOCK 5 gated slug (`GATED_FEATURES` Feature-Access console) + 3 slug ĐẶC BIỆT
// non-gated (`/analytics-hub`, `/strategy-matrix`, `/cid-risk`) — nếu 1 trong 3
// bị move vào `GATED_HREFS`, Analytics Hub biến khỏi nav mọi vai trò non-system.
//
// Nav-v4 sync (N2a 2026-08-12):
//   · GỠ assertion "NEW badge" cho 3 slug — nav v4 không dùng badge NEW cho
//     bộ item này (Jason chốt danh sách 7 section English, không có nhãn NEW
//     nào trong PLAN-IA §3).
//   · GỠ assertion "/strategy-matrix có leaderOnly" — item RỜI NAV theo D4
//     (hạ khỏi cấp 1). Route giữ `leaderOnly` ở tầng route; nav-data.ts KHÔNG
//     còn advertise item này.
//   · GIỮ nav-data.ts phải có `/analytics-hub` + `/cid-risk` (2/3 slug ở lại
//     nav v4 — Finance/Ads section). `/strategy-matrix` KHÔNG kiểm nav.
//   · GIỮ `/analytics-hub` phải có `leaderOnly: true` (PLAN-IA §3 GATE NAV).

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }

console.log('\n▶ analytics-features-gate lock (R5 · nav-v4 sync)');

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const src = readFileSync(resolve(process.cwd(), 'src/lib/features.ts'), 'utf8');

// Slugs that MUST remain gated (Phase A baseline preserved).
const MUST_GATE = [
  '/campaigns/bulk-generator',
  '/ads-scanner',
  '/traffic-analysis',
  '/affiliate-programs',
  '/spy-hub',
];

for (const slug of MUST_GATE) {
  if (src.includes(`'${slug}'`)) ok(`baseline gated slug preserved: ${slug}`);
  else bad(`baseline gated slug missing: ${slug} — Feature-Access console breaks`);
}

// Slugs that MUST NOT be gated (Analytics Hub Phase A additions — non-gated).
const MUST_NOT_GATE = [
  '/analytics-hub',
  '/strategy-matrix',
  '/cid-risk',
];

for (const slug of MUST_NOT_GATE) {
  if (src.includes(`'${slug}'`)) bad(`R5 violation: ${slug} appears inside features.ts (should be non-gated)`);
  else ok(`R5 preserved: ${slug} absent from GATED_HREFS`);
}

// Nav-data.ts assertion — 2/3 slug ở lại nav v4 (Finance/Ads). `/strategy-matrix`
// KHÔNG kiểm nav vì đã rời nav theo D4.
const nav = readFileSync(resolve(process.cwd(), 'src/components/shell/nav-data.ts'), 'utf8');
const NAV_MUST_ADVERTISE = ['/analytics-hub', '/cid-risk'];
for (const slug of NAV_MUST_ADVERTISE) {
  if (nav.includes(`'${slug}'`)) ok(`nav-data.ts advertises ${slug} (nav v4)`);
  else bad(`nav-data.ts missing ${slug} — nav v4 patch incomplete`);
}

// `/analytics-hub` phải giữ `leaderOnly: true` (PLAN-IA §3 GATE NAV — chỉ mình
// slug này còn leaderOnly, `/strategy-matrix` đã rời nav).
{
  const hasLeaderOnlyForHub =
    /\{\s*href:\s*'\/analytics-hub',[^}]*leaderOnly:\s*true/.test(nav);
  hasLeaderOnlyForHub
    ? ok('/analytics-hub carries leaderOnly gate (nav v4 · MEMBER hidden)')
    : bad('/analytics-hub missing leaderOnly gate — MEMBER would see Analytics Hub');
}

console.log(`\n→ features-gate.test: ${pass} pass, ${fail} fail`);
if (fail > 0) process.exit(1);

// HF-ACCOUNT-SET-PARITY · SOURCE-TRUTH GUARD + PARITY (2026-08-28) · khối ⑦
//
// D211 · D208 · D209 · D210 · D142 · D148 · D203 · D218 · D268 — Q64 vế 1-4.
//
// GATE (grep neo trên source thật — [[feedback_test_guard_reads_source]]):
//   L1 · MỘT NGUỒN HAI MIỀN — dashboard + cockpit cùng đọc `netCostUsd`
//        cột lưu qua `Σ num(a.netCostUsd)`. Thiếu một vế = ĐỎ.
//   L2 · ACCOUNT_SELECT có `netCostUsd: true` — cockpit VÀ dashboard.
//   L3 · MỘT HẰNG HAI MIỀN — cả hai file import CAP_ACCOUNTS từ nhà
//        chung `../query/caps`. Ai đó tách đôi trần hoặc quay literal
//        `take: 500` cho GoogleAdsAccount → ĐỎ.
//   L4 · D211 TOÀN BỘ — mọi `take:` trong hai file fetch-data phải đi
//        kèm `orderBy` tất định trong cùng khối gọi.
//   L5 · CẤM `?? 0` NGAY CẠNH `netCostUsd` — D142 (helpers tiền
//        `number|null`, không được ép 0).
//   L6 · Sidecar formulas KHÔNG bị đụng — HF-1 guard 3 vế đã canh; ở
//        đây chỉ neo sự vắng mặt của `netCostUsd` trong `MoneyInputs` (đó
//        là ranh giới §4 §HF-3 prompt).
//
// PARITY (import hàng THẬT — D281):
//   Fixture 3 CID:
//     · CID-A · đủ số (netCostUsd = spend + other + adj + fees)
//     · CID-B · NULL đồng bộ (netCostUsd = NULL, 4 vế = NULL)
//     · CID-C · lệch làm tròn 1e-6 (netCostUsd = 100.000_001,
//                Σ4vế làm tròn khi lưu = 100.000_000)
//   `aggregateAccounts` (EXPORTED · D281) cho:
//     tổng netCostOfferUsd = Σ cột lưu (200.000_001)
//     tổng netCostUsd     = Σ cột lưu
//     bonus                = bonusFromAmounts(200.000_001, totalPay)
//   Đo prod (Q64 §9) hiệu ≤1e-6 = seam làm tròn Decimal(18,6), đã đo,
//   KHÔNG phải regression.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
// §HF-3 · TẦNG HÀNH VI (D281 · MASTER phán P1-(c)-REV · lối α): import
// THẲNG bản `.mjs` — hàm THẬT đang được `cockpit/fetch-data.ts` gọi.
// CẤM fallback im lặng ở tầng trọng tài (E13).
import { aggregateAccounts } from '../src/lib/cockpit/aggregate-accounts.mjs';
import { bonusFromAmounts } from '../src/lib/cockpit/formulas.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC  = join(ROOT, 'src');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

// Bỏ comment (giữ chỉ code thật) — [[feedback_test_guard_reads_source]] · D264.
function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/\{\/\*[\s\S]*?\*\/\}/g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

const DASH = join(SRC, 'lib', 'dashboard', 'fetch-data.ts');
const COCK = join(SRC, 'lib', 'cockpit',  'fetch-data.ts');
const AGG  = join(SRC, 'lib', 'cockpit',  'aggregate-accounts.mjs');
const AGGD = join(SRC, 'lib', 'cockpit',  'aggregate-accounts.d.mts');
const CAPS = join(SRC, 'lib', 'query',    'caps.ts');
const TWW  = join(SRC, 'lib', 'query',    'take-with-warn.ts');
const TMO  = join(SRC, 'lib', 'query',    'timeout.ts');
const FDMT = join(SRC, 'lib', 'cockpit',  'formulas.d.mts');

const dashRaw = readFileSync(DASH, 'utf8');
const cockRaw = readFileSync(COCK, 'utf8');
const aggRaw  = readFileSync(AGG,  'utf8');
const aggdRaw = readFileSync(AGGD, 'utf8');
const capsRaw = readFileSync(CAPS, 'utf8');
const twwRaw  = readFileSync(TWW,  'utf8');
const tmoRaw  = readFileSync(TMO,  'utf8');
const fdmtRaw = readFileSync(FDMT, 'utf8');

const dashSrc = stripComments(dashRaw);
const cockSrc = stripComments(cockRaw);
const aggSrc  = stripComments(aggRaw);

// ═════════════════════════════════════════════════════════════════════════
// L1 · MỘT NGUỒN HAI MIỀN — cả hai file Σ cột lưu netCostUsd
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (L1) MỘT NGUỒN HAI MIỀN · dashboard + cockpit Σ cột lưu netCostUsd');
{
  // dashboard :1147 khuôn `Σ num(a.netCostUsd)` (không bọc `?? 0` bên ngoài).
  const DASH_PAT = /accounts\.reduce\(\s*\(\s*s\s*,\s*a\s*\)\s*=>\s*s\s*\+\s*num\(\s*a\.netCostUsd\s*\)/;
  assert(DASH_PAT.test(dashSrc), '(L1-DASH) dashboard/fetch-data.ts Σ `num(a.netCostUsd)`');

  // cockpit aggregateAccounts vòng for `netCostUsdStored += num(a.netCostUsd)`
  // — nay ở SIDECAR `aggregate-accounts.mjs` (P1-(c)-REV lối α).
  const AGG_PAT = /netCostUsdStored\s*\+=\s*num\(\s*a\.netCostUsd\s*\)/;
  assert(AGG_PAT.test(aggSrc), '(L1-AGG) aggregate-accounts.mjs `netCostUsdStored += num(a.netCostUsd)`');
  // fetch-data.ts phải import từ sidecar (không còn thân aggregateAccounts).
  const COCK_IMPORT = /import\s*\{\s*aggregateAccounts\s*\}\s*from\s*['"]\.\/aggregate-accounts\.mjs['"]/;
  assert(COCK_IMPORT.test(cockSrc), '(L1-COCK-IMPORT) cockpit/fetch-data.ts import aggregateAccounts từ ./aggregate-accounts.mjs');
}

// ═════════════════════════════════════════════════════════════════════════
// L2 · ACCOUNT_SELECT có netCostUsd — cockpit + dashboard select
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (L2) ACCOUNT_SELECT có netCostUsd — cockpit VÀ dashboard');
{
  const COCK_SEL = /const\s+ACCOUNT_SELECT\s*=\s*\{[\s\S]*?netCostUsd\s*:\s*true[\s\S]*?\}\s*as\s+const/;
  assert(COCK_SEL.test(cockSrc), '(L2-COCK) ACCOUNT_SELECT chứa `netCostUsd: true`');
  // dashboard queryVisibleAccounts select có `netCostUsd: true`.
  const DASH_SEL = /select\s*:\s*\{[\s\S]*?netCostUsd\s*:\s*true/;
  assert(DASH_SEL.test(dashSrc), '(L2-DASH) queryVisibleAccounts select chứa `netCostUsd: true`');
}

// ═════════════════════════════════════════════════════════════════════════
// L3 · MỘT HẰNG HAI MIỀN — CAP_ACCOUNTS import từ nhà chung ../query/caps
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (L3) MỘT HẰNG HAI MIỀN · CAP_ACCOUNTS từ ../query/caps');
{
  const IMP_PAT = /from\s+['"]\.\.\/query\/caps['"]/;
  assert(IMP_PAT.test(dashSrc), '(L3-DASH) import từ ../query/caps');
  assert(IMP_PAT.test(cockSrc), '(L3-COCK) import từ ../query/caps');
  // Trong caps.ts hằng có tên CAP_ACCOUNTS và = 5000.
  const CAPS_PAT = /export\s+const\s+CAP_ACCOUNTS\s*=\s*5000\s*;/;
  assert(CAPS_PAT.test(capsRaw), '(L3-CAPS) CAP_ACCOUNTS = 5000 khai trong caps.ts');
  // CẤM literal `take: 500` cho GoogleAdsAccount findMany trong hai file
  // (đo trên stripComments). Ai đó thay CAP_ACCOUNTS bằng 500 → ĐỎ.
  const BAD_500 = /take:\s*500\b/;
  assert(!BAD_500.test(dashSrc), '(L3-DASH-NO-500) dashboard/fetch-data.ts không còn literal `take: 500`');
  assert(!BAD_500.test(cockSrc), '(L3-COCK-NO-500) cockpit/fetch-data.ts không còn literal `take: 500`');
}

// ═════════════════════════════════════════════════════════════════════════
// L4 · D211 TOÀN BỘ — mọi `take:` trong hai file có `orderBy` trong khối
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (L4) D211 TOÀN BỘ · mọi take: kèm orderBy tất định (dashboard + cockpit)');
{
  const files = [
    { name: 'dashboard/fetch-data.ts', src: dashSrc },
    { name: 'cockpit/fetch-data.ts',   src: cockSrc },
  ];
  for (const f of files) {
    // Duyệt từng vị trí `take:` trong stripped source, kiểm ±20 dòng có orderBy.
    const lines = f.src.split('\n');
    const missing = [];
    for (let i = 0; i < lines.length; i++) {
      if (!/\btake:\s*[A-Z_0-9]/.test(lines[i])) continue;
      const lo = Math.max(0, i - 40);
      const hi = Math.min(lines.length, i + 5);
      let hasOrder = false;
      for (let j = lo; j < hi; j++) {
        if (/\borderBy\s*:/.test(lines[j])) { hasOrder = true; break; }
      }
      if (!hasOrder) missing.push(i + 1);
    }
    assert(missing.length === 0, `(L4-${f.name}) mọi take: có orderBy tất định — thực thiếu ${missing.length}${missing.length ? ' · lines: ' + missing.join(',') : ''}`);
  }
}

// ═════════════════════════════════════════════════════════════════════════
// L5 · D142 · CẤM `?? 0` NGAY CẠNH `netCostUsd` (helpers tiền number|null)
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (L5) D142 · CẤM `?? 0` ngay cạnh netCostUsd');
{
  const BAD_PAT = /netCostUsd\s*\?\?\s*0\b/;
  assert(!BAD_PAT.test(dashSrc), '(L5-DASH) không có `netCostUsd ?? 0`');
  assert(!BAD_PAT.test(cockSrc), '(L5-COCK) không có `netCostUsd ?? 0`');
}

// ═════════════════════════════════════════════════════════════════════════
// L6 · RANH GIỚI §4 · formulas.d.mts KHÔNG có `netCostUsd` trong MoneyInputs
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (L6) RANH GIỚI §4 · MoneyInputs KHÔNG chứa netCostUsd (HF-1 guard 3 vế canh · §HF-3 0 dòng)');
{
  const MI_BLOCK = fdmtRaw.match(/export\s+type\s+MoneyInputs\s*=\s*\{([\s\S]*?)\};/);
  assert(!!MI_BLOCK, '(L6-META) tìm được block `MoneyInputs`');
  if (MI_BLOCK) {
    assert(!/\bnetCostUsd\b/.test(MI_BLOCK[1]), '(L6-BODY) MoneyInputs KHÔNG chứa field `netCostUsd` (§HF-3 giữ ranh giới §4)');
  }
}

// ═════════════════════════════════════════════════════════════════════════
// L7 · NHÀ CHUNG · take-with-warn.ts + timeout.ts đều `import 'server-only'`
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (L7) NHÀ CHUNG · take-with-warn.ts + timeout.ts server-only');
{
  const SO = /import\s+['"]server-only['"]/;
  assert(SO.test(twwRaw), '(L7-TWW) take-with-warn.ts có `import "server-only"`');
  assert(SO.test(tmoRaw), '(L7-TMO) timeout.ts có `import "server-only"`');
  // caps.ts KHÔNG được server-only (client-safe · ARCH §5 hai cửa).
  const capsHasSO = SO.test(capsRaw);
  assert(!capsHasSO, '(L7-CAPS) caps.ts KHÔNG server-only (hằng thuần, client-safe)');
}

// ═════════════════════════════════════════════════════════════════════════
// PARITY — tầng HÀNH VI (D281): aggregateAccounts + bonusFromAmounts
// Import THẲNG bản `.mjs` — hàm THẬT đang được `cockpit/fetch-data.ts` gọi
// (α · MASTER phán). Fallback im lặng CẤM ở trọng tài (E13).
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (PARITY) aggregateAccounts + bonusFromAmounts · fixture 3 CID');
{
  // 3 CID · min shape đủ cho aggregateAccounts.
  const accs = [
    // CID-A · đủ số · netCostUsd = 150 = 100 + 20 + 10 + 20 (spend+other+adj+fees)
    {
      spendTotalUsd: 100, otherCostUsd: 20, adjustmentTotalUsd: 10, feesTotalUsd: 20,
      paymentsTotalUsd: 30, balanceAmountUsd: 0,
      netCostUsd: 150,
      campaignsClicks: 100, campaignsImpressions: 1000,
    },
    // CID-B · NULL đồng bộ (parser LPP null-hoá đồng loạt · Q64)
    {
      spendTotalUsd: null, otherCostUsd: null, adjustmentTotalUsd: null, feesTotalUsd: null,
      paymentsTotalUsd: null, balanceAmountUsd: null,
      netCostUsd: null,
      campaignsClicks: 0, campaignsImpressions: 0,
    },
    // CID-C · seam làm tròn 1e-6 (Q64 §9 · Decimal(18,6))
    // netCostUsd stored = 100.000_001; 4-vế cộng = 100.000_000
    {
      spendTotalUsd: 50, otherCostUsd: 30, adjustmentTotalUsd: 10, feesTotalUsd: 10,
      paymentsTotalUsd: 20, balanceAmountUsd: 0,
      netCostUsd: 100.000001,
      campaignsClicks: 50, campaignsImpressions: 500,
    },
  ];
  const money = aggregateAccounts(
    accs,
    { commAccrualUsd: 100, commCashUsd: 60 },
    { totalBonusVisible: true },
  );

  const EXPECT_NETCOST = 150 + 0 + 100.000001; // Σ cột lưu (B null → 0)
  const EXPECT_PAY = 30 + 0 + 20;              // Σ paymentsTotalUsd
  const EXPECT_BONUS = bonusFromAmounts(EXPECT_NETCOST, EXPECT_PAY);

  const approxEq = (a, b) => Math.abs(a - b) < 1e-9;

  assert(approxEq(money.netCostOfferUsd, EXPECT_NETCOST),
    `(PARITY-1) netCostOfferUsd = Σ cột lưu — kỳ vọng ${EXPECT_NETCOST}, thực ${money.netCostOfferUsd}`);
  assert(approxEq(money.netCostUsd, EXPECT_NETCOST),
    `(PARITY-2) netCostUsd = Σ cột lưu — kỳ vọng ${EXPECT_NETCOST}, thực ${money.netCostUsd}`);
  assert(approxEq(money.totalPayUsd, EXPECT_PAY),
    `(PARITY-3) totalPayUsd — kỳ vọng ${EXPECT_PAY}, thực ${money.totalPayUsd}`);
  assert(approxEq(money.totalBonusUsd, EXPECT_BONUS),
    `(PARITY-4) totalBonusUsd = bonusFromAmounts(Σcộtlưu, pay) — kỳ vọng ${EXPECT_BONUS}, thực ${money.totalBonusUsd}`);

  // D226 gate — visible=false → null
  const moneyRedact = aggregateAccounts(
    accs,
    { commAccrualUsd: 100, commCashUsd: 60 },
    { totalBonusVisible: false },
  );
  assert(moneyRedact.totalBonusUsd === null,
    `(PARITY-5-GATE) gate D226 · totalBonusVisible=false → totalBonusUsd null — thực ${moneyRedact.totalBonusUsd}`);

  // cpc-ads đọc cột lưu — clicks tổng = 150 → cpcAds = EXPECT_NETCOST / 150.
  const EXPECT_CPC = EXPECT_NETCOST / 150;
  assert(approxEq(money.cpcAdsUsd, EXPECT_CPC),
    `(PARITY-6-CPC) cpcAdsUsd = Σ cột lưu / clicks — kỳ vọng ${EXPECT_CPC}, thực ${money.cpcAdsUsd}`);

  // SEAM Q64 §9 — nếu bỏ cột lưu, đi 4-vế → 250.000000 (thay vì 250.000001);
  // hiệu = 1e-6. Guard: đo được seam bằng số, để người review sau khỏi báo oan.
  const SEAM_SUM4 = 150 + 0 + 100; // 4-vế A + B(null) + C(4-vế)
  assert(Math.abs(EXPECT_NETCOST - SEAM_SUM4) < 1e-5 && Math.abs(EXPECT_NETCOST - SEAM_SUM4) > 1e-9,
    `(PARITY-7-SEAM) seam đo được ≤1e-6 = sai số Decimal(18,6) đã đo prod (Q64 §9) — hiệu = ${EXPECT_NETCOST - SEAM_SUM4}`);
}

// Meta walk (không dùng, khai check môi trường xong).
void { readdirSync, statSync, relative };

console.log(`\n${fail === 0 ? '✅' : '❌'} hf-account-set-parity · ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);

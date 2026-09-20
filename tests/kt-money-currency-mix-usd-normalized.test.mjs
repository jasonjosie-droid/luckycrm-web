// K-MONEY-GRAIN kỳ 4 · M7 · γ · USD-normalized rollup on profile.stats.
// amountToUsd exported from treasury/service.ts (Option A · zero non-treasury
// callers pre-γ · widened via `export` keyword only). Profile GET aggregates
// CommissionEntry.grossAmount → USD via amountToUsd; null (unconvertible) rows
// are counted separately in `unconvertibleCount` and EXCLUDED from sums per
// D142 · CẤM `?? 0` / `|| 0` at the call site.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let pass = 0, fail = 0;
const ok = (m) => { console.log(`  ✓ ${m}`); pass++; };
const bad = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };
const has = (s, needle, m) => (typeof needle === 'string' ? s.includes(needle) : needle.test(s)) ? ok(m) : bad(`${m} — missing ${needle}`);
const not = (s, needle, m) => !(typeof needle === 'string' ? s.includes(needle) : needle.test(s)) ? ok(m) : bad(`${m} — unexpected ${needle}`);
const READ = (p) => readFileSync(resolve(process.cwd(), p), 'utf8');

console.log('K-MONEY-GRAIN kỳ 4 M7 · currency-mix USD-normalized rollup');

console.log('\n(a) amountToUsd exported from treasury/service.ts (Option A)');
{
  const src = READ('src/lib/treasury/service.ts');
  has(src, 'export function amountToUsd', 'amountToUsd carries export keyword');
  has(src, 'number | null', 'signature returns number | null (D142)');
  has(src, "if (!rateUsd || rateUsd === 0) return null", 'null path when rate missing');
  has(src, "'USD'", 'USD passthrough branch preserved');
}

console.log('\n(b) profile GET imports + uses amountToUsd');
{
  const src = READ('src/app/api/affiliate-profiles/[id]/route.ts');
  has(src, "import { amountToUsd } from '@/lib/treasury/service'", 'imports amountToUsd from treasury service');
  has(src, 'K-MONEY-GRAIN kỳ 4 M7', 'route block cites M7 kỳ 4');
  has(src, 'D142', 'cites D142 (null-preserving semantics)');
  has(src, 'commRows', 'per-row fetch (commRows) added to Promise.all');
  has(src, 'saleRateVnd: true', 'select includes saleRateVnd for USD conversion');
  has(src, 'currency: true', 'select includes currency');
  has(src, 'grossAmount: true', 'select includes grossAmount');
}

console.log('\n(c) Rollup accumulators (D142 semantics)');
{
  const src = READ('src/app/api/affiliate-profiles/[id]/route.ts');
  has(src, 'let totalCommissionUsd = 0', 'accumulator totalCommissionUsd');
  has(src, 'let commissionReceivedUsd = 0', 'accumulator commissionReceivedUsd');
  has(src, 'let commissionPendingUsd = 0', 'accumulator commissionPendingUsd');
  has(src, 'let unconvertibleCount = 0', 'accumulator unconvertibleCount');
  has(src, 'const usd = amountToUsd(amount, r.currency, rate)', 'call passes amount + currency + rate');
  has(src, 'if (usd == null)', 'null branch checks unconvertible');
  has(src, 'unconvertibleCount++', 'unconvertible increments counter');
  has(src, 'continue', 'unconvertible SKIPS the sum');
}

console.log('\n(d) Guard · never fabricate zero at call site (D142 HARD)');
{
  const src = READ('src/app/api/affiliate-profiles/[id]/route.ts');
  // The M7 block MUST NOT coalesce amountToUsd output — only the LEGACY sums
  // (grossAmount aggregate) may use `?? 0` because the Prisma aggregate itself
  // returns null. Grep the M7 section for the anti-pattern signatures.
  not(src, 'amountToUsd(amount, r.currency, rate) ?? 0', 'no `amountToUsd(...) ?? 0`');
  not(src, 'amountToUsd(amount, r.currency, rate) || 0', 'no `amountToUsd(...) || 0`');
  // Positive assertion: existing legacy paths keep ?? 0 for _sum aggregates.
  has(src, "totalCommission._sum?.grossAmount ?? 0", 'legacy grossAmount aggregate keeps ?? 0 (aggregate null shape)');
}

console.log('\n(e) Stats surface (backward-compat + M7 additions)');
{
  const src = READ('src/app/api/affiliate-profiles/[id]/route.ts');
  // Legacy fields preserved for backward compat (deferral entry in ship §Debt).
  has(src, 'totalCommission: Number(totalCommission._sum', 'legacy totalCommission field preserved');
  has(src, 'commissionReceived: Number(receivedSum._sum', 'legacy commissionReceived preserved');
  has(src, 'commissionPending: Number(pendingSum._sum', 'legacy commissionPending preserved');
  // M7 additive.
  has(src, 'totalCommissionUsd,', 'stats.totalCommissionUsd exposed');
  has(src, 'commissionReceivedUsd,', 'stats.commissionReceivedUsd exposed');
  has(src, 'commissionPendingUsd,', 'stats.commissionPendingUsd exposed');
  has(src, 'unconvertibleCount,', 'stats.unconvertibleCount exposed');
}

console.log('\n(f) soldAt discriminator parity with legacy stats');
{
  const src = READ('src/app/api/affiliate-profiles/[id]/route.ts');
  // Legacy commission split uses soldAt not-null / null. M7 sums must mirror
  // the same discriminator so β Overview KPI shows consistent semantics.
  has(src, 'if (r.soldAt != null) commissionReceivedUsd += usd', 'received sum uses soldAt discriminator');
  has(src, 'else commissionPendingUsd += usd', 'pending sum takes the else branch (soldAt null)');
}

console.log(`\n${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);

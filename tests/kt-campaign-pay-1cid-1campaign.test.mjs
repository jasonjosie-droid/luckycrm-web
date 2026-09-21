// K-CAMPAIGN-PAY (kỳ 5 · D452) · source-truth test for the pure per-campaign
// Total Pay/Bonus resolver. Tests the real helper (not mocks-of-mocks) so a
// regression turns this red (D177). Runs under `node scripts/run-tests.mjs`.
//
// Invariants proven:
//   · real number ONLY on a CID's sole ENABLED campaign (D452)
//   · 🟥 NEVER pro-rate a CID's payment across campaigns (D405)
//   · ENABLED-only counting — PAUSED/REMOVED never count as a 2nd campaign
//   · negative bonus → '—' at the call-site, never clamped in the fn (D217/D218)
//   · 🟥 null ≠ 0 (D142 · X-13): un-synced CID → '—', synced 0 → real $0
//   · Total Bonus reuses bonusFromAmounts (one source · ARCH §7 · no 2nd copy)

import {
  isEnabledStatus,
  countEnabledByAccount,
  resolveCampaignPay,
  resolveCampaignPayByCampaign,
  bonusIsDash,
} from '../src/lib/campaign-pay/resolve.mjs';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function eq(actual, expected, msg) {
  if (actual === expected) ok(`${msg} → ${JSON.stringify(actual)}`);
  else bad(`${msg} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
function pair(r, pay, bonus, msg) {
  eq(r.totalPayUsd, pay, `${msg} · totalPayUsd`);
  eq(r.totalBonusUsd, bonus, `${msg} · totalBonusUsd`);
}

console.log('kt-campaign-pay-1cid-1campaign');

// ── isEnabledStatus · case-insensitive, matches Google 'ENABLED' literal ─────
eq(isEnabledStatus('ENABLED'), true,  'isEnabledStatus ENABLED');
eq(isEnabledStatus('enabled'), true,  'isEnabledStatus enabled (case-insensitive)');
eq(isEnabledStatus('PAUSED'),  false, 'isEnabledStatus PAUSED');
eq(isEnabledStatus('REMOVED'), false, 'isEnabledStatus REMOVED');
eq(isEnabledStatus(null),      false, 'isEnabledStatus null');
eq(isEnabledStatus(''),        false, 'isEnabledStatus empty');

// ── countEnabledByAccount · only ENABLED counts, grouped by account ──────────
{
  const counts = countEnabledByAccount([
    { accountId: 1, status: 'ENABLED' },
    { accountId: 1, status: 'PAUSED' },
    { accountId: 2, status: 'ENABLED' },
    { accountId: 2, status: 'ENABLED' },
    { accountId: 3, status: 'REMOVED' },
  ]);
  eq(counts.get(1), 1, 'count acct1 (1 ENABLED + 1 PAUSED)');
  eq(counts.get(2), 2, 'count acct2 (2 ENABLED)');
  eq(counts.get(3), undefined, 'count acct3 (0 ENABLED → absent)');
}

// ── C1 · sole ENABLED campaign resolves the CID's real number ────────────────
pair(
  resolveCampaignPay({ status: 'ENABLED', enabledCountForAccount: 1, netCostUsd: 100, paymentsTotalUsd: 60 }),
  60, 40, 'C1 sole ENABLED (netCost 100, pay 60)',
);

// ── C2 · 🟥 NEVER pro-rata: CID with 2 ENABLED → BOTH null (not 30/30, 50/50) ─
{
  const map = resolveCampaignPayByCampaign({
    campaigns: [
      { id: 1, accountId: 1, status: 'ENABLED' },
      { id: 2, accountId: 1, status: 'ENABLED' },
    ],
    moneyByAccount: new Map([[1, { netCostUsd: 100, paymentsTotalUsd: 60 }]]),
  });
  pair(map.get(1), null, null, 'C2 pro-rata guard · campaign 1 of 2 ENABLED');
  pair(map.get(2), null, null, 'C2 pro-rata guard · campaign 2 of 2 ENABLED');
}

// ── C3 · ENABLED-only: 1 ENABLED + 1 PAUSED → ENABLED real, PAUSED null ──────
{
  const map = resolveCampaignPayByCampaign({
    campaigns: [
      { id: 10, accountId: 2, status: 'ENABLED' },
      { id: 11, accountId: 2, status: 'PAUSED' },
    ],
    moneyByAccount: new Map([[2, { netCostUsd: 200, paymentsTotalUsd: 80 }]]),
  });
  pair(map.get(10), 80, 120, 'C3 ENABLED-only · ENABLED row (PAUSED not a 2nd)');
  pair(map.get(11), null, null, 'C3 ENABLED-only · PAUSED row');
}

// ── C4 · negative bonus → '—' at call-site, pay still shown, fn not clamped ──
{
  const r = resolveCampaignPay({ status: 'ENABLED', enabledCountForAccount: 1, netCostUsd: 60, paymentsTotalUsd: 100 });
  eq(r.totalPayUsd, 100, 'C4 negative-bonus · totalPayUsd still real');
  eq(r.totalBonusUsd, -40, 'C4 negative-bonus · fn returns raw −40 (no clamp · D217)');
  eq(bonusIsDash(r.totalBonusUsd), true, 'C4 negative-bonus · render rule dashes it');
}

// ── C6 · 🟥 null ≠ 0: un-synced CID → null (renders '—', NOT $0.00) ──────────
{
  const rp = resolveCampaignPay({ status: 'ENABLED', enabledCountForAccount: 1, netCostUsd: 100, paymentsTotalUsd: null });
  pair(rp, null, null, 'C6 null pay · un-synced CID stays —');
  const rn = resolveCampaignPay({ status: 'ENABLED', enabledCountForAccount: 1, netCostUsd: null, paymentsTotalUsd: 60 });
  eq(rn.totalPayUsd, 60, 'C6 null netCost · pay still real');
  eq(rn.totalBonusUsd, null, 'C6 null netCost · bonus can’t be computed → null');
}

// ── C7 · synced 0 is a REAL "$0" (distinct from null) ────────────────────────
{
  const r = resolveCampaignPay({ status: 'ENABLED', enabledCountForAccount: 1, netCostUsd: 0, paymentsTotalUsd: 0 });
  pair(r, 0, 0, 'C7 synced zero · real $0 (not null)');
  eq(bonusIsDash(0), false, 'C7 bonusIsDash(0) is false → renders $0.00');
}

// ── bonusIsDash edge table ───────────────────────────────────────────────────
eq(bonusIsDash(null), true,  'bonusIsDash null');
eq(bonusIsDash(-0.01), true, 'bonusIsDash negative');
eq(bonusIsDash(0), false,    'bonusIsDash zero');
eq(bonusIsDash(50), false,   'bonusIsDash positive');

// ── missing account entry → treated as un-synced (null), never 0 (D142) ──────
{
  const map = resolveCampaignPayByCampaign({
    campaigns: [{ id: 99, accountId: 7, status: 'ENABLED' }],
    moneyByAccount: new Map(),
  });
  pair(map.get(99), null, null, 'missing account money → — (not 0)');
}

// ── C5 · reuse proof: resolver imports bonusFromAmounts, no 2nd copy of −  ────
{
  const src = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'lib', 'campaign-pay', 'resolve.mjs'),
    'utf8',
  );
  eq(
    /import\s*\{\s*bonusFromAmounts\s*\}\s*from\s*'\.\.\/cockpit\/formulas\.mjs'/.test(src),
    true,
    'C5 reuse · imports bonusFromAmounts from formulas.mjs',
  );
  // strip comments before scanning for a hand-written subtraction (no 2nd copy).
  const code = src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((l) => l.replace(/\/\/.*$/, ''))
    .join('\n');
  eq(
    /netCostUsd\s*-\s*paymentsTotalUsd/.test(code),
    false,
    'C5 reuse · no inline `netCostUsd - paymentsTotalUsd` (single source)',
  );
}

console.log('');
console.log(`  ${pass} pass / ${fail} fail`);

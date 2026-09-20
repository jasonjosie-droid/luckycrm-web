// K-MONEY-HF-δ · CashflowTab defensive refund enrichment · digest 2629681893 hotfix.
// Verifies split: base findMany drops refund fields · fetchRefundEnrichment $queryRaw
// runs separately + try/catch on column-missing errors.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(
  join(__dirname, '..', 'src/app/(dash)/affiliate-offers/[id]/_components/CashflowTab.tsx'),
  'utf8',
);

test('base findMany select does NOT include refund fields (defensive · avoids prod DB column-missing crash)', () => {
  // The base findMany select block: refund fields must NOT appear inside the
  // select object. They are fetched via $queryRaw enrichment instead.
  const findManyMatch = src.match(/prisma\.campaignTopup\.findMany\(\{[\s\S]*?orderBy: \{ date: 'desc' \}/);
  assert.ok(findManyMatch, 'findMany block located');
  const block = findManyMatch[0];
  assert.doesNotMatch(block, /^\s*refundAmount: true/m);
  assert.doesNotMatch(block, /^\s*refundToAccountId: true/m);
  assert.doesNotMatch(block, /^\s*refundedAt: true/m);
});

test('fetchRefundEnrichment helper minted · $queryRaw + try/catch guard', () => {
  assert.match(src, /async function fetchRefundEnrichment\(topupIds: number\[\]\): Promise<Map<number, RefundRow>>/);
  assert.match(src, /prisma\.\$queryRaw<RefundRow\[\]>/);
  assert.match(src, /try \{[\s\S]*?\$queryRaw[\s\S]*?\} catch \(err\) \{[\s\S]*?\}/);
});

test('render: refundAmountNative reads from refundRow (enrichment map) · null-safe · Number-coerced', () => {
  assert.match(src, /const refundRow = refundByTopupId\.get\(t\.id\);/);
  assert.match(src, /const refundAmountRaw = refundRow\?\.refundAmount \?\? null;/);
  assert.match(
    src,
    /refundAmountNative =\s+refundAmountRaw != null\s+\? fmtMoney\(Number\(refundAmountRaw\), t\.currency\)\s+: null;/,
  );
});

test('render: refundToSlug reads from refundRow (enrichment map) · null-safe', () => {
  assert.match(src, /const refundToSlug = refundRow\?\.refundToAccountId \?\? null;/);
});

test('column-missing swallow branch present · dev-mode console.warn hint', () => {
  assert.match(src, /if \(process\.env\.NODE_ENV !== 'production'\)/);
  assert.match(src, /console\.warn\('\[CashflowTab\] refund enrichment failed:'/);
});

test('empty topupIds short-circuit · avoids empty-IN SQL error', () => {
  assert.match(src, /if \(topupIds\.length === 0\) return map;/);
});

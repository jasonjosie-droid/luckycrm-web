// K-MONEY-GRAIN kỳ 4 · δ · ε kỳ 2 CashflowTab.tsx refund column render source-truth.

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

test('CashflowTab · refund enrichment via defensive $queryRaw (HF-δ · digest 2629681893 · prod DB column-missing tolerant)', () => {
  assert.match(src, /fetchRefundEnrichment/);
  assert.match(src, /prisma\.\$queryRaw<RefundRow\[\]>/);
});

test('CashflowTab · imports formatRefundLabel from @/lib/topup/refund.mjs', () => {
  assert.match(src, /import \{ formatRefundLabel \} from '@\/lib\/topup\/refund\.mjs'/);
});

test('CashflowTab · Native refund amount rendered via fmtMoney(Number(refundAmountRaw), t.currency) · else `—`', () => {
  assert.match(src, /const refundAmountRaw = refundRow\?\.refundAmount \?\? null;/);
  assert.match(
    src,
    /refundAmountNative =\s+refundAmountRaw != null\s+\? fmtMoney\(Number\(refundAmountRaw\), t\.currency\)/,
  );
});

test('CashflowTab · slug label rendered when refundToAccountId present · legacy destinationAccount fallback preserved', () => {
  assert.match(src, /refundToLabel = refundToSlug \? formatRefundLabel\(refundToSlug, 'vi'\)/);
  assert.match(src, /legacyDest = isRefunded && !refundToSlug/);
  assert.match(src, /aod-pill--refund-to/);
});

test('CashflowTab · empty state preserves thead (colspan=10)', () => {
  assert.match(src, /colSpan=\{10\}/);
});

test('CashflowTab · refund columns (Refund Amount + Refund To + Refund Status) preserved in thead', () => {
  assert.match(src, /Refund Amount/);
  assert.match(src, /Refund To/);
  assert.match(src, /Refund Status/);
});

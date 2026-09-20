// K-MONEY-GRAIN kỳ 4 · δ · POST /api/topup/[id]/refund writer · static source-truth
// + helper unit tests.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  REFUND_TARGETS,
  isValidRefundTarget,
  formatRefundLabel,
} from '../src/lib/topup/refund.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const route = read('src/app/api/topup/[id]/refund/route.ts');
const schema = read('prisma/schema.prisma');

test('refund helper · slug set + validator + VI/EN labels', () => {
  assert.deepEqual([...REFUND_TARGETS], ['VCC', 'Invoice', 'agency']);
  assert.equal(isValidRefundTarget('VCC'), true);
  assert.equal(isValidRefundTarget('random'), false);
  assert.equal(formatRefundLabel('Invoice', 'vi'), 'Hóa đơn');
  assert.equal(formatRefundLabel('agency', 'en'), 'Agency');
  assert.equal(formatRefundLabel(null), '—');
});

test('schema · CampaignTopup carries refundAmount + refundToAccountId + refundedAt (D407)', () => {
  assert.match(schema, /refundAmount\s+Decimal\?\s+@db\.Decimal\(18,\s*6\)/);
  assert.match(schema, /refundToAccountId\s+String\?/);
  assert.match(schema, /refundedAt\s+DateTime\?/);
  // No refundReason (dropped per Master 9 correction · not in D407 AFFECTS)
  assert.doesNotMatch(schema, /refundReason/);
});

test('writer route · POST + Founder+ gate + manual body validation + workspace scope + status update', () => {
  assert.match(route, /export async function POST/);
  assert.match(route, /checkApiRole\('FOUNDER'\)/);
  assert.match(route, /amount must be positive number/);
  assert.match(route, /isValidRefundTarget\(refundToAccountId\)/);
  assert.match(route, /scopeWorkspaceId/);
  assert.match(route, /status: 'REFUNDED'/);
});

test('writer route · 400 on invalid id + already-refunded + zod fail · 404 on not-found', () => {
  assert.match(route, /'invalid topup id'/);
  assert.match(route, /'already refunded'/);
  assert.match(route, /'topup not found'/);
});

test('writer route · emits TOPUP.REFUND_RECORDED audit with D442 structured meta {before, after, delta[]}', () => {
  assert.match(route, /action: 'TOPUP\.REFUND_RECORDED'/);
  assert.match(route, /before: \{/);
  assert.match(route, /after: \{/);
  assert.match(route, /delta: \[/);
});

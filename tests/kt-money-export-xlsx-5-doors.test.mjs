// K-MONEY-GRAIN kỳ 4 · M1 · γ · source-truth guards for the 5-door XLSX
// conversion (accounts · alerts · audit-log · campaigns · employees).
// Asserts each endpoint imports the shared workbook helper, preserves its
// per-endpoint role gate + workspace scope, and stamps `format: 'xlsx'` on
// its audit meta so the classifier keeps the CSV/XLSX distinction.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let pass = 0, fail = 0;
const ok = (m) => { console.log(`  ✓ ${m}`); pass++; };
const bad = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };
const has = (s, needle, m) => (typeof needle === 'string' ? s.includes(needle) : needle.test(s)) ? ok(m) : bad(`${m} — missing ${needle}`);
const not = (s, needle, m) => !(typeof needle === 'string' ? s.includes(needle) : needle.test(s)) ? ok(m) : bad(`${m} — unexpected ${needle}`);
const READ = (p) => readFileSync(resolve(process.cwd(), p), 'utf8');

console.log('K-MONEY-GRAIN kỳ 4 M1 · XLSX 5-door source-truth guards');

console.log('\n(helper) src/lib/export/xlsx-workbook.mjs + .d.mts sidecar');
{
  const runtime = READ('src/lib/export/xlsx-workbook.mjs');
  const sidecar = READ('src/lib/export/xlsx-workbook.d.mts');
  has(runtime, "import 'server-only'", 'runtime declares server-only boundary (D275)');
  has(runtime, "import * as XLSX from 'xlsx'", 'imports xlsx package');
  has(runtime, 'export function buildWorkbook', 'exports buildWorkbook');
  has(runtime, 'export function xlsxResponse', 'exports xlsxResponse');
  has(runtime, 'aoa_to_sheet', 'builds sheet via aoa_to_sheet');
  has(runtime, "type: 'buffer'", 'XLSX.write returns Buffer for Response body');
  has(runtime, 'openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Type is XLSX MIME');
  has(runtime, 'Content-Disposition', 'sets Content-Disposition attachment header');
  has(sidecar, 'export type WorkbookColumn<T>', 'sidecar exports WorkbookColumn generic');
  has(sidecar, 'export declare function buildWorkbook', 'sidecar declares buildWorkbook');
  has(sidecar, 'export declare function xlsxResponse', 'sidecar declares xlsxResponse');
}

const ENDPOINTS = [
  { slug: 'accounts',  file: 'src/app/api/export/accounts/route.ts',  action: 'EXPORT.ACCOUNTS',  sheetName: 'Accounts',  gates: ['requireSession', "checkFounderPowerApi('export.bulk')", 'visibleAccountsFilter'] },
  { slug: 'alerts',    file: 'src/app/api/export/alerts/route.ts',    action: 'EXPORT.ALERTS',    sheetName: 'Alerts',    gates: ['requireSession', "checkFounderPowerApi('export.bulk')", 'visibleCidList'] },
  { slug: 'audit-log', file: 'src/app/api/export/audit-log/route.ts', action: 'EXPORT.AUDIT',     sheetName: 'Audit log', gates: ['checkElevatedApi'] },
  { slug: 'campaigns', file: 'src/app/api/export/campaigns/route.ts', action: 'EXPORT.CAMPAIGNS', sheetName: 'Campaigns', gates: ['requireSession', "checkFounderPowerApi('export.bulk')", 'visibleAccountsFilter'] },
  { slug: 'employees', file: 'src/app/api/export/employees/route.ts', action: 'EXPORT.EMPLOYEES', sheetName: 'Employees', gates: ["checkApiRole('LEADER')", "checkFounderPowerApi('export.bulk')", 'visibleEmployeesFilter'] },
];

for (const ep of ENDPOINTS) {
  console.log(`\n(${ep.slug}) ${ep.file}`);
  const src = READ(ep.file);
  has(src, "from '@/lib/export/xlsx-workbook.mjs'", 'imports shared xlsx-workbook helper');
  has(src, 'buildWorkbook', 'calls buildWorkbook');
  has(src, 'xlsxResponse', 'returns xlsxResponse');
  has(src, 'WorkbookColumn', 'declares COLUMNS as WorkbookColumn<Row>[]');
  has(src, `xlsxResponse('${ep.slug}'`, `filename stem preserved (${ep.slug})`);
  has(src, `buildWorkbook(`, 'buildWorkbook invoked with rows');
  has(src, `'${ep.sheetName}'`, `sheet name is '${ep.sheetName}'`);
  has(src, `action: '${ep.action}'`, `audit action preserved (${ep.action})`);
  has(src, "format: 'xlsx'", 'audit meta tags format:xlsx (D442 dual-accept ready)');
  not(src, 'csvResponse', 'no lingering csvResponse import/call');
  not(src, 'buildCsv', 'no lingering buildCsv import/call');
  not(src, 'CsvColumn', 'no lingering CsvColumn type reference');
  for (const g of ep.gates) has(src, g, `role/scope gate preserved (${g})`);
}

console.log('\n(consumer) UI labels updated CSV → XLSX');
{
  const accClient = READ('src/app/(dash)/accounts/AccountsTableClient.tsx');
  has(accClient, 'Export XLSX', 'AccountsTableClient renders Export XLSX label');
  not(accClient, 'Export CSV', 'AccountsTableClient no longer says Export CSV');
  const adsTab = READ('src/app/(dash)/affiliate-offers/[id]/_components/AdsTab.tsx');
  has(adsTab, 'Export XLSX', 'AdsTab keeps Export XLSX label');
  not(adsTab, 'endpoint stays CSV until', 'AdsTab stale kỳ-4-TBD comment removed');
}

console.log(`\n${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);

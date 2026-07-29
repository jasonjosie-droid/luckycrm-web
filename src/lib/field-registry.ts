// v1.0.114 (2026-07-29) — Field Registry cho LPP → LKCRM data pipeline.
//
// Mục tiêu: DECLARE mọi field từ ext account-store 1 lần, dùng chung cho:
//   1. AutoStats rendering trên /accounts/[cid]
//   2. Server sync-upsert extractor (future — currently hardcoded)
//   3. Extension debug (list field ext HAS but registry MISSING → cảnh báo)
//
// Ext v1.0.113 gửi 40 field trong account-store@0.6.0. Mỗi field ở đây có
// metadata đủ để render + inspect + promote thành typed column khi cần.
//
// Thêm field mới ext gửi:
//   1. Add row vào FIELD_REGISTRY với label + category + render
//   2. UI auto-hiện field đó ngay lần deploy tiếp
//   3. Không cần schema migration nếu field đọc từ extRaw
//
// Promote thành typed column (query-optimize):
//   1. Add typed column ở Prisma schema
//   2. Update sync-upsert to hydrate typed column từ item
//   3. Field vẫn hiện auto, chỉ query nhanh hơn

export type FieldCategory =
  | 'identity'    // name, business, country, timezone, ...
  | 'money'       // balance, threshold, spend, ...
  | 'metrics'     // clicks, CTR, CPC, ...
  | 'billing'     // card, last transaction, ...
  | 'meta'        // timestamps, IDs, codes ...
  | 'complex';    // arrays / nested objects

export type FieldRenderer =
  | 'text'        // plain string
  | 'mono'        // monospace font (IDs)
  | 'money'       // currency-formatted number
  | 'number'      // integer / decimal
  | 'percent'     // 0-100
  | 'bool'        // yes/no badge
  | 'card'        // { brand, last4 } → "Visa •••• 1234"
  | 'lastTx'      // { date, amount, type } → 3-line
  | 'ms-date'     // number milliseconds → date
  | 'iso-date'    // ISO string → date-time
  | 'period'      // { year, month } → "MM/YYYY"
  | 'chip-list'   // array of strings → chip badges
  | 'array-count' // array → "N items" + collapsible list
  | 'json';       // fallback for objects

export type FieldMeta = {
  key: string;              // exact key in extRaw
  label: string;            // human-readable label
  category: FieldCategory;
  render: FieldRenderer;
  typedColumn?: string;     // Prisma column name if promoted (else pull from extRaw)
  hidden?: boolean;         // skip on auto-render (still stored)
  hint?: string;            // tooltip
};

export const FIELD_REGISTRY: FieldMeta[] = [
  // ── Identity ────────────────────────────────────────────────
  { key: 'name',                label: 'Account name',       category: 'identity', render: 'text',  typedColumn: 'accountName' },
  { key: 'businessName',        label: 'Business',           category: 'identity', render: 'text',  typedColumn: 'businessName' },
  { key: 'country',             label: 'Country',            category: 'identity', render: 'text',  typedColumn: 'country' },
  { key: 'currency',            label: 'Currency',           category: 'identity', render: 'text',  typedColumn: 'currency' },
  { key: 'timezone',            label: 'Timezone',           category: 'identity', render: 'text',  typedColumn: 'timezone' },
  { key: 'timezoneLocalized',   label: 'Timezone (local)',   category: 'identity', render: 'text',  hint: 'Tên timezone đã localize theo browser' },
  { key: 'addressLines',        label: 'Address',            category: 'identity', render: 'chip-list' },
  { key: 'status',              label: 'Status',             category: 'identity', render: 'text' },
  { key: 'isManager',           label: 'Manager (MCC)',      category: 'identity', render: 'bool',  typedColumn: 'isManager' },
  { key: 'euid',                label: 'Google user ID',     category: 'identity', render: 'mono',  hint: 'Google numeric user ID, dùng link gmail identity' },
  { key: 'customerIdInternal',  label: 'Internal CID',       category: 'identity', render: 'mono',  hint: 'Google internal customer_id (khác với CID hiển thị)' },
  { key: 'cidRaw',              label: 'CID raw',            category: 'identity', render: 'mono',  hidden: true },
  { key: 'cid',                 label: 'CID',                category: 'identity', render: 'mono',  hidden: true },

  // ── Money ───────────────────────────────────────────────────
  { key: 'balance',             label: 'Balance',            category: 'money',    render: 'money', typedColumn: 'balanceAmount' },
  { key: 'threshold',           label: 'Threshold',          category: 'money',    render: 'money', typedColumn: 'paymentThresholdAmount', hint: 'Ngưỡng thanh toán tự động' },
  { key: 'startingBalance',     label: 'Starting balance',   category: 'money',    render: 'money', typedColumn: 'startingBalance',        hint: 'Số dư đầu kỳ' },
  { key: 'spendTotal',          label: 'Period spend',       category: 'money',    render: 'money', typedColumn: 'spendTotal',             hint: 'Spend trong kỳ (transactions)' },
  { key: 'netCost',             label: 'Net cost',           category: 'money',    render: 'money', typedColumn: 'currentMonthNetCost',    hint: 'spend + adjustments + fees' },
  { key: 'adjustmentTotal',     label: 'Adjustments',        category: 'money',    render: 'money', typedColumn: 'adjustmentTotal' },
  { key: 'feesTotal',           label: 'Fees',               category: 'money',    render: 'money', typedColumn: 'feesTotal' },
  { key: 'paymentsTotal',       label: 'Payments total',     category: 'money',    render: 'money', typedColumn: 'paymentsTotal' },
  { key: 'adCost',              label: 'Ad spend (overview)',category: 'money',    render: 'money', typedColumn: 'campaignsCost',          hint: 'Cost từ overview stats — DIFFERENT semantic với period spendTotal' },
  { key: 'monthlBalance',       label: 'Monthly balance',    category: 'money',    render: 'money', hint: 'Legacy field từ account-store cache cũ (typo trong ext version trước). Sẽ biến mất khi cache refresh.' },

  // ── Metrics ─────────────────────────────────────────────────
  { key: 'clicks',              label: 'Clicks',             category: 'metrics',  render: 'number', typedColumn: 'campaignsClicks' },
  { key: 'impressions',         label: 'Impressions',        category: 'metrics',  render: 'number', typedColumn: 'campaignsImpressions' },
  { key: 'ctr',                 label: 'CTR',                category: 'metrics',  render: 'percent',typedColumn: 'campaignsCtr' },
  { key: 'cpc',                 label: 'CPC',                category: 'metrics',  render: 'money',  typedColumn: 'campaignsAvgCpc' },
  { key: 'alertsTotal',         label: 'Alerts count',       category: 'metrics',  render: 'number', typedColumn: 'alertsTotal' },

  // ── Billing ─────────────────────────────────────────────────
  { key: 'card',                label: 'Card',               category: 'billing',  render: 'card',   hint: '{ brand, last4 }' },
  { key: 'lastTx',              label: 'Last transaction',   category: 'billing',  render: 'lastTx', hint: '{ date, amount, type }' },

  // ── Meta / timestamps ──────────────────────────────────────
  { key: 'createdMs',           label: 'Account created',    category: 'meta',     render: 'ms-date',typedColumn: 'createdMs' },
  { key: 'detailAt',            label: 'Detail fetched',     category: 'meta',     render: 'iso-date' },
  { key: 'alertsAt',            label: 'Alerts fetched',     category: 'meta',     render: 'iso-date' },
  { key: 'period',              label: 'Period',             category: 'meta',     render: 'period' },
  { key: 'primaryAccountType',  label: 'Account type code',  category: 'meta',     render: 'number', typedColumn: 'primaryAccountType' },
  { key: 'statusCode',          label: 'Status code',        category: 'meta',     render: 'number', hint: 'Raw enum (1=Active,2=Deactive,5=Setup)' },

  // ── Complex ─────────────────────────────────────────────────
  { key: 'campaigns',           label: 'Campaigns list',     category: 'complex',  render: 'array-count', hint: 'List [{id, name, cost}] từ transactions' },
  { key: 'transactions',        label: 'Transactions',       category: 'complex',  render: 'array-count' },
  { key: 'topAds',              label: 'Top ads',            category: 'complex',  render: 'array-count' },
  { key: 'uniqueDomains',       label: 'Unique domains',     category: 'complex',  render: 'chip-list' },
  { key: 'alerts',              label: 'Alert details',      category: 'complex',  render: 'array-count' },
];

export const REGISTRY_BY_KEY: Record<string, FieldMeta> = Object.fromEntries(
  FIELD_REGISTRY.map((f) => [f.key, f]),
);

export const CATEGORY_ORDER: FieldCategory[] = ['identity', 'money', 'metrics', 'billing', 'meta', 'complex'];

export const CATEGORY_LABEL: Record<FieldCategory, string> = {
  identity: '🪪 Identity',
  money:    '💰 Money',
  metrics:  '📊 Metrics',
  billing:  '💳 Billing',
  meta:     '🕒 Meta',
  complex:  '🧩 Complex',
};

// Return { known, unknown } fields present in extRaw.
// `unknown` = fields ext sent but registry doesn't describe → cần add row.
export function partitionExtRawKeys(extRaw: Record<string, unknown> | null | undefined): {
  known: FieldMeta[];
  unknown: string[];
} {
  if (!extRaw || typeof extRaw !== 'object') return { known: [], unknown: [] };
  const keys = Object.keys(extRaw);
  const known: FieldMeta[] = [];
  const unknown: string[] = [];
  for (const k of keys) {
    const meta = REGISTRY_BY_KEY[k];
    if (meta) known.push(meta);
    else unknown.push(k);
  }
  return { known, unknown };
}

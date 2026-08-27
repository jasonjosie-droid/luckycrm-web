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
  | 'money'       // currency-formatted number (uses account.currency context)
  | 'money-usd'   // billings-usd (2026-08-02) — forces USD symbol regardless of account.currency
  | 'rate'        // billings-usd (2026-08-02) — Wise mid-market rate (8-decimal precision)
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
  key: string;              // exact key in extRaw (or typed column name if serverOnly)
  label: string;            // human-readable label
  category: FieldCategory;
  render: FieldRenderer;
  typedColumn?: string;     // Prisma column name if promoted (else pull from extRaw)
  hidden?: boolean;         // skip on auto-render (still stored)
  hint?: string;            // tooltip
  // billings-usd (2026-08-02) — server-computed fields that DON'T exist in extRaw.
  // AutoStats iterates these via typed[typedColumn] instead of extRaw[key].
  serverOnly?: boolean;
  // AU3 (2026-08-02) — key of USD sibling field (in registry). When user chooses
  // currency mode = 'usd', AutoStats/AccountsTable render this native field using
  // the USD sibling's typed column value + 'USD' symbol instead of native.
  usdCounterpart?: string;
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
  // M7 (2026-08-07) — snapshot trạng thái TRƯỚC transition, ext ghi tại
  // lucky-player-ext/src/lib/account-store.js:36 khi list refresh:
  //   prevStatus: prev.status && prev.status !== a.status ? prev.status : (prev.prevStatus ?? prev.status ?? null)
  // Rotate chỉ khi status thay đổi ⇒ close-book-detector.js:34 so
  // (prev==='ACTIVE' && curr!=='ACTIVE') KHÔNG miss tick trung gian. LKCRM
  // không có typed column — chỉ đọc từ extRaw để hiện lịch sử chuyển trạng.
  { key: 'prevStatus',          label: 'Previous status',    category: 'identity', render: 'text',  hint: 'Snapshot status TRƯỚC lần transition gần nhất (ext ghi tại account-store.js:36 khi list refresh). Dùng để detect close-book (ACTIVE → non-ACTIVE) mà không miss tick trung gian.' },
  { key: 'isManager',           label: 'Manager (MCC)',      category: 'identity', render: 'bool',  typedColumn: 'isManager' },
  { key: 'euid',                label: 'Google user ID',     category: 'identity', render: 'mono',  hint: 'Google numeric user ID, dùng link gmail identity' },
  { key: 'customerIdInternal',  label: 'Internal CID',       category: 'identity', render: 'mono',  hint: 'Google internal customer_id (khác với CID hiển thị)' },
  { key: 'cidRaw',              label: 'CID raw',            category: 'identity', render: 'mono',  hidden: true },
  { key: 'cid',                 label: 'CID',                category: 'identity', render: 'mono',  hidden: true },

  // ── Money ───────────────────────────────────────────────────
  // AU3 (2026-08-02) — usdCounterpart wires native → USD sibling for currency-mode swap.
  { key: 'balance',             label: 'Balance',            category: 'money',    render: 'money', typedColumn: 'balanceAmount',          usdCounterpart: 'balanceAmountUsd' },
  { key: 'threshold',           label: 'Threshold',          category: 'money',    render: 'money', typedColumn: 'paymentThresholdAmount', hint: 'Ngưỡng thanh toán tự động' },
  { key: 'startingBalance',     label: 'Starting balance',   category: 'money',    render: 'money', typedColumn: 'startingBalance',        hint: 'Số dư đầu kỳ',                     usdCounterpart: 'startingBalanceUsd' },
  { key: 'spendTotal',          label: 'Period spend',       category: 'money',    render: 'money', typedColumn: 'spendTotal',             hint: 'Spend trong kỳ (transactions)',    usdCounterpart: 'spendTotalUsd' },
  { key: 'netCost',             label: 'Net cost',           category: 'money',    render: 'money', typedColumn: 'currentMonthNetCost',    hint: 'spend + adjustments + fees',       usdCounterpart: 'netCostUsd' },
  { key: 'adjustmentTotal',     label: 'Adjustments',        category: 'money',    render: 'money', typedColumn: 'adjustmentTotal',        usdCounterpart: 'adjustmentTotalUsd' },
  { key: 'feesTotal',           label: 'Fees',               category: 'money',    render: 'money', typedColumn: 'feesTotal',              usdCounterpart: 'feesTotalUsd' },
  { key: 'paymentsTotal',       label: 'Payments total',     category: 'money',    render: 'money', typedColumn: 'paymentsTotal',          usdCounterpart: 'paymentsTotalUsd' },
  { key: 'adCost',              label: 'Ad spend (overview)',category: 'money',    render: 'money', typedColumn: 'campaignsCost',          hint: 'Cost từ overview stats — DIFFERENT semantic với period spendTotal' },
  { key: 'monthBalance',        label: 'Monthly balance',    category: 'money',    render: 'money', hidden: true, hint: 'Legacy compute netCost - paymentsTotal từ parser transactions-details v0.6. Ext v0.7+ đã xoá field; giá trị còn lại trong storage sẽ biến mất khi cache refresh.' },
  { key: 'totalBudget',         label: 'Total daily budget', category: 'money',    render: 'money', hint: 'Tổng budget/day cross-campaigns (từ CampaignService.List SUMMARY_SCOPE)' },

  // ── billings-usd (2026-08-02) · Historical USD lock — frozen at sync time ──
  // These fields are computed server-side (sync-upsert.ts computeUsdFrozen) via
  // Wise mid-market rate. Rate + timestamp captured at ingest = immutable audit trail.
  // serverOnly=true → AutoStats reads value from typed[typedColumn], not extRaw.
  { key: 'convRateUsd',         label: 'FX rate (native → USD)', category: 'money', render: 'rate',      typedColumn: 'convRateUsd',        serverOnly: true, hint: 'Wise mid-market rate USED at sync time. Frozen — không thay đổi khi rate market change.' },
  { key: 'convRateAt',          label: 'FX rate captured at',    category: 'money', render: 'iso-date',  typedColumn: 'convRateAt',         serverOnly: true, hint: 'Timestamp lúc rate được lock. Mọi giá trị *Usd bên dưới compute tại thời điểm này.' },
  { key: 'spendTotalUsd',       label: 'Period spend (USD)',     category: 'money', render: 'money-usd', typedColumn: 'spendTotalUsd',      serverOnly: true, hint: 'spendTotal × convRateUsd. Ad spend campaigns trong kỳ, quy đổi USD frozen.' },
  { key: 'balanceAmountUsd',    label: 'Balance (USD)',          category: 'money', render: 'money-usd', typedColumn: 'balanceAmountUsd',   serverOnly: true, hint: 'balanceAmount × convRateUsd. Ending balance quy đổi USD frozen.' },
  { key: 'paymentsTotalUsd',    label: 'Payments total (USD)',   category: 'money', render: 'money-usd', typedColumn: 'paymentsTotalUsd',   serverOnly: true, hint: 'paymentsTotal × convRateUsd. Tổng customer đã pay trong kỳ, USD frozen.' },
  { key: 'netCostUsd',          label: 'Net cost (USD)',         category: 'money', render: 'money-usd', typedColumn: 'netCostUsd',         serverOnly: true, hint: '(spend + adjustments + fees) × convRateUsd. Số kỳ thực tế customer owes, USD frozen.' },
  { key: 'startingBalanceUsd',  label: 'Starting balance (USD)', category: 'money', render: 'money-usd', typedColumn: 'startingBalanceUsd', serverOnly: true, hint: 'startingBalance × convRateUsd. Số dư đầu kỳ, USD frozen.' },
  { key: 'feesTotalUsd',        label: 'Fees (USD)',             category: 'money', render: 'money-usd', typedColumn: 'feesTotalUsd',       serverOnly: true, hint: 'feesTotal × convRateUsd. Tax + regulatory + DST, USD frozen.' },
  { key: 'adjustmentTotalUsd',  label: 'Adjustments (USD)',      category: 'money', render: 'money-usd', typedColumn: 'adjustmentTotalUsd', serverOnly: true, hint: 'adjustmentTotal × convRateUsd. Refunds/promo, USD frozen.' },

  // ── Metrics ─────────────────────────────────────────────────
  { key: 'clicks',              label: 'Clicks',             category: 'metrics',  render: 'number', typedColumn: 'campaignsClicks' },
  { key: 'impressions',         label: 'Impressions',        category: 'metrics',  render: 'number', typedColumn: 'campaignsImpressions' },
  { key: 'ctr',                 label: 'CTR',                category: 'metrics',  render: 'percent',typedColumn: 'campaignsCtr' },
  { key: 'cpc',                 label: 'CPC',                category: 'metrics',  render: 'money',  typedColumn: 'campaignsAvgCpc' },
  { key: 'alertsTotal',         label: 'Alerts count',       category: 'metrics',  render: 'number', typedColumn: 'alertsTotal' },
  { key: 'alertsCritical',      label: 'Diag critical',      category: 'metrics',  render: 'number', hint: 'v1.0.131 InsightService/GetDiagnostics CRITICAL count (banner top overview: suspended / overdue)' },
  { key: 'aggAlertsTotal',      label: 'Bell notifications', category: 'metrics',  render: 'number', hint: 'v1.0.120 AggregateNotificationService total (bell icon full list)' },
  { key: 'aggAlertsCritical',   label: 'Critical alerts',    category: 'metrics',  render: 'number', hint: 'v1.0.120 CRITICAL count (account paused / overdue / MAP challenge)' },

  // ── Billing ─────────────────────────────────────────────────
  { key: 'card',                label: 'Card (primary)',     category: 'billing',  render: 'card',   hint: '{ brand, last4 } — newest card từ tx history' },
  { key: 'cards',               label: 'Cards history',      category: 'billing',  render: 'array-count', hint: 'v1.0.118 multi-card scan — [{brand, last4, lastSeen}]' },
  { key: 'lastTx',              label: 'Last transaction',   category: 'billing',  render: 'lastTx', hint: '{ date, amount, type }' },
  { key: 'lastPayment',         label: 'Last successful payment', category: 'billing', render: 'lastTx', hint: 'v1.0.119 — derived từ transactions[] (filter success + payment type)' },
  { key: 'feesBreakdown',       label: 'Fees breakdown',     category: 'billing',  render: 'array-count', hint: 'v1.0.118 tách VAT / Regulatory / DST từ root[14]' },
  // M7 (2026-08-07) — CANON §2c. root[9] parser sinh tại
  // lucky-player-ext/src/lib/parsers/transactions-details.js:94 (microsToUnit),
  // sync-client wire tại sync-client.js:150 → envelope billingAccounting.otherCost.
  // GỘP vào Total Ads (không tách UI). CID 462 kỳ 2025-10 spend=0 nhưng
  // otherCost=39.6tr ₫ — B15 bug đã fix. Typed column đã sẵn (schema:415).
  { key: 'otherCost',           label: 'Other cost',         category: 'billing',  render: 'money', typedColumn: 'otherCost', usdCounterpart: 'otherCostUsd', hint: 'CANON §2c · root[9] parser transactions-details.js:94. GỘP vào Total Ads (spendTotal + otherCost). Chi phí ngoài spend nhưng vẫn tính vào tổng chi.' },

  // ── Meta / timestamps ──────────────────────────────────────
  { key: 'createdMs',           label: 'Account created',    category: 'meta',     render: 'ms-date',typedColumn: 'createdMs' },
  { key: 'detailAt',            label: 'Detail fetched',     category: 'meta',     render: 'iso-date' },
  { key: 'alertsAt',            label: 'Alerts fetched',     category: 'meta',     render: 'iso-date' },
  { key: 'aggAlertsAt',         label: 'Bell notif fetched', category: 'meta',     render: 'iso-date', hint: 'v1.0.120 last AggregateNotificationService fetch time' },
  { key: 'period',              label: 'Period',             category: 'meta',     render: 'period' },
  { key: 'primaryAccountType',  label: 'Account type code',  category: 'meta',     render: 'number', typedColumn: 'primaryAccountType' },
  { key: 'statusCode',          label: 'Status code',        category: 'meta',     render: 'number', hint: 'Raw enum (1=Active,2=Deactive,5=Setup)' },

  // ── Complex ─────────────────────────────────────────────────
  { key: 'campaigns',           label: 'Campaigns list',     category: 'complex',  render: 'array-count', hint: 'List [{id, name, cost}] từ transactions (billing period)' },
  { key: 'campaignsList',       label: 'Campaigns (full)',   category: 'complex',  render: 'array-count', hint: 'Full campaigns từ CampaignService.List — bao gồm zero-spend + paused + enabled (v1.0.117 Track C fix UAH gap)' },
  { key: 'transactions',        label: 'Transactions',       category: 'complex',  render: 'array-count' },
  { key: 'topAds',              label: 'Top ads',            category: 'complex',  render: 'array-count' },
  { key: 'uniqueDomains',       label: 'Unique domains',     category: 'complex',  render: 'chip-list' },
  { key: 'alerts',              label: 'Alert details',      category: 'complex',  render: 'array-count', hint: 'v1.0.132 InsightService/GetDiagnostics — [{title, description, ctaLabel, ctaUrl, helpId, helpText, helpUrl, priority, severity, category, isCritical}] sorted CRITICAL first. Source cho banner "Account is suspended" / "Account balance is overdue".' },
  { key: 'aggAlerts',           label: 'Bell notifications', category: 'complex',  render: 'array-count', hint: 'v1.0.120 full aggregate list — [{title, description, category, actions[]}] CRITICAL first' },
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

// billings-usd (2026-08-02) — Return serverOnly registry entries whose
// typedColumn has a non-null value in the passed `typed` map. Used by AutoStats
// to render backend-computed fields (USD-frozen amounts) that don't exist in extRaw.
export function serverOnlyPresent(typed: Record<string, unknown> | null | undefined): FieldMeta[] {
  if (!typed) return [];
  return FIELD_REGISTRY.filter((meta) =>
    meta.serverOnly === true &&
    meta.typedColumn != null &&
    typed[meta.typedColumn] != null,
  );
}

// ─── §LABEL-REGISTRY · khối ④ · D272 ──────────────────────────────────────
// Bảng nhãn TIỀN AGGREGATE / DERIVED — khác 63 entry per-account trên (FIELD_REGISTRY).
// Bề mặt render các đại lượng tiền aggregate đọc `label` từ đây thay literal.
// Chiều ngược: đổi label ⇒ 1 dòng bảng, mọi bề mặt đổi theo. HF-1 (dashboard vs
// affiliate-offers cùng nhãn khác semantic) tái phát bằng cách "widget giữ chữ
// cũ khi bảng đổi" — bảng này bít đúng chiều đó (D272 GUARD).
// Whitelist DUY NHẤT ngoài file này: src/lib/permissions/registry.ts (vùng quyền
// PC v2, ranh giới có chủ đích — không thuộc khối này).
export type MoneyLabelMeta = {
  key: string;   // stable id
  label: string; // chữ hiển thị (giữ Y CHỮ hiện tại — D208 giữ quyền tên)
  not: string;   // thứ nó hay bị NHẦM với (GLOSSARY §1 cột NOT · DEF-02 tinh thần)
  source: string;// D-id/GLOSSARY định nghĩa nó
};

export const MONEY_LABELS: Record<'totalAds' | 'totalPay' | 'totalBonus' | 'adsCost' | 'roi' | 'hoaHong', MoneyLabelMeta> = {
  totalAds: {
    key: 'totalAds',
    label: 'Total Ads',
    not: '"spend + otherCost" (v1, đã bị SUPERSEDED bởi Total Ads v2 · GLOSSARY §1). NOT native/USD là hai đại lượng khác nhau (D218). NOT "adsCost" (thành phần bên trong netCost formula).',
    source: 'GLOSSARY §1 v2 · D218 · D208',
  },
  totalPay: {
    key: 'totalPay',
    label: 'Total Pay',
    not: 'suy từ Total Ads (nguồn ĐỘC LẬP · GLOSSARY §1 v2). NOT native+USD là hai đại lượng khác nhau (D218).',
    source: 'GLOSSARY §1 v2 · D218 · D208',
  },
  totalBonus: {
    key: 'totalBonus',
    label: 'Total Bonus',
    not: '"Nợ chưa trả" / "sẽ phải trả" (GLOSSARY §1 cấm). KHÔNG cộng vào doanh thu/P&L (double-count). Formula: Total Ads − Total Pay (D218).',
    source: 'GLOSSARY §1 · D218 · D214 · D208',
  },
  adsCost: {
    key: 'adsCost',
    label: 'Ads Cost',
    not: 'không phải Total Ads (Ads Cost = thành phần "ads cost" trong netCost formula `netCost = ads cost + otherCost + adj + fees` · GLOSSARY §1). "Ads Cost VNĐ" là compound đơn vị — bề mặt tự concat suffix.',
    source: 'GLOSSARY §1 · D125c · D127b',
  },
  roi: {
    key: 'roi',
    label: 'ROI',
    not: 'ROAS (mẫu số khác — revenue vs cost). Và roi1/roi2 khác MẪU SỐ giữa accrual vs lifetime — D207 ràng buộc mẫu số accrual (netCostAccrualUsd), xem src/lib/cockpit/formulas.mjs.',
    source: 'D207 · D210',
  },
  hoaHong: {
    key: 'hoaHong',
    label: 'Hoa hồng',
    not: '"Chia hoa hồng" — chiều tiền TRẢ RA (Expense outflow, danh mục D125), ngược hoàn toàn với Hoa hồng (chiều tiền THU về từ affiliate). Cấm dùng "Commission" cho chiều trả ra (bệnh sử D088·D093·D125 tái nhiễm 4 lần).',
    source: 'D125 · GLOSSARY §1',
  },
};

// Sanity: labels phải giữ Y CHỮ để guard render-nguyên-chữ neo được (D272 · D208).
// Đổi label ở đây = đổi văn tự hiển thị toàn UI — phải là quyết định D-record.
export const MONEY_LABELS_EXPECTED = {
  totalAds:   'Total Ads',
  totalPay:   'Total Pay',
  totalBonus: 'Total Bonus',
  adsCost:    'Ads Cost',
  roi:        'ROI',
  hoaHong:    'Hoa hồng',
} as const;

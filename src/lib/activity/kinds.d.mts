// K3a-ACT-CORE · D308 (2026-08-29) — TypeScript declarations for kinds.mjs.

export declare const ACTIVITY_KINDS: readonly [
  'CLOSE_BOOK_LOCK',
  'CLOSE_BOOK_UNLOCK',
  'EXPENSE_CREATE',
  'EXPENSE_EDIT',
  'FUND_CONTRIBUTION',
  'COMMISSION_ENTRY_CREATE',
  'COMMISSION_ENTRY_EDIT',
  'OFFER_STATUS_CHANGE',
  'EXPORT_SHEET_SYNC',
  'EXPORT_XLSX',
  'LPP_GPM_PROFILE_START',
  'LPP_GPM_PROFILE_END',
  'LPP_CAMPAIGNS_PUSHED',
  'LPP_CID_VERIFIED',
  'LPP_CID_PAYMENT',
];

export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

export declare function isActivityKind(v: unknown): v is ActivityKind;

export declare const ACTIVITY_SOURCES: readonly ['lpp', 'lkcrm'];

export type ActivitySource = (typeof ACTIVITY_SOURCES)[number];

export declare function isActivitySource(v: unknown): v is ActivitySource;

export declare const PAYLOAD_JSON_CAP_BYTES: 4096;

export declare const ACTIVITY_EVENTS_PER_ENVELOPE_CAP: 200;

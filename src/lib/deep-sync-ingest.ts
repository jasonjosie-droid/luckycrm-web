// P7 (2026-08-02) · Deep-Sync ingest — upsert helpers for 9 entity domains.
//
// Consumed by POST /api/extension/sync/deep-sync. Payload shape:
//   {
//     schemaVersion: "deep-sync@0.1.0",
//     items: [
//       {
//         cid: "525-900-1264",  // display CID (used to resolve GoogleAdsAccount)
//         syncedAt: ISO,
//         entities: {
//           adGroup?:       [{ externalId, name?, status?, ... }, ...],
//           keyword?:       [...],
//           adInventory?:   [...],
//           asset?:         [...],
//           audience?:      [...],
//           locationTarget?:[...],
//           policyIssue?:   [...],
//           accountDevice?: [...],
//           paymentMethod?: [...],
//         }
//       }
//     ]
//   }
//
// Idempotent: upsert by (accountId, externalId). Missing accounts are logged and skipped.
// KISS: only known fields are typed; any extra fields go into extRaw JSONB automatically.

import { prisma } from './db';

// Extended-client type extracted from singleton — matches lib/db.ts extension shape.
type Db = typeof prisma;

export const DEEP_SYNC_SCHEMA_VERSION = 'deep-sync@0.1.0';

type EntityItem = {
  externalId: string;
  extRaw?: unknown;
  [k: string]: unknown; // typed fields extracted per-model
};

type DeepSyncItem = {
  cid: string;
  syncedAt?: string;
  entities: {
    adGroup?: EntityItem[];
    keyword?: EntityItem[];
    adInventory?: EntityItem[];
    asset?: EntityItem[];
    audience?: EntityItem[];
    locationTarget?: EntityItem[];
    policyIssue?: EntityItem[];
    accountDevice?: EntityItem[];
    paymentMethod?: EntityItem[];
  };
};

export type DeepSyncEnvelope = {
  schemaVersion?: string;
  items: DeepSyncItem[];
};

export type DeepSyncResult = {
  processed: number;
  skipped: number;
  perDomain: Record<string, { upserts: number; errors: number }>;
  errors: Array<{ cid: string; domain?: string; message: string }>;
};

// Extract typed fields per entity domain. Unknown/extra fields dropped for typed
// columns but preserved verbatim into extRaw.
function typedFields(domain: string, item: EntityItem): Record<string, unknown> {
  const raw: Record<string, unknown> = { ...item };
  delete raw.externalId;
  delete raw.extRaw;
  // Domain-specific field allowlists — matches Prisma model columns
  const allow: Record<string, string[]> = {
    adGroup:        ['name', 'status', 'campaignId', 'campaignName'],
    keyword:        ['keywordText', 'matchType', 'status', 'adGroupId', 'qualityScore'],
    adInventory:    ['adType', 'status', 'adGroupId', 'finalUrls', 'headline'],
    asset:          ['assetType', 'name', 'status'],
    audience:       ['name', 'audienceType', 'memberCount', 'status'],
    locationTarget: ['locationName', 'locationType', 'targetingMode', 'campaignId'],
    policyIssue:    ['severity', 'category', 'description', 'entityType', 'entityId', 'status'],
    accountDevice:  ['deviceType', 'bidAdjustment', 'status'],
    paymentMethod:  ['methodType', 'cardLast4', 'cardBrand', 'displayName', 'isPrimary', 'status', 'billingCountry'],
  };
  const allowed = new Set(allow[domain] || []);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (allowed.has(k)) out[k] = v;
  }
  return out;
}

async function upsertDomain(
  db: Db,
  domain: keyof DeepSyncItem['entities'],
  accountId: number,
  items: EntityItem[],
  version: string,
  syncedAt: Date,
): Promise<{ upserts: number; errors: number; errList: string[] }> {
  if (!items || items.length === 0) return { upserts: 0, errors: 0, errList: [] };
  // Prisma model delegates
  const delegates: Record<string, unknown> = {
    adGroup:        db.adGroupEntity,
    keyword:        db.keywordEntity,
    adInventory:    db.adInventoryItem,
    asset:          db.assetItem,
    audience:       db.audienceItem,
    locationTarget: db.locationTarget,
    policyIssue:    db.policyIssue,
    accountDevice:  db.accountDevice,
    paymentMethod:  db.paymentMethodEntity,
  };
  const delegate = delegates[domain] as {
    upsert: (args: {
      where: { accountId_externalId: { accountId: number; externalId: string } };
      create: Record<string, unknown>;
      update: Record<string, unknown>;
    }) => Promise<unknown>;
  } | undefined;
  if (!delegate) throw new Error(`unknown-domain: ${domain}`);

  let upserts = 0, errors = 0;
  const errList: string[] = [];
  for (const item of items) {
    if (!item || !item.externalId) { errors++; errList.push('missing-externalId'); continue; }
    const typed = typedFields(domain, item);
    const payload = {
      ...typed,
      extRaw: item.extRaw ?? item ?? null,
      extRawVersion: version,
      extRawAt: syncedAt,
      syncedAt,
    };
    try {
      await delegate.upsert({
        where: { accountId_externalId: { accountId, externalId: String(item.externalId) } },
        create: { accountId, externalId: String(item.externalId), ...payload },
        update: payload,
      });
      upserts++;
    } catch (e) {
      errors++;
      errList.push(String((e as Error).message).slice(0, 120));
    }
  }
  return { upserts, errors, errList };
}

export async function ingestDeepSync(db: Db, envelope: DeepSyncEnvelope): Promise<DeepSyncResult> {
  const version = envelope.schemaVersion || DEEP_SYNC_SCHEMA_VERSION;
  const result: DeepSyncResult = {
    processed: 0, skipped: 0, perDomain: {}, errors: [],
  };
  for (const dom of ['adGroup','keyword','adInventory','asset','audience','locationTarget','policyIssue','accountDevice','paymentMethod'] as const) {
    result.perDomain[dom] = { upserts: 0, errors: 0 };
  }

  for (const item of envelope.items || []) {
    if (!item || !item.cid) { result.skipped++; continue; }
    const account = await db.googleAdsAccount.findUnique({ where: { cid: item.cid }, select: { id: true } });
    if (!account) {
      result.skipped++;
      result.errors.push({ cid: item.cid, message: 'account-not-found' });
      continue;
    }
    const syncedAt = item.syncedAt ? new Date(item.syncedAt) : new Date();
    const entities = item.entities || {};
    for (const dom of ['adGroup','keyword','adInventory','asset','audience','locationTarget','policyIssue','accountDevice','paymentMethod'] as const) {
      const list = entities[dom];
      if (!list) continue;
      const r = await upsertDomain(db, dom, account.id, list, version, syncedAt);
      result.perDomain[dom].upserts += r.upserts;
      result.perDomain[dom].errors += r.errors;
      for (const msg of r.errList) result.errors.push({ cid: item.cid, domain: dom, message: msg });
    }
    result.processed++;
  }
  return result;
}

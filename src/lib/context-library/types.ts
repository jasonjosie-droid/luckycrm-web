// Context Library — Type contracts.
// v0.1.0 (2026-07-30) — scaffold theo 3 principle chốt [[feedback_architecture_principles_v1]].
//
// Nguyên tắc:
//   1. Mọi entity trong hệ thống có 1 EntityDescriptor declare tại đây.
//   2. Mọi field có FieldDescriptor với transformation + encryption tag.
//   3. Lineage: source (RPC/DB) → transform → domain entity → sink.
//
// Đối chiếu tiêu chuẩn quốc tế:
//   - EntityDescriptor  ≈ Apache Atlas Entity Type
//   - FieldDescriptor   ≈ Confluent Schema Registry field metadata
//   - Lineage           ≈ dbt models + refs
//   - EncryptionTag     ≈ AWS KMS field-level encryption
//   - Boundary          ≈ Clean Architecture layer marker

// ── Boundary: cross-layer marker ──────────────────────────────────────────
export type Boundary =
  | 'lpp'          // Lucky Player Pro (Chrome extension MV3)
  | 'lkcrm'        // Lucky CRM (Next.js server + DB)
  | 'shared';      // sản phẩm dùng chung 2 boundary

// ── Encryption: field-level protection tag ────────────────────────────────
// Anti-pattern: hardcode encrypt call scattered. DO: mark field ở registry,
// runtime lookup Encryptor.get(tag) → strategy.
export type EncryptionTag =
  | 'none'              // plain (default)
  | 'aes-256-gcm'       // symmetric, at-rest (VD API keys)
  | 'argon2id-hash'     // one-way (VD passwords)
  | 'pii-mask'          // partial mask on read (VD card last4 only)
  | 'redact-in-log';    // full mask in log/export, plain in DB

// ── PII: privacy classification ───────────────────────────────────────────
export type PiiClass =
  | 'none'
  | 'internal'          // business data (spend, balance, ...)
  | 'personal'          // name, address, phone
  | 'financial'         // payment method, transactions
  | 'authentication';   // password, 2fa secret, API key

// ── Transformation: value convert rule ────────────────────────────────────
export type Transformation =
  | { kind: 'identity' }
  | { kind: 'micros-to-unit' }                        // int64 micros → number
  | { kind: 'ms-to-iso-date' }                        // number ms → ISO 8601
  | { kind: 'google-yyyyMMddHHmmss' }                 // "20260219133431" → ISO
  | { kind: 'currency-format'; currency: string }     // number → "1,234,567 VND"
  | { kind: 'json-stringify' }                        // object → string
  | { kind: 'json-parse' }                            // string → object
  | { kind: 'enum-map'; map: Record<string | number, string> }
  | { kind: 'custom'; fn: (v: unknown) => unknown };  // escape hatch — logs a debug warning

// ── Renderer: UI hint (mirrors legacy field-registry, extended) ───────────
export type FieldRenderer =
  | 'text' | 'mono' | 'money' | 'number' | 'percent' | 'bool'
  | 'card' | 'lastTx' | 'ms-date' | 'iso-date' | 'period'
  | 'chip-list' | 'array-count' | 'json'
  | 'redact';   // ••••••

// ── Field descriptor ──────────────────────────────────────────────────────
export type FieldDescriptor = {
  key: string;                          // canonical field name
  label: string;                        // human-readable
  category:
    | 'identity' | 'money' | 'metrics' | 'billing' | 'meta' | 'complex'
    | 'auth' | 'lineage';               // 2 mới
  render: FieldRenderer;
  pii: PiiClass;
  encryption: EncryptionTag;
  nullable: boolean;
  transformation?: Transformation;
  // Storage location: nơi field được persist trong 1 boundary.
  storage?: {
    boundary: Boundary;
    // Prisma column trong LKCRM (nếu typed), else fallback JSONB path.
    typedColumn?: string;
    jsonbPath?: string;                 // VD "extRaw.spendTotal"
    // Chrome storage key trong LPP boundary
    storageKey?: string;
  };
  // Lineage: 1 field có thể derive từ upstream source.
  sourceRef?: string;                   // ID của EntityDescriptor upstream + path (VD "gads-rpc:TransactionsDetailsService.GetDetails.[1][7]")
  // Doc + version tracking.
  since?: string;                       // ext or crm version tag (VD "account-store@0.6.0")
  hint?: string;
};

// ── Entity descriptor ─────────────────────────────────────────────────────
export type EntityDescriptor<
  Name extends string = string,
  Fields extends readonly FieldDescriptor[] = readonly FieldDescriptor[]
> = {
  name: Name;                           // canonical entity name, e.g. "GoogleAdsAccount"
  boundary: Boundary;
  description: string;
  version: string;                      // semver of this schema
  fields: Fields;
  // Optional cross-entity relations for lineage viz.
  relations?: EntityRelation[];
  // Optional class factory: hydrate a plain object into an OOP domain instance.
  hydrate?: (raw: Record<string, unknown>) => object;
};

export type EntityRelation = {
  from: string;                          // this entity field
  to: { entity: string; field: string }; // target entity + field
  kind: 'one-to-one' | 'one-to-many' | 'many-to-many' | 'refers-to';
};

// ── Lineage descriptor (source layer) ─────────────────────────────────────
// Describe upstream source (RPC endpoint / DOM / external API) that produce raw data.
export type SourceDescriptor = {
  id: string;                           // "gads-rpc:TransactionsDetailsService/GetDetails"
  boundary: Boundary;
  kind: 'rpc' | 'dom' | 'external-api' | 'file-upload' | 'manual-input';
  endpoint?: string;                    // for RPC/API
  parser?: string;                      // module path VD "src/lib/parsers/transactions-details.js"
  producesEntities: string[];           // ["BillingSnapshot", "Campaign"]
  since?: string;
  hint?: string;
};

// ── Registry container ────────────────────────────────────────────────────
export type ContextLibrary = {
  version: string;
  entities: Map<string, EntityDescriptor>;
  sources: Map<string, SourceDescriptor>;
  // Query helpers.
  getEntity(name: string): EntityDescriptor | null;
  getField(entityName: string, fieldKey: string): FieldDescriptor | null;
  fieldsByEncryption(tag: EncryptionTag): Array<{ entity: string; field: FieldDescriptor }>;
  fieldsByPii(cls: PiiClass): Array<{ entity: string; field: FieldDescriptor }>;
  sourcesFor(entityName: string): SourceDescriptor[];
};

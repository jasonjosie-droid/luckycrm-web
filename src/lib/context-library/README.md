# Context Library

Semantic ledger giữa các lớp chức năng (services) và lớp dữ liệu (repositories / Prisma).

Đối chiếu tiêu chuẩn quốc tế:

| Concept | Tương đương chuẩn |
|---|---|
| `EntityDescriptor` | Apache Atlas Entity Type · Confluent Schema Registry Subject |
| `FieldDescriptor.encryption` | AWS KMS field-level encryption tag · Vault Transit |
| `FieldDescriptor.pii` | GDPR data classification · ISO 27001 A.8 asset labelling |
| `SourceDescriptor` | dbt models · Apache Beam PCollection |
| Registry | Data Catalog (AWS Glue / Google Data Catalog / Apache Atlas) |
| Domain class + hydrate() | DDD Entity + Repository (Eric Evans) |
| Encryptor Strategy | GoF Strategy Pattern · Envelope Encryption |

## When to use

- **Adding a new domain entity**: create `entities/<name>.entity.ts` with descriptor + OOP wrapper class.
- **Adding a new RPC source**: `registry.registerSource(...)` để track lineage.
- **Bulk operation** on encrypted fields (rotate keys, audit PII): `registry.fieldsByEncryption('aes-256-gcm')` list mọi field cần rotate.
- **UI reflection**: Use `registry.getEntity(name).fields` for auto-render (like current `field-registry.ts`).

## When NOT to use

- **Ephemeral local variables** — không cần descriptor.
- **View-model / DTO shapes** — dùng plain TS type, không phải entity.
- **Legacy code path** (account-list.js / actions-verify.js) — grandfathered.

## Migration path

- **Phase A (now)**: scaffolding + POC với `AiKey`. New code MUST use registry.
- **Phase B (next session)**: migrate `GoogleAdsAccount`, `Campaign`, `Alert` entities.
- **Phase C**: consolidate `field-registry.ts` (legacy) vào registry.
- **Phase D**: LPP shared package — extension boundary import subset qua `content-scripts/context-library-lite.js`.

## Anti-patterns to avoid

```ts
// ❌ Naked prisma call — no domain wrapper
const row = await prisma.aiKey.findFirst({ where: {...} });
return row.keyEnc; // BAD: exposes plain ciphertext to consumer

// ✅ Use domain class from Context Library
const row = await prisma.aiKey.findFirst({ where: {...} });
const key = AiKeyEntity.hydrate!(row) as AiKey;
if (key.isRevoked()) throw ...;
return key.plainKey(); // Method-level encapsulation
```

```ts
// ❌ Hardcode encryption call scattered
const enc = aesEncrypt(plaintext);

// ✅ Look up tag from registry
const field = registry.getField('AiKey', 'keyEnc')!;
const enc = Encryptor.encrypt(field.encryption, plaintext);
```

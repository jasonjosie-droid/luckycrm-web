-- Pandora P2 · Draft overlay + sealed layer.
-- Shape từ plans/20260805-pandora/DATA_CONTRACT.md §2 / §3.
-- Additive — không đụng model có sẵn. Rollback: DROP TABLE 2 bảng.

-- ═══ PandoraDraft ══════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS "PandoraDraft" (
    "id"         SERIAL PRIMARY KEY,
    "nodeId"     TEXT NOT NULL,
    "body"       TEXT NOT NULL,
    "baseHash"   TEXT,
    "editedBy"   INTEGER NOT NULL,
    "editedAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "PandoraDraft_nodeId_key" ON "PandoraDraft"("nodeId");
CREATE INDEX IF NOT EXISTS "PandoraDraft_editedAt_idx" ON "PandoraDraft"("editedAt");

-- ═══ PandoraSealed ═════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS "PandoraSealed" (
    "id"         SERIAL PRIMARY KEY,
    "nodeId"     TEXT NOT NULL,
    "bodyEnc"    TEXT NOT NULL,
    "ivB64"      TEXT NOT NULL,
    "tagB64"     TEXT NOT NULL,
    "updatedBy"  INTEGER NOT NULL,
    "updatedAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "PandoraSealed_nodeId_key" ON "PandoraSealed"("nodeId");

-- K-ADS-SCANNER-UX-EXTRACT · CP-1 · D361 · AiKeyRequest table + partial unique.
-- STAFF request grant workflow. Alert.type='ai_key_request' fires on insert
-- (see src/lib/notifications/ai-key-request-alert.ts).

CREATE TABLE "AiKeyRequest" (
  "id"            SERIAL PRIMARY KEY,
  "requesterId"   INTEGER NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "workspaceId"   INTEGER NOT NULL,
  "provider"      VARCHAR(32) NOT NULL,
  "status"        VARCHAR(16) NOT NULL DEFAULT 'PENDING',
  "respondedById" INTEGER REFERENCES "User"("id") ON DELETE SET NULL,
  "respondedAt"   TIMESTAMP(3),
  "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT NOW()
);

CREATE INDEX "AiKeyRequest_workspaceId_status_idx"
  ON "AiKeyRequest"("workspaceId", "status");

CREATE INDEX "AiKeyRequest_requesterId_status_idx"
  ON "AiKeyRequest"("requesterId", "status");

-- Partial unique — one PENDING per (requester, provider) at a time. Prisma has no
-- partial-unique DSL, so this lives here only. Prisma db pull won't remove it.
CREATE UNIQUE INDEX "AiKeyRequest_pending_unique_idx"
  ON "AiKeyRequest"("requesterId", "provider")
  WHERE "status" = 'PENDING';

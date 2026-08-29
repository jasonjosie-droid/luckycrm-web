-- K4a-REMIND (2026-08-30) · Wave 3 · migration wave-3 duy nhất của K4a.
--
-- Adds 2 nullable columns to serve a single feature (nhắc hạn hoa hồng · GATE §14 G5):
--   1. CommissionEntry.expectedAt  — NGÀY DỰ KIẾN nhận hoa hồng (data-entry hint).
--                                     NULL for legacy rows (pre-golive · D079 · no backfill).
--                                     Feeds alert rule ruleCommissionOverdue3d only.
--                                     🟥 GUARD ÂM: KHÔNG chảy vào bất kỳ công thức tiền nào.
--   2. Alert.relatedCommissionEntryId — nullable soft FK to CommissionEntry.id, mirrors
--                                        existing `relatedCampaignId` shape. Fill for
--                                        commission-scoped alerts; NULL otherwise.
--
-- Both nullable = 0 data-loss rollback (DROP COLUMN safe).
-- Both indexed-optional (no @@index added — count query at V3 uses (workspaceId, status)
-- which is already covered by (workspaceId, entryDate) sequential scan on small dataset,
-- and Prisma `count` with 2-column WHERE on <10k rows is < 5ms; add index only when
-- prod dataset shows scan pain — YAGNI per ARCH §5).

-- CommissionEntry.expectedAt
ALTER TABLE "CommissionEntry" ADD COLUMN IF NOT EXISTS "expectedAt" TIMESTAMP(3);

-- Alert.relatedCommissionEntryId
ALTER TABLE "Alert" ADD COLUMN IF NOT EXISTS "relatedCommissionEntryId" INTEGER;

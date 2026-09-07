-- K-AFFOFF-V2-α · D380 §STAGE-VOCAB · Align Taxonomy STAGE seed + AffiliateOffer.stage to Affiliate Offers v2.dc.html spec cell text.
--
-- Chain:
--   K7a-v2 (20260816000000) seeded STAGE with mixed EN+VN: Research·Test·Vít·Tạm dừng·Dừng·Từ chối·Scam.
--   K-AFFOFF-V2 spec (Affiliate Offers v2.dc.html baked lines 240/253/266/279/292) renders Vietnamese cells:
--     Scale · Đang Test · Nghiên cứu · Dừng Test (4 observed) — implies 7-value VN set matching
--     spec cell text where observable + preserving current VN spelling for the 3 non-shown positions.
--   D055 · 7-value SET intact (Research → Scam lifecycle order preserved via "order" column).
--   D380 §STAGE-VOCAB · 2 trục: English chip filter (Research/Testing/Scale/Pause/Stop/Rejected/Scam) +
--     Vietnamese Taxonomy STAGE seed (Nghiên cứu/Đang Test/Scale/Tạm dừng/Dừng Test/Từ chối/Scam).
--
-- Pre-golive OK (memory project_lkcrm_pre_golive_data_disposable + D079) — data destructive migration accepted.

-- ======================================================================
-- 1) UPDATE AffiliateOffer.stage rows to new VN labels FIRST (before deleting Taxonomy rows).
--    Values not enumerated below are left untouched (Tạm dừng · Từ chối · Scam · new spec-VN values already).
-- ======================================================================
UPDATE "AffiliateOffer" SET "stage" = 'Nghiên cứu'  WHERE "stage" = 'Research';
UPDATE "AffiliateOffer" SET "stage" = 'Đang Test'   WHERE "stage" = 'Test';
UPDATE "AffiliateOffer" SET "stage" = 'Scale'       WHERE "stage" = 'Vít';
UPDATE "AffiliateOffer" SET "stage" = 'Dừng Test'   WHERE "stage" = 'Dừng';

-- ======================================================================
-- 2) DELETE existing global STAGE Taxonomy rows (workspaceId IS NULL = K7a-v2 seed scope).
--    Preserve any workspaceId IS NOT NULL rows for defensive isolation (should be empty for STAGE
--    since STAGE has never been workspace-scoped, but filter anyway per K7a-v2 §4b precedent).
-- ======================================================================
DELETE FROM "Taxonomy" WHERE "kind" = 'STAGE' AND "workspaceId" IS NULL;

-- ======================================================================
-- 3) INSERT new spec-VN 7-value STAGE set (order 10..70 preserves D055 lifecycle sequence).
-- ======================================================================
INSERT INTO "Taxonomy" ("workspaceId", "kind", "value", "parentValue", "order", "createdAt", "updatedAt") VALUES
  (NULL, 'STAGE', 'Nghiên cứu', NULL, 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'STAGE', 'Đang Test',  NULL, 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'STAGE', 'Scale',      NULL, 30, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'STAGE', 'Tạm dừng',   NULL, 40, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'STAGE', 'Dừng Test',  NULL, 50, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'STAGE', 'Từ chối',    NULL, 60, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'STAGE', 'Scam',       NULL, 70, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

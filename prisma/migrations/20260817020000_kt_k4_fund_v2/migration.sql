-- K4 · FUND v2 (2026-08-17 · D114 · D69 · D38 · D72 · D79 · D99)
--
-- Bối cảnh (đo prod 17/08 - MASTER):
--   SELECT contributor, COUNT(*), SUM(amount) FROM "FundContribution" GROUP BY 1;
--   → 0 rows. Bảng RỖNG hoàn toàn.
-- ⇒ D79 cho phép migration phá huỷ, KHÔNG backfill.
--
-- D114 (17/08): người góp = TÀI KHOẢN THẬT (chỉ liệt kê FOUNDER+ ws hiện tại)
--   • Bỏ cột `contributor` text tự do (một lỗi chính tả đẻ ra một "người mới").
--   • Thay bằng `contributorUserId` INT — SOFT FK theo tiền lệ
--     `CommissionEntry.createdById` (xoá User KHÔNG cascade dòng tiền).
--     Không @relation, không FOREIGN KEY constraint ⇒ giữ lịch sử ai đã góp
--     kể cả khi tài khoản bị xoá; UI hiện "người dùng đã xoá (#id)".
--
-- D38+D72 (14/08): ProfitSplit mới — chia lãi THÁNG × NGƯỜI, tick từng lần.
--   • toCapital=true ⇒ phần lãi tính vào vốn góp qua công thức SUY RA (D114f):
--     Quỹ Giữ(X) = Σ FundContribution(X) + Σ ProfitSplit(X, toCapital=true)
--   • toCapital=false ⇒ chia về túi, vẫn tính là chưa góp.
--   • KHÔNG tự sinh dòng FundContribution khi tick (2 nguồn cho 1 số = LUẬT MẸ).
--
-- Jason chốt (17/08 PASS ACK 5.3): ProfitSplit.amount = VNĐ, KHÔNG currencyId.
--   Lý do: chia lãi kết sổ bằng tiền bản địa; ngoại tệ đã kết ở
--   CommissionEntry (giá bán) + CampaignTopup (giá mua) TRƯỚC khi vào đây.
--   Cho currencyId = mở cửa cho "tỷ giá tháng chia lãi hay tháng góp?" = bịa số.

-- ─── FundContribution: bỏ contributor text, thêm contributorUserId ───

-- Drop 2 index cũ (có thể mồ côi khi cột contributor bị xoá)
DROP INDEX IF EXISTS "FundContribution_contributor_idx";

-- Xoá cột contributor (bảng rỗng, D79 cho phá huỷ)
ALTER TABLE "FundContribution" DROP COLUMN IF EXISTS "contributor";

-- Thêm cột contributorUserId — SOFT FK, KHÔNG FOREIGN KEY constraint
-- (khuôn CommissionEntry.createdById · accounting integrity).
ALTER TABLE "FundContribution" ADD COLUMN "contributorUserId" INTEGER;

-- Index để filter theo người góp trong 1 workspace (Quỹ Giữ per người).
CREATE INDEX "FundContribution_workspaceId_contributorUserId_idx"
  ON "FundContribution" ("workspaceId", "contributorUserId");

-- ─── ProfitSplit (M10): chia lãi THÁNG × NGƯỜI ────────────────────────

CREATE TABLE "ProfitSplit" (
  "id"                 SERIAL       PRIMARY KEY,
  -- RULE-2: mọi bảng tiền mới BẮT BUỘC có workspaceId (per-nhóm).
  "workspaceId"        INTEGER      NOT NULL,
  -- "YYYY-MM" — 1 dòng cho mỗi (workspaceId, month, contributorUserId).
  -- Cùng khuôn định danh THÁNG với CampaignDailyMetric (D38 "theo tháng × theo người").
  "month"              VARCHAR(7)   NOT NULL,
  -- SOFT FK vào User (không @relation, không FOREIGN KEY) — giữ lịch sử chia lãi
  -- kể cả khi tài khoản bị xoá.
  "contributorUserId"  INTEGER      NOT NULL,
  -- Số VNĐ (Jason chốt 17/08 PASS ACK 5.3 — không currencyId).
  -- Ngoại tệ đã kết ở CommissionEntry/CampaignTopup TRƯỚC khi tới đây.
  "amount"             DECIMAL(18, 6) NOT NULL,
  -- D72: tick từng lần. true ⇒ vào Quỹ Giữ; false ⇒ chia về túi.
  -- Bỏ tick ⇒ tổng Quỹ Giữ GIẢM ĐÚNG khoản đó (test hành vi kt-k4).
  "toCapital"          BOOLEAN      NOT NULL DEFAULT FALSE,
  "note"               TEXT,
  "createdById"        INTEGER,
  "createdAt"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Index chính: Quỹ Giữ per người per workspace (aggregation D69).
CREATE INDEX "ProfitSplit_workspaceId_contributorUserId_idx"
  ON "ProfitSplit" ("workspaceId", "contributorUserId");

-- Index phụ: liệt kê theo tháng (D38 màn chia lãi tháng).
CREATE INDEX "ProfitSplit_workspaceId_month_idx"
  ON "ProfitSplit" ("workspaceId", "month");

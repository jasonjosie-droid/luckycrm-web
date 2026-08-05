-- L-4 MED-1 · createdById trace cho manual entries.
-- Nullable vì backfill từ XLSX import cũ không biết ai tạo.
-- KHÔNG FK cứng tới User — pattern có sẵn 7 chỗ trong schema
-- (ProfitDistribution, MailAssignment, GpmProfile, PrepaidCard,
--  FundContribution, Expense, CampaignTopup). Xóa User không kéo theo
--  xóa/khoá sổ tiền.
ALTER TABLE "CommissionEntry" ADD COLUMN "createdById" INTEGER;
CREATE INDEX IF NOT EXISTS "CommissionEntry_createdById_idx"
  ON "CommissionEntry"("createdById");

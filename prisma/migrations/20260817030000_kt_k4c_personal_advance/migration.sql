-- K4c · D117 · Chi từ tiền cá nhân = góp quỹ
-- Migration chỉ THÊM (D79: chưa golive · không backfill · text mềm paidBy giữ nguyên).
--
-- paidByUserId  = SOFT FK không @relation (khuôn FundContribution.contributorUserId của K4).
--                 Đường ghi MỚI luôn set; UI đọc id trước, fallback paidBy khi null.
-- isPersonalAdvance = cờ D117(a) · tick = Quỹ Giữ SUY RA (CẤM đẻ FundContribution).
--                     Vuông góc với excludeFromFund (M4 · K5 · D117c).

ALTER TABLE "Expense"
  ADD COLUMN "paidByUserId"      INTEGER,
  ADD COLUMN "isPersonalAdvance" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "Expense_workspaceId_isPersonalAdvance_idx"
  ON "Expense"("workspaceId", "isPersonalAdvance");

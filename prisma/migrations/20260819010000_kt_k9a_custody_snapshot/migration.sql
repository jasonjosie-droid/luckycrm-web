-- K9a · ĐỐI SOÁT KÝ QUỸ · nhịp 1 (2026-08-19 · D32 · D40 · D41 · D42 · D90 · D79 · §K.2)
--
-- Bối cảnh: `IA_V2_POST_CHAIN_AUDIT_FINDINGS §K.2` đóng phương trình 8 số hạng cho
--   toàn bộ VNĐ đã rời Quỹ. Vế (a)(b)(c) — float ở ví USDT / Google Agency / VCC
--   Provider — HIỆN LKCRM 0 model, phải nhập tay (D40 · FOUNDER · tần suất linh
--   động). Bảng này nuôi ba vế đó cho `/treasury/reconciliation`.
--
-- Ranh giới với K9b (rất quan trọng, đọc kỹ tránh làm hai lần):
--   K9a = SỔ NHẬP TAY per (nơi giữ × kỳ). Đơn giản, ra ngay `(h)`.
--   K9b = `TreasuryAccount` + `TreasuryTransfer` — SUY RA số dư (không lưu),
--         thay chỗ nhập tay của K9a. Bảng NÀY vẫn đứng để ĐỐI CHỨNG 2 nhịp
--         (findings §K.4 "acceptance test cho nhịp 2"). 🟥 K9a CẤM dựng
--         TreasuryAccount (prompt §K9a DỪNG-báo-MASTER).
--
-- Chỉ THÊM (D79 — chưa golive · migration phá huỷ được phép nhưng không cần).
--
-- Trường:
--   workspaceId NOT NULL — RULE-2: mọi bảng tiền mới BẮT BUỘC per-nhóm. `(h)`
--     của nhóm A KHÔNG bù trừ nhóm B (M4 findings). Khuôn ProfitSplit (schema
--     line 1569).
--   periodKey VARCHAR(7) "YYYY-MM" — khuôn ProfitSplit.month. Snapshot của
--     mốc CUỐI kỳ đó (Jason nhập cuối tháng · D40).
--   custodyKind VARCHAR(32) — TEXT gợi ý: USDT_WALLET · AGENCY · VCC_PROVIDER
--     · GADS_ACCOUNT · OTHER. 🟥 KHÔNG CHECK constraint (D90 · buộc sửa code
--     để thêm loại · vi phạm D41 "nơi giữ RẤT ĐỘNG"). Dropdown UI gợi ý.
--   custodyName VARCHAR(120) — TEXT tự do (VD "Binance USDT #1" · "Agency
--     FastFwd" · "PIPO BIN-45"). K9b sẽ ngữ pháp hoá thành TreasuryAccount.
--   amount DECIMAL(18, 6) NOT NULL — số dư trong đơn vị của currencyId.
--   currencyId INT NOT NULL + FK Currency — mỗi nơi giữ có đơn vị RIÊNG
--     (USDT ≠ USD ≠ VND). Quy VNĐ ở tầng phương trình dùng rateOfMonth (D30a
--     giá vốn · CẤM Wise-frozen).
--   enteredByUserId INT NULLABLE — SOFT FK (khuôn FundContribution.contributorUserId),
--     KHÔNG @relation, KHÔNG FOREIGN KEY constraint. Giữ lịch sử ai nhập kể cả
--     khi User bị xoá.
--
-- Unique:
--   (workspaceId, periodKey, custodyKind, custodyName, currencyId) — một dòng
--   cho mỗi (nơi giữ × đơn vị × kỳ). Đổi số dư = UPDATE, không đẻ dòng thứ hai
--   (khuôn K4c personal advance). custodyName phân biệt hai ví cùng loại (D41
--   động).

CREATE TABLE "CustodyBalanceSnapshot" (
  "id"               SERIAL         PRIMARY KEY,
  "workspaceId"      INTEGER        NOT NULL,
  "periodKey"        VARCHAR(7)     NOT NULL,
  "custodyKind"      VARCHAR(32)    NOT NULL,
  "custodyName"      VARCHAR(120)   NOT NULL,
  "amount"           DECIMAL(18, 6) NOT NULL,
  "currencyId"       INTEGER        NOT NULL,
  "note"             TEXT,
  "enteredByUserId"  INTEGER,
  "createdAt"        TIMESTAMP(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"        TIMESTAMP(3)   NOT NULL,

  CONSTRAINT "CustodyBalanceSnapshot_currencyId_fkey"
    FOREIGN KEY ("currencyId") REFERENCES "Currency"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "CustodyBalanceSnapshot_ws_period_kind_name_cur_uidx"
  ON "CustodyBalanceSnapshot" ("workspaceId", "periodKey", "custodyKind", "custodyName", "currencyId");

CREATE INDEX "CustodyBalanceSnapshot_workspaceId_periodKey_idx"
  ON "CustodyBalanceSnapshot" ("workspaceId", "periodKey");

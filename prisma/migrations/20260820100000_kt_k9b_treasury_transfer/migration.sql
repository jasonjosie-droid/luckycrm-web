-- K9b · SỔ KÝ QUỸ 2 CHÂN · nhịp 2 (2026-08-20 · D32 · D41 · D42 · D58 · D79 · §K.2)
--
-- Bối cảnh: K9a (5edd972) đã ship SỔ NHẬP TAY per (nơi giữ × kỳ) — nhịp 1.
--   (g) lệch tỷ giá đã thực hiện là vế DUY NHẤT K9a không đo được, cờ
--   `hSwallowsG=true` báo cho UI in nhãn "(h) đang chứa (g) chưa tách được".
--   K9b dựng model TreasuryAccount + TreasuryTransfer lưu tỷ giá LỊCH SỬ per
--   hop ⇒ tính (g) = Σ (rate_hiện_tại − rate_lúc_chuyển) × amount cho float
--   chuỗi ký quỹ, wire ngược vào custody-reconciliation qua caller
--   `treasury/reconciliation/page.tsx` — hàm thuần KHÔNG đổi signature.
--
-- Ranh giới với K9a:
--   K9a `CustodyBalanceSnapshot` = SNAPSHOT số dư cuối kỳ (nhập tay). GIỮ.
--   K9b `TreasuryAccount` = nơi giữ tiền (danh mục ĐỘNG · D41).
--   K9b `TreasuryTransfer` = 2-chân của mỗi lần chuyển tiền (D32 sổ 2 chân) —
--     `amountOut`/`currencyOut` ra khỏi `fromAccount`, `amountIn`/`currencyIn`
--     vào `toAccount`. Số dư SUY RA (`Σ transferIn - Σ transferOut`) KHÔNG
--     lưu — PLAN §K9b V1 "số dư suy ra, không lưu".
--
-- Chỉ THÊM (D79 · chưa golive).
--
-- TreasuryAccount:
--   workspaceId NOT NULL — RULE-2 mọi bảng tiền per-nhóm.
--   kind VARCHAR(32) — TEXT GỢI Ý: FUND_VND · WALLET_USDT · EWALLET (PIPO+PO
--     D58) · VCC_PROVIDER (BIN D58) · AGENCY · GADS · OTHER. 🟥 KHÔNG CHECK
--     constraint (D41 · D90 · K9a khuôn) — thêm loại = data, không sửa code.
--   name VARCHAR(120) — TEXT tự do (VD "Binance USDT #1" · "Payoneer Châu" ·
--     "PIPO BIN-45"). Phân biệt hai ví cùng loại.
--   active BOOLEAN default true — soft delete khi có transfer ref (D99·D100c).
--   unique (workspaceId, kind, name) — chống trùng.
--
-- TreasuryTransfer:
--   workspaceId NOT NULL — RULE-2.
--   fromAccountId + toAccountId — FK TreasuryAccount, RESTRICT (KHÔNG cascade
--     — mất transfer = mất bằng chứng chuyển tiền, còn lịch sử là chứng cứ D32).
--   amountOut/currencyOut DECIMAL(20,6) — số ra khỏi from, chống overflow VND
--     (giữ pattern K7c-α V5 rateVndPerUnit widen).
--   amountIn/currencyIn DECIMAL(20,6) — số vào to.
--   fee DECIMAL(20,6) NULLABLE + feeCurrency VARCHAR(16) NULLABLE — D42 2 dạng:
--     (a) biết phí ⇒ tách ra fee+feeCurrency; (b) không biết ⇒ NULL, phí suy
--     ra từ chênh lệch amount × rate ở tầng compute-fx-diff (khuôn K9a sumFeeVnd).
--   rate DECIMAL(20,8) NULLABLE — tỷ giá snapshot per hop (currency_out per
--     currency_in). NULL nếu currencyOut == currencyIn (không FX). Widen 20,8
--     khớp CampaignTopup.rateVndPerUnit.
--   date TIMESTAMP(3) NOT NULL — thời điểm chuyển (khác createdAt sổ ghi).

CREATE TABLE "TreasuryAccount" (
  "id"          SERIAL         PRIMARY KEY,
  "workspaceId" INTEGER        NOT NULL,
  "kind"        VARCHAR(32)    NOT NULL,
  "name"        VARCHAR(120)   NOT NULL,
  "active"      BOOLEAN        NOT NULL DEFAULT TRUE,
  "note"        TEXT,
  "createdAt"   TIMESTAMP(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"   TIMESTAMP(3)   NOT NULL,

  CONSTRAINT "TreasuryAccount_workspaceId_fkey"
    FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "TreasuryAccount_ws_kind_name_uidx"
  ON "TreasuryAccount" ("workspaceId", "kind", "name");

CREATE INDEX "TreasuryAccount_workspaceId_active_idx"
  ON "TreasuryAccount" ("workspaceId", "active");

CREATE TABLE "TreasuryTransfer" (
  "id"            SERIAL         PRIMARY KEY,
  "workspaceId"   INTEGER        NOT NULL,
  "fromAccountId" INTEGER        NOT NULL,
  "toAccountId"   INTEGER        NOT NULL,
  "amountOut"     DECIMAL(20, 6) NOT NULL,
  "currencyOut"   VARCHAR(16)    NOT NULL,
  "amountIn"      DECIMAL(20, 6) NOT NULL,
  "currencyIn"    VARCHAR(16)    NOT NULL,
  "fee"           DECIMAL(20, 6),
  "feeCurrency"   VARCHAR(16),
  "rate"          DECIMAL(20, 8),
  "date"          TIMESTAMP(3)   NOT NULL,
  "note"          TEXT,
  "createdAt"     TIMESTAMP(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "TreasuryTransfer_workspaceId_fkey"
    FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "TreasuryTransfer_fromAccountId_fkey"
    FOREIGN KEY ("fromAccountId") REFERENCES "TreasuryAccount"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "TreasuryTransfer_toAccountId_fkey"
    FOREIGN KEY ("toAccountId") REFERENCES "TreasuryAccount"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "TreasuryTransfer_workspaceId_date_idx"
  ON "TreasuryTransfer" ("workspaceId", "date");

CREATE INDEX "TreasuryTransfer_workspaceId_fromAccountId_idx"
  ON "TreasuryTransfer" ("workspaceId", "fromAccountId");

CREATE INDEX "TreasuryTransfer_workspaceId_toAccountId_idx"
  ON "TreasuryTransfer" ("workspaceId", "toAccountId");

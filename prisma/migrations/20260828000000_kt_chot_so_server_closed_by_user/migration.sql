-- §CHOT-SO-SERVER · D277 + D278 + D288 (2026-08-28)
--
-- Bối cảnh: D277 (26/08) chốt "server holds the close-book declaration; ext is
-- an input"; D278 (26/08) chốt cửa gỡ = FOUNDER/LEADER hoặc STAFF sở hữu CID;
-- D288 (28/08) chốt reopen = tín hiệu DƯƠNG `manual-reopen` từ ext + server
-- kiểm quyền qua cửa D278. Cửa gỡ cần biết AI đã chốt để so với ownership —
-- hôm nay writer PHA 2 (khối ②) chỉ SET closedAt mà không nhớ AI, nên D277
-- vế "server holds the record of WHO declared" chưa đầy đủ.
--
-- Xem `plans/_standing/intent/D-data.md` (D277 · D288) + `D-permissions.md`
-- (D278) + `EXECUTOR_PROMPTS.md` §CHOT-SO-SERVER + §6-CHAM VERDICT (b).
--
-- Bất biến 0-delta (D203 · hai vế):
--   Vế 1 · Kỳ đã khoá bằng writer PHA 2 (đo prod 28/08 = 0 hàng) — sau migration
--          vẫn có closedAt gốc; closedByUserId mới = NULL (không backfill được
--          vì writer cũ không stamp được, chấp nhận D079 pre-golive).
--   Vế 2 · Kỳ chưa khoá — không đụng gì (cột mới NULL mặc định).
--
-- Chứng minh V0 (2026-08-28 · CHOT_SO_SERVER_PROD_MEASURE.md KHỐI 1a):
--   0 hàng "closedAt IS NOT NULL" trên toàn bảng ⇒ 0 backfill cần chạy;
--   ⇒ Scope migration: +1 cột · 0 hàng update · 0 delta.
--
-- CẤM sửa migration cũ. File này chỉ THÊM cột, không đụng bảng nào khác.

---------------------------------------------------------------
-- V1 · AccountStatementPeriod.closedByUserId
---------------------------------------------------------------

ALTER TABLE "AccountStatementPeriod" ADD COLUMN "closedByUserId" INTEGER;

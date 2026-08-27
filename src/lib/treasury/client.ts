'use client';

// §TREASURY-2-DOORS · D275 · CỬA CLIENT-SAFE CỦA MIỀN treasury.
// Khuôn: src/lib/aos-sheet/client.ts (D148 §5 · ARCH §5 HAI CỬA KHÔNG BARREL).
//
// ─── HEADER 4 VẾ (K14 grep 4 nhãn dưới đây · giữ CHÍNH XÁC) ───────────────
//
// AI lấy được:
//   Mọi CLIENT COMPONENT trong LKCRM cần một hàm THUẦN của miền treasury —
//   hôm nay chỉ HoldingsPanel (_components/HoldingsPanel.tsx) dùng
//   `sumStillHoldingByUser`. Đường đúng cho consumer thứ hai là
//   `import { sumStillHoldingByUser, type ContributionRow, ... }
//    from '@/lib/treasury/client'` — 1 dòng, 0 chép logic, 0 nhập sâu vào
//   file `.mjs` bên trong miền (thứ ARCH §3 gọi là ô ĐẮT — có đường hợp lệ
//   nhưng phải biết chi tiết bên trong của B).
//   Server code (route handler · page · service · repo) KHÔNG dùng file này:
//   chúng đi qua cửa SERVER `@/lib/treasury` (barrel index.ts).
//
// LẤY ĐƯỢC GÌ:
//   Chỉ những hàm THUẦN + kiểu KHAI của chúng, không hơn. Hôm nay là ĐÚNG
//   những gì HoldingsPanel đang tiêu thụ:
//     · `sumStillHoldingByUser` — K4b · D116 · Còn giữ per user
//     · types: `WithdrawalRow` (fund-still-holding.mjs) · `ContributionRow`
//       · `ProfitSplitRow` · `PersonalAdvanceRow` (fund-holdings.mjs)
//   YAGNI (ARCH §5 · D275 GUARD): thêm hàm ở đây CHỈ khi có consumer client
//   thật đang gọi tới nó. Không dựng kệ sẵn cho consumer chưa tồn tại.
//
// ĐIỀU KIỆN:
//   Các hàm ở đây THUẦN — không I/O, không đọc phiên, không đọc DB. Consumer
//   truyền dữ liệu vào, nhận kết quả ra. Điều kiện an ninh của DỮ LIỆU
//   (workspace scope · role gate) đã đóng ở TẦNG GỌI phía server nơi dữ liệu
//   được đọc — cửa này không nhận `session` / `workspaceId` từ client
//   (RULE-2 · HF-WS-SOURCE).
//
// RANH GIỚI RUNTIME:
//   File này CLIENT-SAFE — `'use client'` đứng đầu, chỉ import từ file `.mjs`
//   THUẦN cùng miền (whitelist đúng 2 file):
//     · `./fund-holdings.mjs`      · `./fund-still-holding.mjs`
//   0 import từ:
//     · `./repo`      (Prisma)          · `./service`  (Prisma + repo)
//     · `./rate`      (Prisma + repo)   · `./types`    (kéo enum server-side)
//     · `./index`     (barrel server-only — sẽ vỡ compile khi bị kéo)
//     · `./expense-inputs`              · `./custody-reconciliation.mjs` (nếu
//       nào chưa client-safe, phải audit trước khi re-export)
//     · `@/lib/db` / `prisma`           · `@/app/api/*` (chéo route)
//   HAI CỬA riêng, KHÔNG BARREL: `index.ts` (server) mang `import 'server-only'`
//   ở dòng 1 · file này (client) — trả nợ ARCH §5 mệnh đề ngoặc cuối "HAI
//   CỬA, KHÔNG PHẢI MỘT BARREL" cho miền treasury.

export { sumStillHoldingByUser } from './fund-still-holding.mjs';
export type { WithdrawalRow } from './fund-still-holding.mjs';
export type {
  ContributionRow,
  ProfitSplitRow,
  PersonalAdvanceRow,
} from './fund-holdings.mjs';

// IA/N7 (2026-08-13) — /help/money = trang canonical UI giải thích tiền của LKCRM.
// RSC MỎNG: chỉ requireSession() rồi render MoneyGuideClient (client boundary).
//
// [HARD] File này TUYỆT ĐỐI KHÔNG import .mdx trực tiếp — @mdx-js/react runtime
//    dùng createContext, RSC import .mdx sẽ throw `createContext is not a function`
//    ở prod build (tsc KHÔNG bắt được — tiền lệ cb7c381 Analytics Hub Phase B FD7).
//    Lý do gốc đã ghi ở src/components/ExplainButton.tsx:7-12.
// [HARD] KHÔNG state, KHÔNG form, KHÔNG số liệu prod — đây là trang tài liệu,
//    mọi role đọc được (nav item không gated, không elevatedOnly).

import { requireSession } from '@/lib/auth';
import MoneyGuideClient from './MoneyGuideClient';

export const dynamic = 'force-dynamic';

export default async function MoneyGuidePage() {
  await requireSession();
  return <MoneyGuideClient />;
}

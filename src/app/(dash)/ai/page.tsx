// IA v2 · N8 V3 (2026-08-13) — /ai redirect sang tab thứ 8 của Analytics Hub.
// Đặt CUỐI khối N8 SAU khi analytics-hub/ai/page.tsx sống. Trước N8, N2b giữ
// nguyên nội dung để không đẻ lời hứa treo (W15 landmine).
// D14 · nội dung thật ở analytics-hub/ai/page.tsx.
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function AiLegacyRedirect() {
  redirect('/analytics-hub/ai');
}

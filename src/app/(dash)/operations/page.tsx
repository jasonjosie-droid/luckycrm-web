// KT · K2b V4 (2026-08-14) — /operations bấm được, tự nhảy sang danh sách offer (D64).
// Section Operations trong nav v4 nay có route đích khi bấm nhãn section.
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function OperationsSectionRedirect() {
  redirect('/affiliate-offers');
}

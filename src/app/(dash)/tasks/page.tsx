// KT · K2a V1 (2026-08-14) — /tasks redirect sang /employees/tasks (D3).
// Chuỗi IA v2 đã chuyển Tasks vào section Employees; route cũ thành bia mộ.
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function TasksLegacyRedirect() {
  redirect('/employees/tasks');
}

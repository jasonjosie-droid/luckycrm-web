import { requireSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// IA/N0 (2026-08-12): model Project + trang cũ đã gỡ. Trang mới (Affiliate Offers)
// dựng ở N1b — file này là stub RSC giữ route sống, tránh 500 giữa N0 và N1b.
// KHÔNG prisma call, KHÔNG mock số.
export default async function ProjectsPage() {
  await requireSession();
  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Affiliate Offers</h1>
      <p className="muted text-sm mb-6">Trang dự án đang được dựng lại (N1b).</p>
      <div className="card p-8 text-center muted">
        Trang quản lý dự án Affiliate Offers đang được dựng — quay lại khi khối N1b lên.
      </div>
    </div>
  );
}

import { redirect } from 'next/navigation';
import Link from 'next/link';
import { requireSession } from '@/lib/auth';
import { listMemberships } from '@/lib/workspace';

export const dynamic = 'force-dynamic';

export default async function LimboPage() {
  const session = await requireSession();
  const memberships = await listMemberships(session.sub);
  if (memberships.length > 0 || session.isMastermind) redirect('/dashboard');

  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--surface)' }}>
      <div className="card p-8" style={{ width: 460 }}>
        <div className="text-xs muted uppercase tracking-wide">Lucky CRM</div>
        <div className="font-bold text-xl mt-1 mb-3">⏳ Chờ Founder duyệt</div>
        <div className="text-sm mb-4">
          Xin chào <strong>{session.name}</strong>. Tài khoản đã xác thực email nhưng chưa thuộc workspace nào.
        </div>
        <div className="text-sm mb-4">
          Vui lòng <strong>liên hệ Founder</strong> để được kích hoạt tài khoản & phân quyền. Founder sẽ tạo invite mới với role phù hợp, hoặc add trực tiếp vào workspace của team.
        </div>
        <div className="text-xs muted mb-6 p-3" style={{ background: 'var(--surface)', borderRadius: 6 }}>
          💡 Nếu Founder đã gửi invite mới → mở link mời để tự động vào workspace. Không cần đăng ký lại.
        </div>
        <div className="flex gap-2">
          <Link href="/api/auth/logout" className="lp-btn flex-1 text-center">Đăng xuất</Link>
          <Link href="/dashboard" className="lp-btn lp-btn-primary flex-1 text-center">Kiểm tra lại</Link>
        </div>
      </div>
    </div>
  );
}

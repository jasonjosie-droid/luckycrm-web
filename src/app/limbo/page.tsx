import { redirect } from 'next/navigation';
import { Icon } from '@/components/shell/icons';
import Link from 'next/link';
import { requireSession } from '@/lib/auth';
import { resolveActiveWorkspace } from '@/lib/workspace';

export const dynamic = 'force-dynamic';

export default async function LimboPage() {
  const session = await requireSession();
  // FIX 2026-08-09 · trước dùng `listMemberships > 0` — cùng "có membership"
  // nhưng KHÔNG cùng luật với dashboard/layout ⇒ nếu dashboard từ chối
  // (thiếu cookie / cookie stale), limbo vẫn đá về ⇒ ping-pong. Phòng thủ:
  // dùng resolveActiveWorkspace — cùng nguồn chân lý — chỉ đá về dashboard
  // khi có workspace giải được thật. SYSTEM luôn qua.
  if (session.isElevated) redirect('/dashboard');
  const active = await resolveActiveWorkspace(session);
  if (active) redirect('/dashboard');

  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--surface)' }}>
      <div className="card p-8" style={{ width: 460 }}>
        <div className="text-xs muted uppercase tracking-wide">Lucky CRM</div>
        <div className="font-strong text-xl mt-1 mb-3" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Icon name="hourglass_top" size={20} /> Chờ Founder duyệt</div>
        <div className="text-sm mb-4">
          Xin chào <strong>{session.name}</strong>. Tài khoản đã xác thực email nhưng chưa thuộc workspace nào.
        </div>
        <div className="text-sm mb-4">
          Vui lòng <strong>liên hệ Founder</strong> để được kích hoạt tài khoản & phân quyền. Founder sẽ tạo invite mới với role phù hợp, hoặc add trực tiếp vào workspace của team.
        </div>
        <div className="text-xs muted mb-6 p-3" style={{ background: 'var(--surface)', borderRadius: 6 }}>
          <Icon name="lightbulb" size={13} className="inline-block align-[-2px] mr-1" /> Nếu Founder đã gửi invite mới → mở link mời để tự động vào workspace. Không cần đăng ký lại.
        </div>
        <div className="flex gap-2">
          <Link href="/api/auth/logout" className="lp-btn flex-1 text-center">Đăng xuất</Link>
          <Link href="/dashboard" className="lp-btn lp-btn-primary flex-1 text-center">Kiểm tra lại</Link>
        </div>
      </div>
    </div>
  );
}

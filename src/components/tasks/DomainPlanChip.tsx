// §K4b-ACTPLAN · D295 (v iii) + D291 + D226 + D294 (2026-08-29 · Wave 3 M4)
//
// NHÀ CHUNG SERVER COMPONENT (ARCH §5 · nhà chung reusable): chip hiển
// thị "N plans (đang làm · xong)" cho một domain quét, click → mở tasks
// module đã filter theo `relatedDomain=<domain>`; empty-state có CTA thêm
// plan cho domain đó.
//
// Đường THỪA KẾ (ARCH §7):
//   IMPORT      : `import DomainPlanChip from '@/components/tasks/DomainPlanChip'`
//   KHAI DANH TÍNH: chỉ `{ domain: string }` — session giải trong chip qua
//                   `requireSession()`; tenancy scope qua `getPlanCountsByDomain`.
//   NHẬN LẠI   : JSX (async server component).
//   BỊ TỪ CHỐI : không phiên ⇒ `requireSession()` upstream redirect /login;
//                phiên hợp lệ + 0 task match ⇒ empty-state "Chưa có plan
//                nào cho domain này · [+ Thêm plan]".
//
// D226: chip là DATA-VIEW helper, KHÔNG phải cửa quyền. Embed site phải
// tự gác permission cho miền của nó TRƯỚC KHI render chip (VD /spy-hub tự
// gác spy-hub view permission).
//
// D294 · 5 nguyên tắc UI: dùng tokens (`text-secondary`, `border-decorative`,
// `bg-surface-panel`, `text-status-good-fg`, `text-status-warn-fg`,
// `text-link`) — không hex, không color literal. Ngôn ngữ VN (thân trang
// per D302).

import Link from 'next/link';
import { requireSession } from '@/lib/auth';
import { getPlanCountsByDomain } from '@/lib/tasks/plan-counts';

type Props = { domain: string };

export default async function DomainPlanChip({ domain }: Props) {
  const session = await requireSession();
  const counts = await getPlanCountsByDomain(session, domain);
  const total = counts.todo + counts.inProgress + counts.done;
  const active = counts.todo + counts.inProgress;
  const encodedDomain = encodeURIComponent(domain);

  if (total === 0) {
    return (
      <div
        className="inline-flex items-center gap-2 rounded-md border border-decorative bg-surface-panel px-3 py-1.5 text-xs"
        data-domain-plan-chip={domain}
        data-empty="1"
      >
        <span className="text-secondary">Chưa có plan nào cho domain này</span>
        <Link
          href={`/employees/tasks?relatedDomain=${encodedDomain}&new=1`}
          className="text-link hover:underline"
        >
          + Thêm plan
        </Link>
      </div>
    );
  }

  return (
    <Link
      href={`/employees/tasks?relatedDomain=${encodedDomain}`}
      className="inline-flex items-center gap-2 rounded-md border border-decorative bg-surface-panel px-3 py-1.5 text-xs hover:bg-surface-raised"
      data-domain-plan-chip={domain}
    >
      <span className="text-secondary tabular-nums">{total} plan</span>
      <span className="text-secondary">·</span>
      <span className="text-status-warn-fg tabular-nums">{active} đang làm</span>
      <span className="text-secondary">·</span>
      <span className="text-status-good-fg tabular-nums">{counts.done} xong</span>
    </Link>
  );
}

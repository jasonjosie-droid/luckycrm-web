// Empty-state chip for USD aggregates that show $0 while non-USD rows exist.
// Feeds off payload.dataHealth (DR6). Widget renders <DataHealthChip /> when
// its aggregate=0 and matching nonUsdCount>0.
//
// IA/N5 (2026-08-12 · vòng rà 7): href null-safe. ExpenseChipsW13 truyền href=null
// vì /treasury 404 (PLAN §4.5i — "chip thành phần tử không bấm được").

import { Icon } from '@/components/shell/icons';

export default function DataHealthChip({
  nonUsdCount,
  entity,
  href,
}: {
  nonUsdCount: number;
  entity: 'commission' | 'expense';
  href?: string | null;
}) {
  const label = entity === 'commission' ? 'khoản thu' : 'khoản chi';
  return (
    <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] bg-white/85 text-status-warn-fg px-2 py-0.5 rounded-full">
      <Icon name="warning" size={10} />
      <span>{nonUsdCount} {label} non-USD chưa convert</span>
      {href ? <a href={href} className="underline hover:no-underline">chi tiết</a> : null}
    </div>
  );
}

// Empty-state chip for USD aggregates that show $0 while non-USD rows exist.
// Feeds off payload.dataHealth (DR6). Widget renders <DataHealthChip /> when
// its aggregate=0 and matching nonUsdCount>0.

export default function DataHealthChip({
  nonUsdCount,
  entity,
  href = '/commission',
}: {
  nonUsdCount: number;
  entity: 'commission' | 'expense';
  href?: string;
}) {
  const label = entity === 'commission' ? 'khoản thu' : 'khoản chi';
  return (
    <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] bg-white/85 text-status-warn-fg px-2 py-0.5 rounded-full">
      <span aria-hidden>⚠</span>
      <span>{nonUsdCount} {label} non-USD chưa convert</span>
      <a href={href} className="underline hover:no-underline">chi tiết</a>
    </div>
  );
}

// W13-detail · Expense category chips. Uses hash-based color bucketing so
// chips look consistent per category without inline style.

import type { ExpenseBlock, DataHealth } from '@/lib/dashboard/types';
import { fmtUsd } from '../format';
import DataHealthChip from './DataHealthChip';

// Deterministic pastel bucket from category name → 4 palette classes.
function chipClass(cat: string): string {
  let h = 0;
  for (let i = 0; i < cat.length; i++) h = (h * 31 + cat.charCodeAt(i)) >>> 0;
  const palette = [
    'bg-status-warn-bg text-status-warn-fg',
    'bg-status-info-bg text-status-info-fg',
    'bg-status-good-bg text-status-good-fg',
    /* L2 fix: fallback muted 5th slot — utility Tier 2, giữ 2 bậc chữ. */
    'bg-surface-raised text-secondary',
  ];
  return palette[h % palette.length];
}

export default function ExpenseChipsW13({
  expense,
  dataHealth,
}: {
  expense: ExpenseBlock;
  dataHealth: DataHealth;
}) {
  const showChip = expense.totalUsd === 0 && dataHealth.expenseEntriesNonUsd > 0;
  return (
    <section
      aria-labelledby="w13-title"
      className="bg-surface-panel border border-decorative rounded-xl p-4 mb-4"
    >
      <header className="flex justify-between items-center gap-2 flex-wrap mb-2">
        <h2 id="w13-title" className="text-sm font-semibold text-primary">
          <span aria-hidden>💸</span> Chi phí vận hành
        </h2>
        <span className="text-[11px] text-secondary">
          Nguồn Treasury · {expense.periodStart.slice(0, 10)} → {expense.periodEnd.slice(0, 10)}
        </span>
      </header>
      <div className="text-[13px] text-secondary mb-2">
        Tổng: <b className="text-primary tabular-nums">{fmtUsd(expense.totalUsd)}</b>
      </div>
      {expense.byCategory.length === 0 ? (
        <div className="text-sm text-secondary italic">
          Chưa có khoản chi trong kỳ.{' '}
          <a href="/treasury" className="text-link hover:underline">Thêm chi phí →</a>
        </div>
      ) : (
        <ul className="flex flex-wrap gap-1.5 list-none">
          {expense.byCategory.map((chip) => (
            <li
              key={chip.category}
              className={`inline-block px-3 py-1 rounded-full text-xs font-medium tabular-nums ${chipClass(chip.category)}`}
              title={`${(chip.ratio * 100).toFixed(1)}% tổng chi`}
            >
              {chip.category} {fmtUsd(chip.usd)}
            </li>
          ))}
        </ul>
      )}
      {showChip && (
        <DataHealthChip
          nonUsdCount={dataHealth.expenseEntriesNonUsd}
          entity="expense"
          href="/treasury"
        />
      )}
      <div className="mt-3 text-[11px] text-secondary">
        <a href="/treasury" className="text-link hover:underline">Quản lý danh mục →</a>
      </div>
    </section>
  );
}

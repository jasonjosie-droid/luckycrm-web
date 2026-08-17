'use client';

// K5a · D119 · V1 · Wrapper client giữ trạng thái ledger cho ExpenseLedger dùng
// chung (`@/components/treasury/ledger/ExpenseLedger`). Cùng một component,
// hai lối vào: `/expenses` (nhà chính) + tab "Chi phí" trong `/treasury/fund`
// (LUẬT MẸ · D112). CẤM chép sang chỗ khác.

import { useState } from 'react';
import ExpenseLedger, {
  type ExpenseRow,
  type FounderOption,
} from '@/components/treasury/ledger/ExpenseLedger';

type Props = {
  initialRows: ExpenseRow[];
  categories: string[];
  founders: FounderOption[];
  canWrite: boolean;
};

export default function ExpensesClient({ initialRows, categories, founders, canWrite }: Props) {
  const [rows, setRows] = useState<ExpenseRow[]>(initialRows);
  return (
    <ExpenseLedger
      rows={rows}
      categories={categories}
      founders={founders}
      canAdd={canWrite}
      canDelete={canWrite}
      onChange={setRows}
    />
  );
}

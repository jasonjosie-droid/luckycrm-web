// K5a · D119 · V4 · Một nguồn cho hai truy vấn dùng chung ở HAI trang có
// ExpenseLedger (`/expenses` — nhà chính; `/treasury/fund` tab Chi phí — lối vào
// phụ). Chép `where` sang trang thứ hai = lệch nhau khi ai đó sửa một bên
// (RULE-3 · [[feedback_second_copy_always_drifts]]).
//
// Trả về:
//   - categories: string[] · Taxonomy kind='EXPENSE_CATEGORY' (K7a-v2), lọc
//     workspace-scope (GLOBAL + workspace hiện tại). Đọc dữ liệu, KHÔNG hằng
//     (D37 · D95 · D99 vế 2 · E12).
//   - founderOptions: FounderOption[] · Membership.role='FOUNDER' của workspace
//     ghi (write scope). CHỈ hiện khi có writeWsId, khớp khuôn D116(b).
//
// K5a · D125e · M3b · phía server: dữ liệu vai thấp KHÔNG được đi tới trình
// duyệt rồi mới ẩn. Hàm này chỉ trả theo `workspaceId` đã kiểm ở lớp gọi —
// bậc nào không đủ quyền là 403 ở CỬA TRANG, không đi tới đây.

import { prisma } from '@/lib/db';

export type FounderOption = { id: number; name: string; email: string };

export type ExpenseInputs = {
  categories: string[];
  founderOptions: FounderOption[];
};

/**
 * @param ws       workspace scope đọc (fail-safe `-1` nếu không có; caller đã đảm bảo)
 * @param writeWsId workspace scope GHI — `null` ⇒ chỉ đọc, không hiện danh sách founder
 */
export async function loadExpenseInputs(
  ws: number | undefined,
  writeWsId: number | null,
): Promise<ExpenseInputs> {
  const [expenseCategories, founders] = await Promise.all([
    prisma.taxonomy.findMany({
      where: {
        kind: 'EXPENSE_CATEGORY',
        active: true,
        OR: [{ workspaceId: null }, ...(ws != null ? [{ workspaceId: ws }] : [])],
      },
      select: { value: true },
      orderBy: { order: 'asc' },
    }),
    writeWsId != null
      ? prisma.membership.findMany({
          where: { workspaceId: writeWsId, role: 'FOUNDER' },
          include: { user: { select: { id: true, name: true, email: true } } },
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
        })
      : Promise.resolve([]),
  ]);
  return {
    categories: expenseCategories.map((t) => t.value),
    founderOptions: founders.map((m) => ({
      id: m.user.id,
      name: m.user.name,
      email: m.user.email,
    })),
  };
}

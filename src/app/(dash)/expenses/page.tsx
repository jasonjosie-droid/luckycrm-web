// K5a · D119 · D125 · `/expenses` — NHÀ CỦA DÒNG RA (Expense).
//
// D119 (17/08): Revenue ≡ Commissions **đã có nhà** (dashboard/Analytics Hub);
// Expense **chưa** — trước đây `/revenue-expense` chỉ là báo cáo GỘP hai vế,
// không có form nhập, không có phân tích theo danh mục.
//
// D125 (17/08) tách đôi K5:
//   · K5a (khối này) = đổi slug + date picker + sổ nhập + phân tích danh mục
//                      + cờ `excludeFromFund` (M4 · D30b).
//   · K5b (chưa cook) = Ads Cost theo kỳ (Total Pay × `rateOfMonth`) nuôi
//                       widget P&L trên `/treasury/fund` — CẤM đụng ở đây.
//   · K9a (chưa cook) = float chuỗi ký quỹ — nhóm ③ trong D125c.
//
// Trang này:
//   V1  · MỘT COMPONENT, HAI LỐI VÀO — dùng LẠI `ExpenseLedger` K4c ở
//         `@/components/treasury/ledger` (LUẬT MẸ).
//   V1b · Slug đổi `/revenue-expense` → `/expenses` (D125b · D64 khuôn).
//   V2  · Date picker THẬT (bỏ `last12Months()` đóng cứng · D125f) — kỳ đọc
//         từ URL (?from=&to=), MỘT nguồn cho mọi số trên trang (DoD 5d).
//   V3  · Cờ `excludeFromFund` (M4 · D30b · D117c) — vuông góc với
//         `isPersonalAdvance`, CẤM gộp vào một biểu thức điều kiện.
//   V3b · Danh mục `Commission` → `Chia hoa hồng` (D125a) — engine cascade
//         byValue mở rộng ở `catalog-rules.mjs` (K5a-MASTER-PHÁN-QUYẾT).
//   V4  · Danh mục + founder khai một chỗ (`loadExpenseInputs` · RULE-3).
//   V4b · Mọi truy vấn mang `workspaceId` (RULE-2 · M3b — che ở server).
//
// [HARD] K1 · RBAC-SURFACE — gate LEADER+ (D28-REV: ẨN HOÀN TOÀN qua nav, hit
// URL trực tiếp → 403 + audit + Telegram SECURITY). Biểu thức gate import từ
// @/lib/rbac-gate — CẤM khai lại (RULE-3). CẤM dùng showMoney để gate.

import Link from 'next/link';
import { Icon } from '@/components/shell/icons';
import { requireSession, type Role } from '@/lib/auth';
import { evaluateWsRole, requireTreasuryWrite } from '@/lib/rbac-gate';
import { recordRoleEscalation } from '@/lib/access-alert';
import { prisma } from '@/lib/db';
import { scopeWorkspaceId, writeWorkspaceId } from '@/lib/ws-scope';
import { loadExpenseInputs } from '@/lib/treasury/expense-inputs';
import { num } from '@/lib/format';
import ExplainButton from '@/components/ExplainButton';
import DateRangePicker from './_client/DateRangePicker';
import ExpensesClient from './_client/ExpensesClient';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const LEADER_MIN: Role = 'LEADER';

const nfVnd = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
const nfUsd = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

function fmtVnd(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v) || v === 0) return '—';
  return `${nfVnd.format(v)} ₫`;
}
function fmtUsd(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
  const sign = v < 0 ? '-' : '';
  return `${sign}$${nfUsd.format(Math.abs(v))}`;
}

// K5a · V2 · Kỳ MẶC ĐỊNH khi URL không mang ?from=&to= — 12 tháng gần nhất tính
// từ đầu tháng cách đây 11 tháng đến hôm nay. Nhãn hoá "YYYY-MM-DD" để phù hợp
// với `Expense.date` (chuỗi YYYY-MM-DD trong schema).
function defaultRange(): { from: string; to: string } {
  const now = new Date();
  const toY = now.getUTCFullYear();
  const toM = String(now.getUTCMonth() + 1).padStart(2, '0');
  const toD = String(now.getUTCDate()).padStart(2, '0');
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
  const fromY = start.getUTCFullYear();
  const fromM = String(start.getUTCMonth() + 1).padStart(2, '0');
  return { from: `${fromY}-${fromM}-01`, to: `${toY}-${toM}-${toD}` };
}

// Chuẩn hoá 1 param — chỉ giữ chuỗi "YYYY-MM-DD" hợp lệ, else null.
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function normDate(raw: string | string[] | undefined): string | null {
  const s = Array.isArray(raw) ? raw[0] : raw;
  if (!s || !DATE_RE.test(s)) return null;
  return s;
}

// Sinh danh sách tháng "YYYY-MM" nằm trong khoảng [from, to] — cho phân tích
// theo tháng (BUCKET). Không tối ưu quá — kỳ tối đa vài chục tháng.
function monthsInRange(from: string, to: string): string[] {
  const [fy, fm] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  if (!fy || !fm || !ty || !tm) return [];
  const out: string[] = [];
  let y = fy, m = fm;
  // Guard chống loop nếu range đảo — vẫn trả ít nhất tháng from.
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) { m = 1; y += 1; }
    if (out.length > 240) break;    // an toàn chống loop
  }
  return out;
}

export default async function ExpensesPage(
  { searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> },
) {
  const session = await requireSession();
  const { allowed, wsRole } = await evaluateWsRole(session, LEADER_MIN);

  if (!allowed) {
    await recordRoleEscalation(session, {
      target: '/expenses',
      requiredRole: LEADER_MIN,
      actualRole: wsRole ?? session.role ?? 'STAFF',
    }).catch(() => {});

    return (
      <div className="max-w-2xl mx-auto py-16 px-4">
        <div className="rounded-xl border border-status-bad-line bg-status-bad-bg p-8 text-center">
          <div className="flex justify-center mb-3 text-secondary"><Icon name="lock" size={36} /></div>
          <div className="text-lg font-semibold text-status-bad-fg mb-1">403 · Không đủ quyền</div>
          <p className="text-sm text-data-neg">
            Expenses chỉ dành cho LEADER trở lên. Nếu cần quyền, liên hệ Owner workspace.
          </p>
          <div className="mt-6">
            <Link
              href="/dashboard"
              className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-md border border-status-bad-line bg-white text-data-neg font-semibold hover:bg-status-bad-bg focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
            >
              ← Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // V2 · Kỳ đọc từ URL, fallback 12 tháng gần nhất.
  const sp = (await searchParams) ?? {};
  const def = defaultRange();
  const from = normDate(sp.from) ?? def.from;
  const to = normDate(sp.to) ?? def.to;
  const monthsList = monthsInRange(from.slice(0, 7) + '-01', to);

  // V4b · Mọi truy vấn mang `workspaceId` (RULE-2 · fail-safe `-1` ở scope).
  const ws = await scopeWorkspaceId(session);
  const writeWsId = await writeWorkspaceId(session);

  // V4 · MỘT nguồn cho hai truy vấn dùng chung (danh mục + founder options).
  const inputsP = loadExpenseInputs(ws, writeWsId);

  // Expense · phạm vi WS + trong kỳ (BAO GỒM cả 'Rút quỹ' để không mất một
  // đồng nào khỏi phân tích). Tab "Chi phí" trong Fund hôm nay LOẠI 'Rút quỹ'
  // — đó là quan điểm CỦA TRANG FUND (tách 3 tab). Trang /expenses là NHÀ
  // của mọi khoản chi ⇒ tính tất cả để "một nguồn cho mọi số".
  const expensesP = prisma.expense.findMany({
    where: {
      ...(ws !== undefined ? { workspaceId: ws } : {}),
      date: { gte: from, lte: to },
    },
    orderBy: { date: 'desc' },
    take: 2000,   // an toàn — kỳ 12 tháng hiếm khi vượt
  });

  // canWrite MỞ CỬA `+ Thêm` (D116b · LEADER+).
  const canWriteP = requireTreasuryWrite(session).then((g) => g.allowed);

  const [inputs, expenseRows, canWrite] = await Promise.all([inputsP, expensesP, canWriteP]);

  // ─── PHÂN TÍCH ──────────────────────────────────────────────────────────
  // Theo DANH MỤC (VND · USD · count · trong đó exclude/advance).
  type CatBucket = {
    category: string;
    vnd: number;
    usd: number;
    count: number;
    excludeVnd: number;
    advanceVnd: number;
  };
  const byCategory = new Map<string, CatBucket>();
  // Theo THÁNG × TỔNG (dòng phụ VND & USD).
  type MonBucket = { month: string; vnd: number; usd: number; count: number };
  const byMonth = new Map<string, MonBucket>();
  for (const m of monthsList) byMonth.set(m, { month: m, vnd: 0, usd: 0, count: 0 });

  // K5a · V3 · KHÔNG gộp hai cờ vào một biểu thức (D117c).
  // Đếm RIÊNG advance, RIÊNG exclude, cộng thẳng khi VND.
  let totalVnd = 0;
  let totalUsd = 0;
  let totalExcludeVnd = 0;
  let totalAdvanceVnd = 0;
  let nonConvertibleCount = 0;
  const currenciesSeen = new Set<string>();

  for (const e of expenseRows) {
    const cur = (e.currency || 'VND').toUpperCase();
    currenciesSeen.add(cur);
    const amountN = Number(e.amount ?? 0);
    const amountUsdN = e.amountUsd != null ? Number(e.amountUsd) : NaN;
    if (cur === 'VND') totalVnd += num(amountN);
    if (Number.isFinite(amountUsdN)) totalUsd += num(amountUsdN);
    else if (cur !== 'VND') nonConvertibleCount++;

    if (e.isPersonalAdvance && cur === 'VND') totalAdvanceVnd += num(amountN);
    if (e.excludeFromFund && cur === 'VND') totalExcludeVnd += num(amountN);

    const cat = e.category || '(chưa gán)';
    let cb = byCategory.get(cat);
    if (!cb) {
      cb = { category: cat, vnd: 0, usd: 0, count: 0, excludeVnd: 0, advanceVnd: 0 };
      byCategory.set(cat, cb);
    }
    if (cur === 'VND') cb.vnd += num(amountN);
    if (Number.isFinite(amountUsdN)) cb.usd += num(amountUsdN);
    cb.count += 1;
    if (e.isPersonalAdvance && cur === 'VND') cb.advanceVnd += num(amountN);
    if (e.excludeFromFund && cur === 'VND') cb.excludeVnd += num(amountN);

    const m = (e.date || '').slice(0, 7);
    const mb = byMonth.get(m);
    if (mb) {
      if (cur === 'VND') mb.vnd += num(amountN);
      if (Number.isFinite(amountUsdN)) mb.usd += num(amountUsdN);
      mb.count += 1;
    }
  }

  // Sắp danh mục giảm dần theo VND (tương ứng phần "đáng chú ý" trước).
  const catList = [...byCategory.values()].sort((a, b) => (b.vnd - a.vnd) || (b.count - a.count));
  const monList = [...byMonth.values()];   // sinh theo thứ tự tháng đã push (asc)

  // Serialize expense rows cho client — Decimal → string, Date → ISO.
  const serialize = (rows: unknown[]) =>
    JSON.parse(JSON.stringify(rows, (_k, v) => (typeof v === 'bigint' ? String(v) : v)));

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold">Expenses</h1>
          <ExplainButton topic="billing-canon" />
        </div>
        <p className="muted text-sm mt-1">
          Nhà của DÒNG RA (D119). Nhập tại chỗ · phân tích theo danh mục và tháng ·
          cờ <b>Loại khỏi quỹ</b> (D30b · CHỈ đầu tư tài sản, KHÔNG áp cho Lương).
        </p>
      </div>

      {/* V2 · Date picker THẬT (bỏ last12Months() đóng cứng) */}
      <section className="rounded-xl border border-decorative bg-surface-panel p-3">
        <DateRangePicker initialFrom={from} initialTo={to} />
        <p className="muted text-xs mt-2">
          Kỳ đang xem: <b>{from}</b> → <b>{to}</b> · MỌI số dưới đây tính trong kỳ này.
        </p>
      </section>

      {/* KPI · TỔNG kỳ (chỉ VND đã cộng — nhãn rõ, KHÔNG bịa số) */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="rounded-xl border border-decorative bg-surface-panel p-3">
          <div className="text-xs text-secondary">Tổng chi VNĐ</div>
          <div className="text-lg font-bold tabular-nums">{fmtVnd(totalVnd)}</div>
        </div>
        <div className="rounded-xl border border-decorative bg-surface-panel p-3">
          <div className="text-xs text-secondary">Tổng chi USD (đã quy)</div>
          <div className="text-lg font-bold tabular-nums">{fmtUsd(totalUsd)}</div>
        </div>
        <div className="rounded-xl border border-decorative bg-surface-panel p-3">
          <div className="text-xs text-secondary">Ứng cá nhân · VNĐ (D117)</div>
          <div className="text-lg font-bold tabular-nums">{fmtVnd(totalAdvanceVnd)}</div>
        </div>
        <div className="rounded-xl border border-decorative bg-surface-panel p-3">
          <div className="text-xs text-secondary">Loại khỏi quỹ · VNĐ (D30b)</div>
          <div className="text-lg font-bold tabular-nums">{fmtVnd(totalExcludeVnd)}</div>
        </div>
      </section>

      {nonConvertibleCount > 0 && (
        <section className="rounded-xl border border-status-warn-line bg-status-warn-bg p-3 text-xs text-status-warn-fg">
          <b>CẢNH BÁO:</b> có {nonConvertibleCount} dòng chi ngoài VND CHƯA có
          {' '}<code>amountUsd</code>{' '}
          — không quy đổi được (bịa là <b>vỡ CANON v2</b>). Loại tiền gặp: {[...currenciesSeen].join(', ')}.
        </section>
      )}

      {/* Phân tích theo DANH MỤC */}
      <section className="rounded-xl border border-decorative bg-surface-panel p-4 overflow-x-auto">
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-semibold">Theo danh mục</h2>
          <span className="text-xs text-secondary">{catList.length} nhóm · kỳ {from} → {to}</span>
        </div>
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-decorative text-secondary text-xs uppercase tracking-wide">
              <th className="text-left px-2 py-2">Danh mục</th>
              <th className="text-right px-2 py-2">Số dòng</th>
              <th className="text-right px-2 py-2">Tổng VNĐ</th>
              <th className="text-right px-2 py-2">Tổng USD</th>
              <th className="text-right px-2 py-2">Ứng CN · VNĐ</th>
              <th className="text-right px-2 py-2">Loại khỏi quỹ · VNĐ</th>
            </tr>
          </thead>
          <tbody>
            {catList.length === 0 ? (
              <tr><td colSpan={6} className="text-center py-3 text-secondary">Chưa có khoản chi nào trong kỳ.</td></tr>
            ) : catList.map((c) => (
              <tr key={c.category} className="border-b border-decorative last:border-0">
                <td className="text-left px-2 py-1.5">{c.category}</td>
                <td className="text-right px-2 py-1.5 tabular-nums">{c.count}</td>
                <td className="text-right px-2 py-1.5 tabular-nums">{fmtVnd(c.vnd)}</td>
                <td className="text-right px-2 py-1.5 tabular-nums">{fmtUsd(c.usd)}</td>
                <td className="text-right px-2 py-1.5 tabular-nums">{fmtVnd(c.advanceVnd)}</td>
                <td className="text-right px-2 py-1.5 tabular-nums">{fmtVnd(c.excludeVnd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Phân tích theo THÁNG */}
      <section className="rounded-xl border border-decorative bg-surface-panel p-4 overflow-x-auto">
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-semibold">Theo tháng</h2>
          <span className="text-xs text-secondary">{monList.length} tháng trong kỳ</span>
        </div>
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-decorative text-secondary text-xs uppercase tracking-wide">
              <th className="text-left px-2 py-2">Tháng</th>
              <th className="text-right px-2 py-2">Số dòng</th>
              <th className="text-right px-2 py-2">Tổng VNĐ</th>
              <th className="text-right px-2 py-2">Tổng USD</th>
            </tr>
          </thead>
          <tbody>
            {monList.map((m) => (
              <tr key={m.month} className="border-b border-decorative last:border-0">
                <td className="text-left px-2 py-1.5 tabular-nums">{m.month}</td>
                <td className="text-right px-2 py-1.5 tabular-nums">{m.count}</td>
                <td className="text-right px-2 py-1.5 tabular-nums">{fmtVnd(m.vnd)}</td>
                <td className="text-right px-2 py-1.5 tabular-nums">{fmtUsd(m.usd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Sổ nhập tại chỗ · dùng lại ExpenseLedger K4c (LUẬT MẸ) */}
      <section className="rounded-xl border border-decorative bg-surface-panel p-4">
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-semibold">Sổ nhập chi phí</h2>
          <span className="text-xs text-secondary">Ergonomic phím tắt: Enter=lưu · Esc=huỷ · Tab=ô kế</span>
        </div>
        <ExpensesClient
          initialRows={serialize(expenseRows)}
          categories={inputs.categories}
          founders={inputs.founderOptions}
          canWrite={canWrite}
        />
      </section>
    </div>
  );
}

// P6 Treasury — Module contracts (types.ts).
// Public interfaces for the module — consumers should import from here, not from prisma directly.

export type Money = {
  amount: number;
  currency: string;
  usd?: number | null;
  rateUsd?: number | null;
};

// K4 · FUND v2 (D114 · 17/08): bỏ contributor text tự do → contributorUserId (soft FK).
// Server BẮT BUỘC kiểm contributorUserId đúng là FOUNDER+ của workspace đang đứng
// (Membership.role='FOUNDER'). Xem /api/treasury/fund POST.
export type FundContributionInput = {
  date: string;                    // "YYYY-MM-DD"
  amount: number;
  currency?: string;               // default 'VND'
  contributorUserId: number | null;
  rateUsd?: number | null;
  note?: string | null;
  workspaceId?: number | null;
  createdById?: number | null;
};

// K4 · FUND v2 · M10 · ProfitSplit input (D38 · D72 · D114f · 17/08).
// amount = VNĐ (Jason chốt PASS ACK 5.3 · không currencyId).
// toCapital=true ⇒ suy ra vào Quỹ Giữ; toCapital=false ⇒ chia về túi, chưa góp.
export type ProfitSplitInput = {
  workspaceId: number;
  month: string;                   // "YYYY-MM"
  contributorUserId: number;
  amount: number;                  // VNĐ
  toCapital: boolean;
  note?: string | null;
  createdById?: number | null;
};

export type ExpenseInput = {
  date: string;
  category: string;
  description: string;
  amount: number;
  currency?: string;
  amountUsd?: number | null;
  rateUsd?: number | null;
  paidBy: string;
  // K4c · D117 · SOFT FK · đường ghi MỚI luôn set.
  paidByUserId?: number | null;
  // K4c · D117(a) · true ⇒ Quỹ Giữ SUY RA cộng khoản này (không đẻ FundContribution).
  isPersonalAdvance?: boolean;
  // K5a · D30b · D117(c) · true ⇒ KHÔNG trừ vào lãi/lỗ quỹ chung — CHỈ cho đầu
  // tư tài sản (PC · cộng đồng). Lương KHÔNG được tick (D30b: sheet xếp lương
  // vào "không trừ quỹ" là ghi tạm, đã bị D30b đảo). Cờ VUÔNG GÓC với
  // isPersonalAdvance — hai cờ độc lập bật/tắt. CẤM gộp vào một biểu thức.
  excludeFromFund?: boolean;
  affiliateOfferId?: number | null;
  note?: string | null;
  workspaceId?: number | null;
  createdById?: number | null;
};

// K3a-v2 · 5 vế đợt nạp (SHEET §1). Writer nhận 4 input, 2 vế suy ra (không lưu).
//   amount        = lượng ĐÍCH (Quỹ Ads landed), in `currency`
//   amountSource  = lượng NGUỒN (Tiền Chuyển sent — includes phí), in `currency`
//   currencyId    = FK Currency (khoá SoT)
//   currency      = code (denorm — resolved từ currencyId ở writer)
//   rateVndPerUnit = ₫ per 1 đơn vị (nhập tay từng đợt)
// accountType whitelist DB CHECK: 'Invoice' | 'Ngưỡng' (D88)
// K-TOPUP-CRUD-α+ (2026-09-05 · D354 · MULTI:3):
//   · affiliateOfferId now `number | null` — Dự án tùy chọn (vế iii).
//   · destinationAccountId added — nơi giữ tiền FK (vế ii · D058 · D041).
export type CampaignTopupInput = {
  date: string;
  affiliateOfferId: number | null;
  destinationAccountId?: number | null;
  cid?: string | null;
  accountType?: string; // Taxonomy kind='ACCOUNT_TYPE' — validate ở writer/API (D90 · V-FIX-1)
  amount: number;
  amountSource?: number | null;
  currency?: string;
  currencyId?: number | null;
  rateVndPerUnit?: number | null;
  status?: string;
  fundContributionId?: number | null;
  paidBy?: string | null;
  note?: string | null;
  workspaceId?: number | null;
  createdById?: number | null;
};

export type PrepaidCardInput = {
  label: string;
  bin?: string | null;
  last4?: string | null;
  numberPlain?: string | null;     // will be encrypted before storage
  expiry?: string | null;
  cvcPlain?: string | null;        // will be encrypted before storage — see PCI warning
  brand?: string | null;
  status?: string;
  note?: string | null;
  workspaceId?: number | null;
  createdById?: number | null;
};

export type CardAssignmentInput = {
  cardId: number;
  employeeId: number;
  note?: string | null;
};

export type CashFlowSummary = {
  totalContributionsUsd: number;
  totalExpensesUsd: number;
  totalTopupsUsd: number;
  totalCommissionsUsd: number;    // pulled from CommissionEntry
  netBalanceUsd: number;
  // D142 · V1 · Tầng 0 KPI Fund dùng VNĐ (Jason mở màn: quỹ 22M VNĐ hiện $0).
  // Công thức GIỮ NGUYÊN (④): netBalanceVnd = Σ góp − Σ chi − Σ TT VNĐ − Σ commission.
  // Đường tính đi qua `fund-kpi-vnd.mjs` (KHÔNG qua `amountToUsd`).
  totalContributionsVnd: number;
  totalExpensesVnd: number;
  totalTopupsVnd: number;          // Σ (amountSource × rateVndPerUnit) — TT VNĐ suy ra
  totalCommissionsVnd: number;     // chỉ commission currency='VND' (non-VND ⇒ đếm ở dưới)
  netBalanceVnd: number;
  byMonth: Array<{ month: string; contributionsUsd: number; expensesUsd: number; topupsUsd: number }>;
  currencyBreakdown: Record<string, { contributions: number; expenses: number; topups: number }>;
  // H3 (2026-08-03): currencies whose commission entries could not be converted
  // because Wise rate lookup failed. Non-empty → UI should surface a warning so
  // users know some commission income is missing from totalCommissionsUsd.
  commissionRatesMissing: string[];
  // K3a-v2 · V-FIX-2: topup có currency ≠ 'USD' được bỏ ngoài totalTopupsUsd
  // (không suy đoán USDT/USDC/EUR/GBP ~ USD 1:1 — E8 đã cấm). UI hiện cảnh báo để
  // người dùng biết phải dùng `rateOfMonth` cho vế VNĐ chính xác.
  topupsNonUsdByCurrency: Record<string, number>;
  // D142 · V2 · dùng lại KHUÔN topupsNonUsdByCurrency (RULE-3 · CẤM bộ đếm thứ
  // hai) cho contrib/expense: null từ `amountToUsd` ⇒ cộng vào đây, KHÔNG `?? 0`.
  contributionsNonUsdByCurrency: Record<string, number>;
  expensesNonUsdByCurrency: Record<string, number>;
  // D142 · V1 · VND side counters (cùng khuôn).
  contributionsNonVndByCurrency: Record<string, number>;
  expensesNonVndByCurrency: Record<string, number>;
  topupsMissingVndRateCount: number;   // đợt nạp thiếu amountSource hoặc rateVndPerUnit
  commissionsNonVndByCurrency: Record<string, number>;
};

'use client';

type Option = { id: number; name: string; code?: string };

const STATUS = ['', 'OK', 'PAYMENT_DUE_SOON', 'PAYMENT_ISSUE', 'SUSPENDED', 'CANCELLED', 'LIMITED', 'NO_DATA', 'SYNC_ERROR'];
export const STATUS_LABEL: Record<string, string> = {
  '': 'All statuses', OK: 'OK', PAYMENT_DUE_SOON: 'Sắp đến hạn', PAYMENT_ISSUE: 'Lỗi thanh toán',
  SUSPENDED: 'Bị khoá', CANCELLED: 'Đã huỷ · chờ hoàn', LIMITED: 'Giới hạn', NO_DATA: 'Chưa sync', SYNC_ERROR: 'Sync lỗi',
};

export default function AccountsFilter({ employees, countries, accountTypes, sp }: {
  employees: Option[]; countries: string[]; accountTypes: string[];
  sp: { q?: string; status?: string; employee?: string; country?: string; type?: string; hideZero?: string; at?: string };
}) {
  return (
    <form method="GET" className="card p-3 flex gap-2 flex-wrap items-center">
      <input name="q" defaultValue={sp.q || ''} placeholder="Tìm CID hoặc tên tài khoản…" className="lp-input flex-1" style={{ minWidth: 240 }} />
      <select name="status" defaultValue={sp.status || ''} className="lp-input" style={{ width: 160 }}>
        {STATUS.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
      </select>
      <select name="employee" defaultValue={sp.employee || ''} className="lp-input" style={{ width: 160 }}>
        <option value="">All employees</option>
        {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
      </select>
      {countries.length > 0 && (
        <select name="country" defaultValue={sp.country || ''} className="lp-input" style={{ width: 140 }}>
          <option value="">All countries</option>
          {countries.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      )}
      <select name="type" defaultValue={sp.type || ''} className="lp-input" style={{ width: 140 }}>
        <option value="">All types</option>
        <option value="mcc">MCC (Manager)</option>
        <option value="standard">Standard</option>
      </select>
      {/* K5b · V0 · D127a·c · Filter Loại TK. 'null' = chưa phân loại (tường minh).
          Danh sách MỞ đọc từ Taxonomy(ACCOUNT_TYPE) — CẤM hằng (D90 · guard K7a-v2). */}
      <select name="at" defaultValue={sp.at || ''} className="lp-input" style={{ width: 160 }} title="Loại TK — Invoice · Ngưỡng · … (Taxonomy MỞ · D90)">
        <option value="">All account types</option>
        <option value="null">(Chưa phân loại)</option>
        {accountTypes.map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
      <label className="flex items-center gap-1 text-xs muted" title="Ẩn CID có spendTotal + campaignsCost + totalSpendAmount đều = 0 hoặc null">
        <input type="checkbox" className="lp-checkbox" name="hideZero" value="1" defaultChecked={sp.hideZero === '1'} />
        Ẩn zero-spend
      </label>
      <button className="lp-btn lp-btn-primary">Lọc</button>
      <a href="/accounts" className="lp-btn flex items-center">Clear</a>
    </form>
  );
}

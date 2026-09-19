'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Badge from '@/components/Badge';
import { fmtMoney, relTime } from '@/lib/format';
import { useCurrencyMode } from '@/lib/currency-mode';
import { Icon } from '@/components/shell/icons';
import SharedSortableTh from '@/components/table/SortableTh';
import { MONEY_LABELS } from '@/lib/field-registry';

type Row = {
  id: number; cid: string; accountName: string | null; currency: string | null;
  // K5b · V0 · D127a·c · Loại TK per-CID (TKCN · MCC · Invoice · … · D257 — DANH SÁCH MỞ D90)
  // khoá quy đổi tiền theo tháng (rate.ts). null ⇒ chưa gán ⇒ loại khỏi tổng VNĐ (D127b).
  accountType: string | null;
  // §ACCTYPE-2AXIS · V5 (D260 · 25/08) — trục Trách nhiệm thanh toán:
  //   'Ngưỡng' | 'Thanh Toán Đầy Đủ' | null (bảng mã đóng · pay-responsibility.mjs).
  // Quyết cách tính Bonus ở writer AOS Sheet — NULL sau backfill = bất thường.
  payResponsibility: string | null;
  computedStatus: string | null;
  balanceAmount: number | null; currentThresholdAmount: number | null; totalSpendAmount: number | null;
  billingDate: string | null; billingRemainingDays: number | null;
  paymentMethodType: string | null; paymentMethodLast4: string | null;
  lastSyncAt: string | Date | null;
  loginEmail: { loginEmail: string } | null;
  assignedEmployee: { name: string } | null;
  // IA/N1b-1 (2026-08-12) · cột Offer (§4.5c) — chỉ hiển thị, không bulk gán.
  affiliateOffer: { id: number; offerName: string } | null;
  _count: { campaigns: number };
  // v1.0.108 Expert fields:
  country?: string | null;
  isManager?: boolean | null;
  alertsTotal?: number | null;
  businessName?: string | null;
  uniqueDomains?: string | null;      // JSON string
  spendTotal?: number | null;
  paymentsTotal?: number | null;
  timezone?: string | null;
  // AU3 (2026-08-02) — USD-frozen columns for currency mode swap:
  balanceAmountUsd?: number | null;
  spendTotalUsd?: number | null;
  paymentsTotalUsd?: number | null;
  netCostUsd?: number | null;
  convRateUsd?: number | null;
};

// AU3 helper — pick native or USD value based on mode. When mode=usd and USD null (Wise fail),
// returns { value: native, currency: native, muted: true } so cell still shows something with a marker.
// Prisma Decimal coerced via Number() (has valueOf that returns number).
function toNum(v: unknown): number | null {
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
function pickMoney(
  mode: 'native' | 'usd',
  native: unknown,
  usd: unknown,
  nativeCurrency: string | null,
): { value: number | null; currency: string | null; muted: boolean } {
  const n = toNum(native);
  const u = toNum(usd);
  if (mode === 'usd' && u != null) return { value: u, currency: 'USD', muted: false };
  if (mode === 'usd' && u == null && n != null) {
    // Wise fail — fallback to native but flag muted so ops know USD unavailable
    return { value: n, currency: nativeCurrency, muted: true };
  }
  return { value: n, currency: nativeCurrency, muted: false };
}

const VIEW_MODE_KEY = 'lp-accounts-view';
type ViewMode = 'standard' | 'expert';

function parseDomains(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const p = JSON.parse(raw);
    return Array.isArray(p) ? p.slice(0, 3) : [];
  } catch { return []; }
}

type Option = { id: number; name: string; code?: string };

export default function AccountsTableClient({
  rows, employees, accountTypes, canWrite, canDelete, canAssignAccountType, canAssignPayResponsibility, queryString,
}: {
  rows: Row[]; employees: Option[]; accountTypes: string[]; canWrite: boolean; canDelete: boolean; canAssignAccountType: boolean; canAssignPayResponsibility: boolean; queryString: string;
}) {
  const router = useRouter();
  const { mode: currencyMode } = useCurrencyMode();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [pickEmployee, setPickEmployee] = useState('');
  // K5b · V0 · '' = chưa chọn; '__NULL__' = bỏ gán (map sang value=null khi POST);
  // còn lại là value từ Taxonomy(ACCOUNT_TYPE) — CẤM hằng danh sách trong code.
  const [pickAccountType, setPickAccountType] = useState('');
  // §ACCTYPE-2AXIS · V5 · '' = chưa chọn; '__NULL__' = bỏ gán; còn lại 'Ngưỡng' hoặc
  // 'Thanh Toán Đầy Đủ' (bảng mã ĐÓNG · pay-responsibility.mjs · D260). Nếu bulk
  // bar dùng chức năng "Áp dụng Loại TK" cho CID chưa có trục, dùng biến này gửi
  // kèm body.responsibility (D203 vế client — server đòi lại nếu thiếu).
  const [pickPayResponsibility, setPickPayResponsibility] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('standard');
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(VIEW_MODE_KEY);
      if (saved === 'expert' || saved === 'standard') setViewMode(saved);
    } catch { /* ignore */ }
  }, []);
  function changeView(m: ViewMode) {
    setViewMode(m);
    try { localStorage.setItem(VIEW_MODE_KEY, m); } catch { /* ignore */ }
  }
  function toggleSort(key: string) {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  }
  const sortedRows = useMemo(() => {
    if (!sortKey) return rows;
    const dir = sortDir === 'asc' ? 1 : -1;
    // AU3 (2026-08-02) — money-column sort respects currency mode.
    // In USD mode, sort by USD-frozen columns (cross-currency comparable).
    // In native mode, sort by native (KRW 106870 > USD 500 arithmetically — user aware).
    const get = (r: Row): unknown => {
      switch (sortKey) {
        case 'cid': return r.cid;
        case 'accountName': return r.accountName || '';
        case 'businessName': return r.businessName || '';
        case 'currency': return r.currency || '';
        case 'country': return r.country || '';
        case 'balance':       return currencyMode === 'usd' ? (r.balanceAmountUsd ?? -1) : (r.balanceAmount || 0);
        case 'threshold':     return r.currentThresholdAmount || 0; // no USD counterpart
        case 'totalSpend':    return currencyMode === 'usd' ? (r.spendTotalUsd    ?? -1) : (r.totalSpendAmount || 0);
        case 'spendTotal':    return currencyMode === 'usd' ? (r.spendTotalUsd    ?? -1) : (r.spendTotal || 0);
        case 'paymentsTotal': return currencyMode === 'usd' ? (r.paymentsTotalUsd ?? -1) : (r.paymentsTotal || 0);
        case 'alertsTotal': return r.alertsTotal || 0;
        case 'camps': return r._count.campaigns || 0;
        case 'lastSync': return r.lastSyncAt ? new Date(r.lastSyncAt).getTime() : 0;
        case 'billing': return r.billingDate || '';
        case 'isManager': return r.isManager ? 1 : 0;
        default: return '';
      }
    };
    return [...rows].sort((a, b) => {
      const va = get(a);
      const vb = get(b);
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
      return String(va).localeCompare(String(vb)) * dir;
    });
  }, [rows, sortKey, sortDir, currencyMode]);

  function SortableTh({ label, sortId, className }: { label: string; sortId: string; className?: string }) {
    return (
      <SharedSortableTh
        label={label}
        sortId={sortId}
        className={className}
        activeKey={sortKey}
        activeDir={sortDir}
        onToggle={toggleSort}
      />
    );
  }

  const allVisible = rows.map((r) => r.cid);
  const allSelected = allVisible.length > 0 && allVisible.every((c) => selected.has(c));

  function toggle(cid: string) {
    const next = new Set(selected);
    if (next.has(cid)) next.delete(cid); else next.add(cid);
    setSelected(next);
  }

  function toggleAll() {
    if (allSelected) setSelected(new Set());
    else setSelected(new Set(allVisible));
  }

  async function bulk(action: string, value?: unknown, extra?: Record<string, unknown>) {
    if (selected.size === 0) return;
    setBusy(true);
    const res = await fetch('/api/accounts/bulk', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cids: [...selected], action, value, ...extra }),
    });
    const j = await res.json();
    setBusy(false);
    if (res.ok) {
      setMsg({ text: `Đã update ${j.affected} CID${j.skipped?.length ? ` (skip ${j.skipped.length})` : ''}`, ok: true });
      setSelected(new Set());
      setPickEmployee('');
      setPickAccountType('');
      setPickPayResponsibility('');
      router.refresh();
    } else setMsg({ text: j.error || 'Lỗi', ok: false });
  }

  async function bulkDelete() {
    if (!confirm(`Xoá ${selected.size} CID? Hành động này không reverse được.`)) return;
    await bulk('delete');
  }

  async function bulkNote() {
    const note = prompt('Note áp dụng cho tất cả CID đã chọn (để trống = clear):');
    if (note === null) return;
    await bulk('set-note', note || null);
  }

  const exportUrl = `/api/export/accounts${queryString ? '?' + queryString : ''}`;
  const isExpert = viewMode === 'expert';
  // IA/N0 (2026-08-12): Project column removed → 14→13 base cols (canWrite 15→14).
  // IA/N1b-1 (2026-08-12): cột Offer thêm lại (§4.5c) → 13→14 base cols
  // (canWrite 14→15). KHÔNG phải bê cột Project cũ (Project model gỡ) —
  // đây là cột mới đọc GoogleAdsAccount.affiliateOffer.
  // K5b · V0 · +1 cột Loại TK cho MỌI vai → 15→16 base cols (canWrite 16→17).
  // §ACCTYPE-2AXIS · V5 · +1 cột Trách nhiệm cho MỌI vai → 16→17 base cols (canWrite 17→18).
  const colSpan = (canWrite ? 17 : 16) + (isExpert ? 7 : 0);

  return (
    <>
      {selected.size > 0 && canWrite && (
        <div className="card p-3 mb-3 flex items-center gap-2 flex-wrap" style={{ borderColor: 'var(--ink)' }}>
          <span className="text-sm font-semibold">{selected.size} đã chọn</span>
          <select className="lp-input" value={pickEmployee} onChange={(e) => setPickEmployee(e.target.value)} style={{ height: 32, width: 180 }} disabled={busy}>
            <option value="">— Employee —</option>
            <option value="null">(bỏ gán)</option>
            {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
          <button className="lp-btn" disabled={busy || !pickEmployee} onClick={() => bulk('assign-employee', pickEmployee === 'null' ? null : Number(pickEmployee))}>Áp dụng employee</button>

          <button className="lp-btn" disabled={busy} onClick={bulkNote}>Set note</button>
          <button className="lp-btn" disabled={busy} onClick={() => bulk('recompute-status')}>Recompute status</button>
          {/* K5b · V0 · D127 · Gán Loại TK HÀNG LOẠT (FOUNDER+ · quyết định ở API).
              Client cũng ẩn khi không có quyền để không dụ nhấn nhầm; server luôn
              là bức tường thật (M3b · D124a). Giá trị từ Taxonomy MỞ (D90). */}
          {canAssignAccountType && (
            <>
              <select className="lp-input" value={pickAccountType} onChange={(e) => setPickAccountType(e.target.value)} style={{ height: 32, width: 160 }} disabled={busy} title="Loại TK — khoá quy đổi tiền per-CID (rate.ts)">
                <option value="">— Loại TK —</option>
                <option value="__NULL__">(bỏ gán)</option>
                {accountTypes.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              <button
                className="lp-btn"
                disabled={busy || !pickAccountType}
                onClick={() => bulk(
                  'assign-account-type',
                  pickAccountType === '__NULL__' ? null : pickAccountType,
                  // §ACCTYPE-2AXIS · V5 · D203 · Đính kèm khi có — server chỉ đọc
                  // nếu selected có CID payResponsibility=NULL, không thì bỏ qua.
                  pickPayResponsibility && pickPayResponsibility !== '__NULL__'
                    ? { responsibility: pickPayResponsibility }
                    : undefined,
                )}
                title={pickAccountType ? `Gán ${pickAccountType === '__NULL__' ? '(bỏ gán)' : pickAccountType} cho ${selected.size} CID` : 'Chọn Loại TK trước'}
              >
                Áp dụng Loại TK
              </button>
            </>
          )}
          {/* §ACCTYPE-2AXIS · V5 (D260 · 25/08) · Gán Trách nhiệm thanh toán HÀNG LOẠT.
              Bảng mã ĐÓNG 2 giá trị (pay-responsibility.mjs) — CẤM hằng trong JSX,
              nhưng đây là nghiệp vụ CANON (D203 vế client + server đối xứng). */}
          {canAssignPayResponsibility && (
            <>
              <select className="lp-input" value={pickPayResponsibility} onChange={(e) => setPickPayResponsibility(e.target.value)} style={{ height: 32, width: 200 }} disabled={busy} title="Trách nhiệm thanh toán — quyết cách tính Bonus (writer AOS Sheet · D260)">
                <option value="">— Trách nhiệm —</option>
                <option value="__NULL__">(bỏ gán)</option>
                <option value="Ngưỡng">Ngưỡng</option>
                <option value="Thanh Toán Đầy Đủ">Thanh Toán Đầy Đủ</option>
              </select>
              <button
                className="lp-btn"
                disabled={busy || !pickPayResponsibility}
                onClick={() => bulk('assign-pay-responsibility', pickPayResponsibility === '__NULL__' ? null : pickPayResponsibility)}
                title={pickPayResponsibility ? `Gán trục ${pickPayResponsibility === '__NULL__' ? '(bỏ gán)' : pickPayResponsibility} cho ${selected.size} CID` : 'Chọn Trách nhiệm trước'}
              >
                Áp dụng Trách nhiệm
              </button>
            </>
          )}
          {canDelete && <button className="lp-btn" disabled={busy} style={{ color: 'var(--data-neg)' }} onClick={bulkDelete}>Xoá</button>}

          <div className="flex-1" />
          <button className="lp-btn" onClick={() => setSelected(new Set())} disabled={busy}>Huỷ chọn</button>
          {msg && <span className="text-xs" style={{ color: msg.ok ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{msg.text}</span>}
        </div>
      )}

      <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
        <span className="text-xs muted">{rows.length} tài khoản hiển thị {selected.size > 0 && `· ${selected.size} chọn`}</span>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded border" style={{ borderColor: 'var(--border-decorative)', overflow: 'hidden' }}>
            <button
              onClick={() => changeView('standard')}
              className="text-xs px-3 py-1"
              style={{
                background: !isExpert ? 'var(--ink)' : 'transparent',
                color: !isExpert ? 'var(--surface-panel)' : 'var(--muted)',
                border: 0, cursor: 'pointer',
              }}
              title="14 cột — ops daily"
            >Standard</button>
            <button
              onClick={() => changeView('expert')}
              className="text-xs px-3 py-1"
              style={{
                background: isExpert ? 'var(--ink)' : 'transparent',
                color: isExpert ? 'var(--surface-panel)' : 'var(--muted)',
                border: 0, cursor: 'pointer',
              }}
              title="+ Country, Manager, Business, Domain, Spend/Payments, Alerts. Scroll ngang."
            >Expert</button>
          </div>
          <a href={exportUrl} className="lp-btn" style={{ height: 30, padding: '0 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Icon name="download" size={12} /> Export XLSX{queryString && ' (theo filter)'}
          </a>
        </div>
      </div>

      <div className="card" style={{ overflow: 'auto' }}>
        <table className="lp-table">
          <thead>
            <tr>
              {canWrite && (
                <th style={{ width: 32 }}>
                  <input type="checkbox" className="lp-checkbox" checked={allSelected} onChange={toggleAll} />
                </th>
              )}
              <th>Status</th>
              <SortableTh label="CID" sortId="cid" />
              {isExpert && <SortableTh label="Type" sortId="isManager" />}
              <SortableTh label="Account" sortId="accountName" />
              {isExpert && <SortableTh label="Business" sortId="businessName" />}
              <th>Login email</th>
              {/* IA/N1b-1 · cột Offer §4.5c — giữa Login email và Employee */}
              <th>Offer</th>
              <th>Employee</th>
              {isExpert && <SortableTh label="Country" sortId="country" />}
              <SortableTh label="Currency" sortId="currency" />
              {/* K5b · V0 · D127a·c · Cột Loại TK — luôn hiện cho mọi vai (đọc), gán
                  chỉ FOUNDER+ ở thanh bulk. CID chưa gán hiện nhãn cảnh báo. */}
              <th title="Loại TK — khoá quy đổi tiền per-CID (Taxonomy MỞ · D90)">Loại TK</th>
              {/* §ACCTYPE-2AXIS · V5 (D260 · 25/08) — cột Trách nhiệm thanh toán. Cùng
                  luật: luôn hiện, gán FOUNDER+ ở thanh bulk. Bảng mã ĐÓNG 2 giá trị. */}
              <th title="Trách nhiệm thanh toán — quyết cách tính Bonus (writer AOS Sheet · D260)">Trách nhiệm</th>
              {isExpert && <th>Timezone</th>}
              <SortableTh label="Balance" sortId="balance" />
              <SortableTh label="Threshold" sortId="threshold" />
              <SortableTh label="Total spend" sortId="totalSpend" />
              {isExpert && <SortableTh label="Spend" sortId="spendTotal" />}
              {isExpert && <SortableTh label="Payments" sortId="paymentsTotal" />}
              <SortableTh label="Billing" sortId="billing" />
              <th>Card</th>
              {isExpert && <th title="Primary landing domain">Domain</th>}
              {isExpert && <SortableTh label="Alerts" sortId="alertsTotal" />}
              <SortableTh label="Last sync" sortId="lastSync" />
              <SortableTh label="Camps" sortId="camps" />
            </tr>
          </thead>
          <tbody>
            {sortedRows.map((a) => {
              const domains = parseDomains(a.uniqueDomains);
              return (
              <tr key={a.id} style={selected.has(a.cid) ? { background: 'var(--surface)' } : undefined}>
                {canWrite && (
                  <td><input type="checkbox" className="lp-checkbox" checked={selected.has(a.cid)} onChange={() => toggle(a.cid)} /></td>
                )}
                <td><Badge status={a.computedStatus} /></td>
                <td className="font-mono text-xs"><Link href={`/accounts/${a.cid}`} className="hover:underline">{a.cid}</Link></td>
                {isExpert && (
                  <td>{a.isManager ? <span className="text-xs" style={{ background: 'var(--chart-series-8)', color: 'var(--text-on-solid)', padding: '1px 6px', borderRadius: 4 }}>MCC</span> : <span className="muted text-xs">—</span>}</td>
                )}
                <td className="font-medium">{a.accountName || '—'}</td>
                {isExpert && <td className="text-xs muted">{a.businessName || '—'}</td>}
                <td className="font-mono text-xs muted">{a.loginEmail?.loginEmail || '—'}</td>
                <td className="text-xs">
                  {a.affiliateOffer
                    ? <Link href={`/affiliate-offers/${a.affiliateOffer.id}`} className="hover:underline">{a.affiliateOffer.offerName}</Link>
                    : <span className="muted">—</span>}
                </td>
                <td>{a.assignedEmployee?.name || '—'}</td>
                {isExpert && <td className="text-xs">{a.country || '—'}</td>}
                <td>{a.currency || '—'}</td>
                {/* K5b · V0 · Cell Loại TK. Chưa gán ⇒ nhãn CẢNH BÁO (không phải '—')
                    để phân biệt "thiếu dữ liệu bắt buộc" ↔ "không áp dụng". */}
                <td className="text-xs">
                  {a.accountType ? (
                    a.accountType
                  ) : (
                    <span title={`Chưa gán · CID này sẽ KHÔNG có ${MONEY_LABELS.adsCost.label} VNĐ`} style={{ color: 'var(--data-neg)', fontStyle: 'italic' }}>chưa gán</span>
                  )}
                </td>
                {/* §ACCTYPE-2AXIS · V5 · Cell Trách nhiệm. Cùng luật với Loại TK — nhãn
                    cảnh báo cho NULL. Sau V1 backfill lẽ ra không còn ca này. */}
                <td className="text-xs">
                  {a.payResponsibility ? (
                    a.payResponsibility
                  ) : (
                    <span title="Chưa gán · CID này sẽ KHÔNG được ghi Bonus (writer AOS · D260)" style={{ color: 'var(--data-neg)', fontStyle: 'italic' }}>chưa gán</span>
                  )}
                </td>
                {isExpert && <td className="text-xs muted">{a.timezone || '—'}</td>}
                {/* AU3 (2026-08-02) — money cells swap native/USD via pickMoney per global mode. */}
                {(() => {
                  const bal = pickMoney(currencyMode, a.balanceAmount, a.balanceAmountUsd, a.currency);
                  return <td className="font-mono" style={{ color: (bal.value || 0) > 0 ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)', opacity: bal.muted ? 0.55 : 1 }} title={bal.muted ? 'USD unavailable (Wise fail) — showing native fallback' : undefined}>{fmtMoney(bal.value, bal.currency)}</td>;
                })()}
                <td className="font-mono">{fmtMoney(a.currentThresholdAmount, a.currency)}</td>
                {(() => {
                  const ts = pickMoney(currencyMode, a.totalSpendAmount, a.spendTotalUsd, a.currency);
                  return <td className="font-mono" style={{ opacity: ts.muted ? 0.55 : 1 }} title={ts.muted ? 'USD unavailable (Wise fail) — showing native fallback' : undefined}>{fmtMoney(ts.value, ts.currency)}</td>;
                })()}
                {isExpert && (() => {
                  const sp = pickMoney(currencyMode, a.spendTotal, a.spendTotalUsd, a.currency);
                  return <td className="font-mono" style={{ opacity: sp.muted ? 0.55 : 1 }} title={sp.muted ? 'USD unavailable (Wise fail)' : undefined}>{fmtMoney(sp.value, sp.currency)}</td>;
                })()}
                {isExpert && (() => {
                  const pt = pickMoney(currencyMode, a.paymentsTotal, a.paymentsTotalUsd, a.currency);
                  return <td className="font-mono" style={{ opacity: pt.muted ? 0.55 : 1 }} title={pt.muted ? 'USD unavailable (Wise fail)' : undefined}>{fmtMoney(pt.value, pt.currency)}</td>;
                })()}
                <td className="text-xs">{a.billingDate || '—'}{a.billingRemainingDays != null && <span className="muted"> ({a.billingRemainingDays}d)</span>}</td>
                <td className="text-xs">{a.paymentMethodType ? `${a.paymentMethodType} •••• ${a.paymentMethodLast4 || ''}` : '—'}</td>
                {isExpert && (
                  <td className="text-xs" title={domains.join(', ')}>
                    {domains[0] ? (
                      <a href={`https://${domains[0]}/`} target="_blank" rel="noreferrer" className="hover:underline" style={{ color: 'var(--ink)' }}>
                        {domains[0]}{domains.length > 1 ? <span className="muted"> +{domains.length - 1}</span> : null}
                      </a>
                    ) : <span className="muted">—</span>}
                  </td>
                )}
                {isExpert && (
                  <td className="text-center">
                    {a.alertsTotal ? (
                      <span className="text-xs" style={{ background: (a.alertsTotal || 0) > 0 ? 'var(--badge-bad-bg)' : 'transparent', color: (a.alertsTotal || 0) > 0 ? 'var(--text-on-solid)' : 'inherit', padding: '1px 6px', borderRadius: 4, fontFamily: 'monospace' }}>
                        {a.alertsTotal}
                      </span>
                    ) : <span className="muted text-xs">0</span>}
                  </td>
                )}
                <td className="text-xs muted">{relTime(a.lastSyncAt)}</td>
                <td className="text-center">{a._count.campaigns}</td>
              </tr>
            );})}
            {sortedRows.length === 0 && <tr><td colSpan={colSpan} className="text-center muted py-8">Không có account phù hợp filter.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

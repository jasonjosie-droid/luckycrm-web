'use client';

// K-CAMPAIGN-ESTIMATOR · block α — Bid Calculator client island.
// Toán thuần ở @/lib/estimator/bid.mjs (pure · tách biệt · D454). UI chỉ nhận
// input gõ tay + render. Tiền tệ = NHÃN-ĐƠN-VỊ (Q-EST-01 (a) · D455): chọn USD
// hoặc VNĐ, nhập + xuất cùng đơn vị, KHÔNG quy đổi FX, KHÔNG đọc Rate giá vốn.
// Formatter TỰ CHỨA (không import @/lib/format · RULES_COMMON §2).
//
// MÀU (theme-guard §1c): CHỈ đọc Tier-2 role token, KHÔNG Tier-1 (--accent-500)
// và KHÔNG raw hex. Nhấn = --nav-active-fg · viền nhấn = --focus-ring · chọn =
// --nav-active-bg/-fg · trạng thái = --status-*. Tên token trạng thái viết TĨNH
// (map đủ chữ) để guard tĩnh phân giải được — KHÔNG ghép chuỗi `var(--status-${})`.
// Component nội bộ mang tiền tố Bid* để tránh trùng symbol (k14 · D455 CurrencyToggle).

import { useMemo, useState } from 'react';
import {
  computeBid,
  LADDER_CPCS_USD,
  SENSI_CPCS_USD,
  SENSI_CONVS,
} from '@/lib/estimator/bid.mjs';
import type { BidInputs, Verdict } from '@/lib/estimator/bid.d.mts';

type Currency = 'USD' | 'VND';
type Status = 'good' | 'warn' | 'bad';

// Preset per đơn vị (điểm KHỞI ĐẦU cho người dùng sửa — KHÔNG phải dữ liệu thật).
const PRESETS: Record<Currency, Record<keyof BidInputs, string>> = {
  USD: { aov: '100', commPct: '10', convPct: '8', cancelPct: '10', cpc: '0.30', budget: '24' },
  VND: { aov: '2500000', commPct: '10', convPct: '8', cancelPct: '10', cpc: '7500', budget: '600000' },
};
const VND_SCALE = 25000; // ladder/sensitivity CPC bậc VNĐ = bậc USD × scale (giữ nghĩa)

const FIELDS: { key: keyof BidInputs; label: string; kind: 'money' | 'pct'; hint?: string }[] = [
  { key: 'aov', label: 'Giá đơn trung bình', kind: 'money' },
  { key: 'commPct', label: 'Tỉ lệ hoa hồng (%)', kind: 'pct' },
  { key: 'convPct', label: 'Tỉ lệ chuyển đổi (%)', kind: 'pct', hint: 'Chưa có data thì dùng 3%.' },
  { key: 'cancelPct', label: 'Hủy / hoàn (%)', kind: 'pct' },
  { key: 'cpc', label: 'CPC dự tính', kind: 'money', hint: 'Chỉ test lời/lỗ — không đổi giá thầu khuyến nghị.' },
  { key: 'budget', label: 'Ngân sách / ngày', kind: 'money' },
];

// Token trạng thái viết TĨNH (guard tĩnh phân giải được · orphan REV pass).
const STATUS_FG: Record<Status, string> = {
  good: 'var(--status-good-fg)',
  warn: 'var(--status-warn-fg)',
  bad: 'var(--status-bad-fg)',
};
const STATUS_BG: Record<Status, string> = {
  good: 'var(--status-good-bg)',
  warn: 'var(--status-warn-bg)',
  bad: 'var(--status-bad-bg)',
};
const STATUS_BORDER: Record<Status, string> = {
  good: 'var(--status-good-border)',
  warn: 'var(--status-warn-border)',
  bad: 'var(--status-bad-border)',
};

function makeFmt(currency: Currency) {
  const infinite = (v: number) => (v > 0 ? '∞' : v < 0 ? '−∞' : '—');
  const money = (v: number, dp = currency === 'USD' ? 2 : 0) => {
    if (!Number.isFinite(v)) return infinite(v);
    const neg = v < 0;
    const a = Math.abs(v);
    const body =
      currency === 'USD'
        ? '$' + a.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp })
        : a.toLocaleString('vi-VN', { maximumFractionDigits: 0 }) + '₫';
    return (neg ? '−' : '') + body;
  };
  const num = (v: number, dp = 1) => {
    if (!Number.isFinite(v)) return infinite(v);
    return v.toLocaleString('en-US', { maximumFractionDigits: dp });
  };
  const roas = (v: number) => (Number.isFinite(v) ? num(v, 2) + '×' : '∞');
  return { money, num, roas };
}

function verdictStatus(v: Verdict): Status {
  return v === 'LỖ' ? 'bad' : v === 'GẦN HÒA' ? 'warn' : 'good';
}

function statusStyle(s: Status): React.CSSProperties {
  return { background: STATUS_BG[s], color: STATUS_FG[s], border: `1px solid ${STATUS_BORDER[s]}` };
}

export default function BidCalculatorClient() {
  const [currency, setCurrency] = useState<Currency>('USD');
  const [form, setForm] = useState<Record<keyof BidInputs, string>>(PRESETS.USD);

  const fmt = useMemo(() => makeFmt(currency), [currency]);
  const axes = useMemo(
    () =>
      currency === 'USD'
        ? undefined
        : {
            ladderCpcs: LADDER_CPCS_USD.map((x) => x * VND_SCALE),
            sensiCpcs: SENSI_CPCS_USD.map((x) => x * VND_SCALE),
            sensiConvs: SENSI_CONVS,
          },
    [currency],
  );

  const inputs: BidInputs = {
    aov: Number(form.aov),
    commPct: Number(form.commPct),
    convPct: Number(form.convPct),
    cancelPct: Number(form.cancelPct),
    cpc: Number(form.cpc),
    budget: Number(form.budget),
  };
  const r = useMemo(() => computeBid(inputs, axes), [form, axes]); // eslint-disable-line react-hooks/exhaustive-deps

  // Trung gian chỉ để DIỄN GIẢI (không phải nguồn công thức — nguồn ở bid.mjs).
  const grossComm = Number(form.aov) * Number(form.commPct) / 100;

  function onSwitch(next: Currency) {
    if (next === currency) return;
    setCurrency(next);
    setForm(PRESETS[next]); // label-only: nạp preset đơn vị mới, KHÔNG quy đổi (D455)
  }
  function setField(key: keyof BidInputs, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  const atStatus: Status = r.at.profitPerOrder >= 0 ? 'good' : 'bad';
  const atVerdict = verdictStatus(r.at.verdict);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6" style={{ color: 'var(--fg)' }}>
      {/* Header + currency toggle */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold" style={{ color: 'var(--fg)' }}>Tính giá thầu</h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--fg-muted)' }}>
            Dự toán giá thầu PPC hòa vốn trước khi chạy chiến dịch. Nhập số liệu chương trình, xem trần &amp; mức thầu an toàn.
          </p>
        </div>
        <BidCurrencyToggle currency={currency} onSwitch={onSwitch} />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,340px)_1fr]">
        {/* Cột trái — số liệu chương trình */}
        <section className="rounded-lg p-4" style={{ background: 'var(--surface-panel)', border: '1px solid var(--border-decorative)' }}>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide" style={{ color: 'var(--fg-muted)' }}>Số liệu chương trình</h2>
          <div className="flex flex-col gap-3">
            {FIELDS.map((f) => (
              <label key={f.key} className="flex flex-col gap-1">
                <span className="text-sm" style={{ color: 'var(--fg)' }}>
                  {f.label}
                  {f.kind === 'money' && <span style={{ color: 'var(--fg-subtle)' }}> ({currency === 'USD' ? '$' : '₫'})</span>}
                </span>
                <input
                  className="lp-input tabular-nums"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step={f.kind === 'pct' ? 1 : currency === 'USD' ? 0.01 : 1000}
                  value={form[f.key]}
                  onChange={(e) => setField(f.key, e.target.value)}
                />
                {f.hint && <span className="text-xs" style={{ color: 'var(--fg-subtle)' }}>{f.hint}</span>}
              </label>
            ))}
          </div>
        </section>

        {/* Cột phải — KPI + verdict + diễn giải */}
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <BidKpiTile label="GIÁ THẦU TỐI ĐA" value={fmt.money(r.recommended)} sub="½ trần · an toàn" accent />
            <BidKpiTile label="TRẦN TUYỆT ĐỐI" value={fmt.money(r.ceiling)} sub="thầu hơn mức này = lỗ" />
            <BidKpiTile label="CLICK / ĐƠN" value={fmt.num(r.clicksPerOrder, 1)} sub={`chuyển đổi ${fmt.num(inputs.convPct, 0)}%`} />
          </div>

          {/* NẾU BẠN THẦU {cpc} */}
          <section className="rounded-lg p-4" style={{ background: 'var(--surface-panel)', border: '1px solid var(--border-decorative)' }}>
            <h2 className="mb-3 text-sm font-semibold" style={{ color: 'var(--fg-muted)' }}>
              NẾU BẠN THẦU {fmt.money(inputs.cpc)} / CLICK
            </h2>
            <div className="flex flex-wrap items-center gap-6">
              <BidMetric label="LÃI / ĐƠN" value={fmt.money(r.at.profitPerOrder)} status={atStatus} />
              <BidMetric label="ROAS" value={fmt.roas(r.at.roas)} />
              <div className="flex flex-col gap-1">
                <span className="text-xs uppercase tracking-wide" style={{ color: 'var(--fg-subtle)' }}>KẾT LUẬN</span>
                <span className="inline-flex w-fit items-center rounded-full px-3 py-1 text-sm font-semibold" style={statusStyle(atVerdict)}>
                  {r.at.verdict}
                </span>
              </div>
            </div>
            <p className="mt-3 text-sm" style={{ color: 'var(--fg-muted)' }}>{capFirst(r.at.note)}.</p>
          </section>

          {/* Vì sao ra số này */}
          <section className="rounded-lg p-4" style={{ background: 'var(--surface-panel)', border: '1px solid var(--border-decorative)' }}>
            <h2 className="mb-3 text-sm font-semibold" style={{ color: 'var(--fg-muted)' }}>Vì sao ra số này</h2>
            <ol className="flex flex-col gap-2 text-sm" style={{ color: 'var(--fg)' }}>
              <BidStep n={1}>Mỗi đơn {fmt.money(inputs.aov)} × hoa hồng {fmt.num(inputs.commPct, 0)}% = <b>{fmt.money(grossComm)}</b></BidStep>
              <BidStep n={2}>Trừ {fmt.num(inputs.cancelPct, 0)}% hủy/hoàn → hoa hồng ròng <b>{fmt.money(r.netComm)}</b></BidStep>
              <BidStep n={3}>Chuyển đổi {fmt.num(inputs.convPct, 0)}% → cần <b>{fmt.num(r.clicksPerOrder, 1)}</b> click cho 1 đơn</BidStep>
              <BidStep n={4}>Trần = {fmt.money(r.netComm)} ÷ {fmt.num(r.clicksPerOrder, 1)} click = <b>{fmt.money(r.ceiling)}</b>/click</BidStep>
              <BidStep n={5}>Giá thầu tối đa an toàn = ½ trần = <b>{fmt.money(r.recommended)}</b></BidStep>
            </ol>
          </section>
        </div>
      </div>

      {/* Bậc thang giá thầu */}
      <section className="mt-6">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide" style={{ color: 'var(--fg-muted)' }}>Bậc thang giá thầu</h2>
        <div className="lp-table-wrap rounded-lg" style={{ border: '1px solid var(--border-decorative)' }}>
          <table className="lp-table">
            <thead>
              <tr>
                <th>NẾU THẦU</th>
                <th className="text-right">CHI PHÍ / ĐƠN</th>
                <th className="text-right">LÃI / ĐƠN</th>
                <th className="text-right">ROAS</th>
                <th>KẾT LUẬN</th>
              </tr>
            </thead>
            <tbody>
              {r.ladder.map((row) => {
                const s = verdictStatus(row.verdict);
                return (
                  <tr key={row.cpc}>
                    <td className="tabular-nums">{fmt.money(row.cpc)}</td>
                    <td className="text-right tabular-nums">{fmt.money(row.costPerOrder)}</td>
                    <td className="text-right tabular-nums" style={{ color: row.profitPerOrder >= 0 ? STATUS_FG.good : STATUS_FG.bad }}>{fmt.money(row.profitPerOrder)}</td>
                    <td className="text-right tabular-nums">{fmt.roas(row.roas)}</td>
                    <td><span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold" style={statusStyle(s)}>{row.verdict}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Với ngân sách của bạn */}
      <section className="mt-6 rounded-lg p-4" style={{ background: 'var(--surface-panel)', border: '1px solid var(--border-decorative)' }}>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide" style={{ color: 'var(--fg-muted)' }}>Với ngân sách của bạn</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <BidMiniStat label="NGÂN SÁCH / NGÀY" value={fmt.money(inputs.budget)} />
          <BidMiniStat label="CLICK MUA ĐƯỢC" value={fmt.num(r.budget.clicksBought, 0)} />
          <BidMiniStat label="ĐƠN / NGÀY" value={fmt.num(r.budget.ordersPerDay, 1)} />
          <BidMiniStat label="LÃI / NGÀY" value={fmt.money(r.budget.profitPerDay)} status={r.budget.profitPerDay >= 0 ? 'good' : 'bad'} />
          <BidMiniStat label="LÃI / THÁNG" value={fmt.money(r.budget.profitPerMonth)} status={r.budget.profitPerMonth >= 0 ? 'good' : 'bad'} />
          <BidMiniStat label="GỢI Ý NGÂN SÁCH" value={fmt.money(r.budget.suggestedBudget)} sub="≈ 2 đơn/ngày" />
        </div>
      </section>

      {/* Nếu chuyển đổi / CPC khác đi — sensitivity grid */}
      <section className="mt-6">
        <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide" style={{ color: 'var(--fg-muted)' }}>Nếu chuyển đổi / CPC khác đi</h2>
        <p className="mb-2 text-xs" style={{ color: 'var(--fg-subtle)' }}>Lời/lỗ ước tính trên 100 click. Ô đỏ = lỗ, ô xanh = lời. Hàng = tỉ lệ chuyển đổi, cột = CPC.</p>
        <div className="lp-table-wrap rounded-lg" style={{ border: '1px solid var(--border-decorative)' }}>
          <table className="lp-table">
            <thead>
              <tr>
                <th>CONV \ CPC</th>
                {(axes?.sensiCpcs ?? SENSI_CPCS_USD).map((c) => (
                  <th key={c} className="text-right tabular-nums">{fmt.money(c)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(axes?.sensiConvs ?? SENSI_CONVS).map((conv, i) => (
                <tr key={conv}>
                  <td className="tabular-nums" style={{ fontWeight: 600 }}>{fmt.num(conv, 0)}%</td>
                  {r.sensitivity[i].map((cell, j) => {
                    const cs: Status = cell < 0 ? 'bad' : 'good';
                    return (
                      <td key={j} className="text-right tabular-nums" style={{ background: STATUS_BG[cs], color: STATUS_FG[cs] }}>
                        {fmt.money(cell, 0)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function BidCurrencyToggle({ currency, onSwitch }: { currency: Currency; onSwitch: (c: Currency) => void }) {
  return (
    <div className="inline-flex overflow-hidden rounded-md" style={{ border: '1px solid var(--border-decorative)' }} role="group" aria-label="Đơn vị tiền tệ">
      {(['USD', 'VND'] as Currency[]).map((c) => {
        const active = c === currency;
        return (
          <button
            key={c}
            type="button"
            onClick={() => onSwitch(c)}
            aria-pressed={active}
            className="px-4 py-1.5 text-sm font-semibold"
            style={
              active
                ? { background: 'var(--nav-active-bg)', color: 'var(--nav-active-fg)' }
                : { background: 'var(--surface-panel)', color: 'var(--fg-muted)' }
            }
          >
            {c === 'VND' ? 'VNĐ' : 'USD'}
          </button>
        );
      })}
    </div>
  );
}

function BidKpiTile({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: boolean }) {
  return (
    <div
      className="rounded-lg p-4"
      style={{
        background: 'var(--surface-panel)',
        border: `1px solid ${accent ? 'var(--focus-ring)' : 'var(--border-decorative)'}`,
      }}
    >
      <div className="text-xs uppercase tracking-wide" style={{ color: 'var(--fg-subtle)' }}>{label}</div>
      <div className="mt-1 text-2xl font-bold tabular-nums" style={{ color: accent ? 'var(--nav-active-fg)' : 'var(--fg)' }}>{value}</div>
      {sub && <div className="mt-0.5 text-xs" style={{ color: 'var(--fg-subtle)' }}>{sub}</div>}
    </div>
  );
}

function BidMetric({ label, value, status }: { label: string; value: string; status?: Status }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs uppercase tracking-wide" style={{ color: 'var(--fg-subtle)' }}>{label}</span>
      <span className="text-xl font-bold tabular-nums" style={{ color: status ? STATUS_FG[status] : 'var(--fg)' }}>{value}</span>
    </div>
  );
}

function BidMiniStat({ label, value, sub, status }: { label: string; value: string; sub?: string; status?: Status }) {
  return (
    <div className="rounded-md p-3" style={{ background: 'var(--surface-raised)', border: '1px solid var(--border-decorative)' }}>
      <div className="text-xs uppercase tracking-wide" style={{ color: 'var(--fg-subtle)' }}>{label}</div>
      <div className="mt-1 text-lg font-semibold tabular-nums" style={{ color: status ? STATUS_FG[status] : 'var(--fg)' }}>{value}</div>
      {sub && <div className="text-xs" style={{ color: 'var(--fg-subtle)' }}>{sub}</div>}
    </div>
  );
}

function BidStep({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2">
      <span
        className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full text-xs font-bold"
        style={{ background: 'var(--nav-active-bg)', color: 'var(--nav-active-fg)' }}
      >
        {n}
      </span>
      <span>{children}</span>
    </li>
  );
}

function capFirst(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

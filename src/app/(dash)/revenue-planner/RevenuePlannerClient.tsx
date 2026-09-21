'use client';
// K-CAMPAIGN-ESTIMATOR · β · Revenue Planner client island.
// NOTE D454 TÁCH BIỆT: 100% client compute via computeRevenue, no LKCRM data / prisma / API.
// NOTE D455: USD/VNĐ label-only unit selector (no FX conversion); each unit has its own presets.
// NOTE Self-contained formatter (no @/lib/format). Colors from existing globals.css tokens (0 new token).
import { useMemo, useState } from 'react';
import { computeRevenue } from '@/lib/estimator/revenue.mjs';

type Currency = 'USD' | 'VND';
type Field = 'winners' | 'profitOrder' | 'ordersDay' | 'winPct' | 'testBudget';
type Inputs = Record<Field, number>;

const PRESETS: Record<Currency, Inputs> = {
  USD: { winners: 10, profitOrder: 5, ordersDay: 1.5, winPct: 25, testBudget: 20 },
  VND: { winners: 10, profitOrder: 125000, ordersDay: 1.5, winPct: 25, testBudget: 500000 },
};

type Range = { min: number; max: number; step: number };
type FieldCfg = {
  label: string;
  hint: string;
  money?: boolean;
  pct?: boolean;
  usd?: Range;
  vnd?: Range;
  plain?: Range;
};

const FIELDS: Record<Field, FieldCfg> = {
  winners: {
    label: 'Số chương trình thắng giữ',
    hint: 'Số chương trình “thắng” bạn dự định giữ lại và nhân rộng.',
    plain: { min: 1, max: 50, step: 1 },
  },
  profitOrder: {
    label: 'Lãi mỗi đơn',
    hint: 'Lợi nhuận ròng trung bình trên mỗi đơn (sau hoa hồng, trừ hủy).',
    money: true,
    usd: { min: 0.1, max: 100, step: 0.1 },
    vnd: { min: 2500, max: 2500000, step: 2500 },
  },
  ordersDay: {
    label: 'Đơn/ngày mỗi chương trình',
    hint: 'Số đơn mỗi ngày mà một chương trình thắng mang lại.',
    plain: { min: 0.5, max: 20, step: 0.5 },
  },
  winPct: {
    label: 'Tỉ lệ thắng (%)',
    hint: 'Trong số chương trình đem test, bao nhiêu phần trăm trở thành “thắng”.',
    pct: true,
    plain: { min: 5, max: 60, step: 1 },
  },
  testBudget: {
    label: 'Ngân sách test mỗi CT',
    hint: 'Số tiền đốt để test một chương trình trước khi biết thắng hay thua.',
    money: true,
    usd: { min: 10, max: 150, step: 1 },
    vnd: { min: 250000, max: 3750000, step: 25000 },
  },
};

const FIELD_ORDER: Field[] = ['winners', 'profitOrder', 'ordersDay', 'winPct', 'testBudget'];

function rangeOf(cfg: FieldCfg, cur: Currency): Range {
  if (cfg.money) return cur === 'VND' ? cfg.vnd! : cfg.usd!;
  return cfg.plain!;
}

function clamp(n: number, r: Range): number {
  if (!Number.isFinite(n)) return r.min;
  return Math.min(r.max, Math.max(r.min, n));
}

// ── self-contained formatters (no @/lib/format) ──────────────────────────────
function formatUnit(n: number, cur: Currency): string {
  if (!Number.isFinite(n)) return '—';
  if (cur === 'VND') return '₫' + Math.round(n).toLocaleString('vi-VN');
  return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function formatQty(n: number): string {
  if (!Number.isFinite(n)) return '—';
  return n.toLocaleString('en-US', { maximumFractionDigits: 1 });
}
function fmtDays(n: number): string {
  if (!Number.isFinite(n)) return '—';
  return n.toLocaleString('en-US', { maximumFractionDigits: 1 }) + ' ngày';
}

const card: React.CSSProperties = {
  background: 'var(--surface)',
  border: '1px solid var(--border-decorative)',
  borderRadius: 8,
};

function MetricTile({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="p-4" style={card}>
      <div className="text-xs font-medium uppercase tracking-wide" style={{ color: 'var(--fg-muted)' }}>
        {label}
      </div>
      <div
        className="mt-1 text-2xl font-semibold tabular-nums"
        style={{ color: accent ? 'var(--nav-active-fg)' : 'var(--fg)' }}
      >
        {value}
      </div>
    </div>
  );
}

export default function RevenuePlannerClient() {
  const [currency, setCurrency] = useState<Currency>('USD');
  const [inputs, setInputs] = useState<Inputs>(PRESETS.USD);

  const res = useMemo(() => computeRevenue(inputs), [inputs]);

  function switchCurrency(cur: Currency) {
    if (cur === currency) return;
    setCurrency(cur);
    setInputs(PRESETS[cur]); // D455 label-only: no FX — restart with that unit's presets
  }

  function setField(f: Field, raw: number) {
    setInputs((prev) => ({ ...prev, [f]: clamp(raw, rangeOf(FIELDS[f], currency)) }));
  }

  const winnersStr = formatQty(inputs.winners);
  const losersStr = formatQty(res.losers);

  return (
    <div className="mx-auto max-w-[1200px] px-5 py-6" style={{ color: 'var(--fg)' }}>
      {/* ── Header + currency toggle ─────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Dự phóng doanh thu</h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--fg-subtle)' }}>
            Kéo thử quy mô danh mục để ước lượng lợi nhuận và chi phí test trước khi chạy. Số mẫu chỉ là điểm khởi đầu — sửa theo tình huống của bạn.
          </p>
        </div>
        <div className="inline-flex overflow-hidden rounded-lg" style={{ border: '1px solid var(--border-decorative)' }}>
          {(['USD', 'VND'] as Currency[]).map((c) => {
            const on = c === currency;
            return (
              <button
                key={c}
                type="button"
                onClick={() => switchCurrency(c)}
                aria-pressed={on}
                className="px-4 py-1.5 text-sm font-medium"
                style={{
                  background: on ? 'var(--nav-active-bg)' : 'transparent',
                  color: on ? 'var(--nav-active-fg)' : 'var(--fg-muted)',
                }}
              >
                {c === 'VND' ? 'VNĐ' : 'USD'}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        {/* ── Inputs · "Kéo thử" ─────────────────────────────────────────── */}
        <section className="p-4" style={card} aria-labelledby="rp-inputs-h">
          <h2 id="rp-inputs-h" className="text-sm font-semibold uppercase tracking-wide" style={{ color: 'var(--fg-muted)' }}>
            Kéo thử
          </h2>
          <div className="mt-4 flex flex-col gap-5">
            {FIELD_ORDER.map((f) => {
              const cfg = FIELDS[f];
              const r = rangeOf(cfg, currency);
              const v = inputs[f];
              return (
                <div key={f}>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor={`rp-${f}`} className="text-sm font-medium">
                      {cfg.label}
                    </label>
                    <input
                      id={`rp-${f}`}
                      type="number"
                      value={v}
                      min={r.min}
                      max={r.max}
                      step={r.step}
                      onChange={(e) => setField(f, Number(e.target.value))}
                      className="w-28 rounded-md px-2 py-1 text-right text-sm tabular-nums"
                      style={{ background: 'var(--bg)', border: '1px solid var(--border-decorative)', color: 'var(--fg)' }}
                    />
                  </div>
                  <input
                    type="range"
                    aria-label={cfg.label}
                    value={v}
                    min={r.min}
                    max={r.max}
                    step={r.step}
                    onChange={(e) => setField(f, Number(e.target.value))}
                    className="mt-2 w-full"
                    style={{ accentColor: 'var(--focus-ring)' }}
                  />
                  <p className="mt-1 text-xs" style={{ color: 'var(--fg-subtle)' }}>
                    {cfg.hint}
                    {cfg.pct ? ' Chưa có data thì thử 25%.' : ''}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* ── Results ──────────────────────────────────────────────────────── */}
        <div className="flex flex-col gap-6">
          {/* Block 1 · profit if you keep N winners */}
          <section aria-labelledby="rp-profit-h">
            <h2 id="rp-profit-h" className="text-sm font-semibold uppercase tracking-wide" style={{ color: 'var(--fg-muted)' }}>
              Nếu giữ {winnersStr} chương trình thắng
            </h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <MetricTile label="Lãi / tháng" value={formatUnit(res.perMonth, currency)} accent />
              <MetricTile label="Lãi / năm" value={formatUnit(res.perYear, currency)} />
              <MetricTile label="Mỗi ngày" value={formatUnit(res.perDay, currency)} />
            </div>
            <p className="mt-2 text-xs" style={{ color: 'var(--fg-subtle)' }}>
              {winnersStr} chương trình × {formatQty(inputs.ordersDay)} đơn/ngày × {formatUnit(inputs.profitOrder, currency)} lãi/đơn = {formatUnit(res.perDay, currency)}/ngày.
            </p>
          </section>

          {/* Block 2 · cost to find N winners */}
          <section aria-labelledby="rp-cost-h">
            <h2 id="rp-cost-h" className="text-sm font-semibold uppercase tracking-wide" style={{ color: 'var(--fg-muted)' }}>
              Chi phí để tìm ra {winnersStr}
            </h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <MetricTile label="Số CT phải test" value={formatQty(res.mustTest)} />
              <div
                className="p-4"
                style={{ background: 'var(--status-bad-bg)', border: '1px solid var(--status-bad-border)', borderRadius: 8 }}
              >
                <div className="text-xs font-medium uppercase tracking-wide" style={{ color: 'var(--status-bad-fg)' }}>
                  Đốt cho {losersStr} thua
                </div>
                <div className="mt-1 text-2xl font-semibold tabular-nums" style={{ color: 'var(--status-bad-fg)' }}>
                  −{formatUnit(res.testBurn, currency)}
                </div>
              </div>
              <MetricTile label="Thời gian hoàn vốn" value={fmtDays(res.payback)} />
            </div>
            <p className="mt-2 text-xs" style={{ color: 'var(--fg-subtle)' }}>
              Để giữ {winnersStr} chương trình thắng ở tỉ lệ {formatQty(inputs.winPct)}%, phải test {formatQty(res.mustTest)}; {losersStr} thua đốt {formatUnit(res.testBurn, currency)}. Net năm 1 = {formatUnit(res.netYear1, currency)}.
            </p>
          </section>

          {/* Block 3 · by-scale table */}
          <section aria-labelledby="rp-scale-h">
            <h2 id="rp-scale-h" className="text-sm font-semibold uppercase tracking-wide" style={{ color: 'var(--fg-muted)' }}>
              Theo quy mô
            </h2>
            <div className="mt-3 lp-table-wrap">
              <table className="lp-table">
                <thead>
                  <tr>
                    <th>Thắng</th>
                    <th style={{ textAlign: 'right' }}>Phải test</th>
                    <th style={{ textAlign: 'right' }}>Chi test</th>
                    <th style={{ textAlign: 'right' }}>Lãi tháng</th>
                    <th style={{ textAlign: 'right' }}>Lãi năm</th>
                    <th style={{ textAlign: 'right' }}>Net năm 1</th>
                  </tr>
                </thead>
                <tbody>
                  {res.byScale.map((row) => {
                    const current = row.winners === inputs.winners;
                    return (
                      <tr key={row.winners} style={current ? { background: 'var(--surface-sunken)' } : undefined}>
                        <td style={{ fontWeight: current ? 600 : 400 }} className="tabular-nums">
                          {formatQty(row.winners)}
                        </td>
                        <td className="tabular-nums" style={{ textAlign: 'right' }}>{formatQty(row.mustTest)}</td>
                        <td className="tabular-nums" style={{ textAlign: 'right', color: 'var(--status-bad-fg)' }}>
                          −{formatUnit(row.testBurn, currency)}
                        </td>
                        <td className="tabular-nums" style={{ textAlign: 'right' }}>{formatUnit(row.perMonth, currency)}</td>
                        <td className="tabular-nums" style={{ textAlign: 'right' }}>{formatUnit(row.perYear, currency)}</td>
                        <td
                          className="tabular-nums"
                          style={{ textAlign: 'right', color: row.netYear1 < 0 ? 'var(--status-bad-fg)' : 'var(--status-good-fg)' }}
                        >
                          {formatUnit(row.netYear1, currency)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>

      {/* ── Meaning of each field ──────────────────────────────────────────── */}
      <section className="mt-6 p-4" style={card} aria-labelledby="rp-meaning-h">
        <h2 id="rp-meaning-h" className="text-sm font-semibold uppercase tracking-wide" style={{ color: 'var(--fg-muted)' }}>
          Ý nghĩa mỗi ô
        </h2>
        <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {FIELD_ORDER.map((f) => (
            <div key={f} className="text-sm">
              <dt className="font-medium">{FIELDS[f].label}</dt>
              <dd style={{ color: 'var(--fg-subtle)' }}>{FIELDS[f].hint}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}

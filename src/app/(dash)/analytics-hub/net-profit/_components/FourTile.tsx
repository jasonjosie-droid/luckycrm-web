// Analytics Hub · Phase B · 4-tile grid (server RSC).
// D26 · Cash P&L + Accrual P&L + Threshold Advantage chip + Matrix 2×2 count.
// Hero + aggregate luôn USD (D13 · H2) — no toggle here.

import { fmtUsd } from '../../_components/format';
import type { ProjectHealthMatrixResult, ThresholdAdvantageResult } from '@/lib/analytics/four-tile';

type Props = {
  cashPnlUsd: number;
  accrualPnlUsd: number;
  advantage: ThresholdAdvantageResult;
  matrix: ProjectHealthMatrixResult;
};

export default function FourTile({ cashPnlUsd, accrualPnlUsd, advantage, matrix }: Props) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
      <Tile
        label="Cash P&L"
        value={fmtUsd(cashPnlUsd)}
        tone={cashPnlUsd >= 0 ? 'good' : 'bad'}
        hint="commission − totalPay − taxFee − opCost"
      />
      <Tile
        label="Accrual P&L"
        value={fmtUsd(accrualPnlUsd)}
        tone={accrualPnlUsd >= 0 ? 'good' : 'bad'}
        hint="commission − totalAds − taxFee − opCost"
      />
      <AdvantageTile advantage={advantage} />
      <MatrixTile matrix={matrix} />
    </div>
  );
}

function Tile({
  label, value, hint, tone,
}: { label: string; value: string; hint?: string; tone?: 'good' | 'bad' | 'neutral' }) {
  const toneClass = tone === 'good'
    ? 'text-emerald-600'
    : tone === 'bad'
    ? 'text-rose-600'
    : 'text-dash-ink-strong';
  return (
    <div className="rounded-xl border border-dash-border bg-dash-panel p-4">
      <div className="text-xs text-dash-muted uppercase tracking-wide">{label}</div>
      <div className={`mt-2 text-2xl font-semibold tabular-nums ${toneClass}`}>{value}</div>
      {hint ? <div className="mt-1 text-[11px] text-dash-muted">{hint}</div> : null}
    </div>
  );
}

function AdvantageTile({ advantage }: { advantage: ThresholdAdvantageResult }) {
  const positive = advantage.advantageUsd >= 0;
  return (
    <div className="rounded-xl border border-dash-border bg-dash-panel p-4">
      <div className="text-xs text-dash-muted uppercase tracking-wide flex items-center gap-2">
        Threshold Advantage
        {advantage.warning ? (
          <span
            className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase text-rose-700 bg-rose-100 border border-rose-200 rounded-sm px-1.5 py-0.5"
            aria-label="Cảnh báo vượt 80% Total Pay"
          >
            ⚠ Vượt 80%
          </span>
        ) : null}
      </div>
      <div className={`mt-2 text-2xl font-semibold tabular-nums ${positive ? 'text-amber-600' : 'text-dash-muted'}`}>
        {fmtUsd(advantage.advantageUsd)}
      </div>
      <div className="mt-1 text-[11px] text-dash-muted">totalAds − totalPay</div>
    </div>
  );
}

function MatrixTile({ matrix }: { matrix: ProjectHealthMatrixResult }) {
  if (matrix.total === 0) {
    return (
      <div className="rounded-xl border border-dash-border bg-dash-panel p-4">
        <div className="text-xs text-dash-muted uppercase tracking-wide">Project Health</div>
        <div className="mt-2 text-sm text-dash-muted italic">Chưa có dự án khớp scope</div>
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-dash-border bg-dash-panel p-4">
      <div className="text-xs text-dash-muted uppercase tracking-wide">Project Health · {matrix.total} refCode</div>
      <div className="mt-2 grid grid-cols-2 gap-1 text-sm">
        <MatrixCell label="Safe" count={matrix.safe} tone="good" />
        <MatrixCell label="Illusion" count={matrix.illusion} tone="warn" />
        <MatrixCell label="Impossible" count={matrix.impossible} tone="warn" />
        <MatrixCell label="Dead" count={matrix.dead} tone="bad" />
      </div>
    </div>
  );
}

function MatrixCell({ label, count, tone }: { label: string; count: number; tone: 'good' | 'warn' | 'bad' }) {
  const cls = tone === 'good'
    ? 'text-emerald-700 bg-emerald-50 border-emerald-100'
    : tone === 'warn'
    ? 'text-amber-700 bg-amber-50 border-amber-100'
    : 'text-rose-700 bg-rose-50 border-rose-100';
  const shown = count > 0 ? String(count) : '—'; // E7 · impossible=0 → "—"
  return (
    <div className={`rounded-md border px-2 py-1.5 flex items-center justify-between ${cls}`}>
      <span className="text-[11px] font-medium uppercase">{label}</span>
      <span className="tabular-nums font-semibold">{shown}</span>
    </div>
  );
}

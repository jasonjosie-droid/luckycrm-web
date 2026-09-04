// Analytics Hub · Phase B · 4-tile grid (server RSC).
// D26 · Cash P&L + Accrual P&L + Threshold Advantage chip + Matrix 2×2 count.
// Hero + aggregate luôn USD (D13 · H2) — no toggle here.

import { fmtUsd } from '../../_components/format';
import type { ProjectHealthMatrixResult, ThresholdAdvantageResult } from '@/lib/analytics/four-tile';
import { Icon } from '@/components/shell/icons';
import { MONEY_LABELS } from '@/lib/field-registry';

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
        hint={`${MONEY_LABELS.hoaHong.label} − ${MONEY_LABELS.totalPay.label} − thuế/phí − chi vận hành`}
      />
      <Tile
        label="Accrual P&L"
        value={fmtUsd(accrualPnlUsd)}
        tone={accrualPnlUsd >= 0 ? 'good' : 'bad'}
        hint={`${MONEY_LABELS.hoaHong.label} − ${MONEY_LABELS.totalAds.label} − thuế/phí − chi vận hành`}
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
    ? 'text-status-good-line'
    : tone === 'bad'
    ? 'text-status-bad-line'
    : 'text-primary';
  return (
    <div className="rounded-box border border-decorative bg-surface-panel p-4">
      <div className="text-xs text-secondary uppercase tracking-wide">{label}</div>
      <div className={'mt-2 text-2xl font-semibold tabular-nums ' + toneClass}>{value}</div>
      {hint ? <div className="mt-1 text-[11px] text-secondary">{hint}</div> : null}
    </div>
  );
}

function AdvantageTile({ advantage }: { advantage: ThresholdAdvantageResult }) {
  const positive = advantage.advantageUsd >= 0;
  return (
    <div className="rounded-box border border-decorative bg-surface-panel p-4">
      <div className="text-xs text-secondary uppercase tracking-wide flex items-center gap-2">
        Threshold Advantage
        {advantage.warning ? (
          <span
            className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase text-data-neg bg-status-bad-bg border border-status-bad-line rounded-selector px-1.5 py-0.5"
            aria-label={`Cảnh báo vượt 80% ${MONEY_LABELS.totalPay.label}`}
          >
            <Icon name="warning" size={10} /> Vượt 80%
          </span>
        ) : null}
      </div>
      <div className={'mt-2 text-2xl font-semibold tabular-nums ' + (positive ? 'text-status-warn-line' : 'text-secondary')}>
        {fmtUsd(advantage.advantageUsd)}
      </div>
      <div className="mt-1 text-[11px] text-secondary">{MONEY_LABELS.totalAds.label} − {MONEY_LABELS.totalPay.label}</div>
    </div>
  );
}

function MatrixTile({ matrix }: { matrix: ProjectHealthMatrixResult }) {
  if (matrix.total === 0) {
    return (
      <div className="rounded-box border border-decorative bg-surface-panel p-4">
        <div className="text-xs text-secondary uppercase tracking-wide">Project Health</div>
        <div className="mt-2 text-sm text-secondary italic">Chưa có dự án khớp scope</div>
      </div>
    );
  }
  return (
    <div className="rounded-box border border-decorative bg-surface-panel p-4">
      <div className="text-xs text-secondary uppercase tracking-wide">Project Health · {matrix.total} refCode</div>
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
    ? 'text-data-pos bg-status-good-bg border-status-good-line'
    : tone === 'warn'
    ? 'text-status-warn-fg bg-status-warn-bg border-status-warn-line'
    : 'text-data-neg bg-status-bad-bg border-status-bad-line';
  const shown = count > 0 ? String(count) : '—'; // E7 · impossible=0 → "—"
  return (
    <div className={'rounded-selector border px-2 py-1.5 flex items-center justify-between ' + cls}>
      <span className="text-[11px] font-medium uppercase">{label}</span>
      <span className="tabular-nums font-semibold">{shown}</span>
    </div>
  );
}

// K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · R-TOK-05 reconciled + Master 5 phán
//
// Two rendering shapes discriminated by `variant`:
//
//   variant='app' (β Overview KPI grid · canvas1 spec:286-319):
//     `.app-kpi-grid` wrapper · N `.app-kpi-tile[data-hue]` children · each
//     tile shows `.app-kpi-icon-row` + `.app-kpi-value` + `.app-kpi-sub`.
//     4 hues: participations · accounts · reflinks · commission (D376 hash).
//
//   variant='aac' (γ Detail hero inline KPI strip · canvas2 spec:62-67):
//     `.aac-hero-kpi-strip` wrapper · N `.aac-hero-kpi` children · each shows
//     `.aac-hero-kpi-label` + `.aac-hero-kpi-value`. No hue tiles — simpler.
//     Consumers: participations count · commission received · ref links active.
//
//   variant='aod' — RESERVED (kỳ 2 spine cockpit does not use KpiStrip · left
//     as no-op fallback to β shape for API completeness).

import { MSIcon } from '@/components/shell/icons';
import type { HeroKpiItem, KpiItem, Variant } from './types';

export function KpiStrip(props:
  | { variant: 'app' | 'aod'; items: KpiItem[] }
  | { variant: 'aac'; items: HeroKpiItem[] }
) {
  if (props.variant === 'aac') {
    return (
      <div className="aac-hero-kpi-strip">
        {props.items.map((item, i) => (
          <div key={`${item.label}-${i}`} className="aac-hero-kpi">
            <span className="aac-hero-kpi-label">{item.label}</span>
            <span
              className="aac-hero-kpi-value"
              data-accent={item.accent ? 'true' : undefined}
            >
              {item.value}
              {item.unit ? <span className="aac-tf-unit"> {item.unit}</span> : null}
            </span>
          </div>
        ))}
      </div>
    );
  }
  const { variant, items } = props;
  return (
    <div className={`${variant}-kpi-grid`}>
      {items.map((item) => (
        <div key={item.key} className={`${variant}-kpi-tile`} data-hue={item.hue}>
          <div className={`${variant}-kpi-icon-row`}>
            {item.icon ? <MSIcon name={item.icon} size={14} /> : null}
            {item.label}
          </div>
          <div className={`${variant}-kpi-value`}>{item.value}</div>
          {item.sub != null ? <div className={`${variant}-kpi-sub`}>{item.sub}</div> : null}
        </div>
      ))}
    </div>
  );
}

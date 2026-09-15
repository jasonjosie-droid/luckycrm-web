// K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · R-COMP-04(2) phán 15/09 · 5-atom shape
//
// Emits `.${variant}-form-{field,grid,input-shape,label,value}` per Master 5
// symmetry phán. Extracted from kỳ 2 `ProfileForm.tsx:645` inline helper (see
// commit 5 refactor with variant='aod' preserving γ-P3 behaviour).
//
// Consumer contract:
//   <FormGroup variant="app" title="Định danh" delay={0.05} headerExtra={...}>
//     <label className="app-form-field">
//       <span className="app-form-label">Full name</span>
//       <input className="app-form-input-shape" />
//     </label>
//   </FormGroup>
//
// `headerExtra` slot preserves γ-P3 pattern (rating stars, ExplainButton pill,
// timeframe pill · placed at the right edge of group header row).

import type { Variant } from './types';

// Class-name emission preserves kỳ 2 BEM (`aod-form-group__head`, `aod-section-title`,
// `aod-form-group__line`) when variant='aod' · matches ProfileForm.tsx:645 legacy
// helper exactly (ε-battery gate depends on this) · variant='app'|'aac' emits the
// symmetric single-dash naming per R-COMP-04(2) 5-atom shape.
export function FormGroup({
  variant,
  title,
  children,
  boxed,
  delay,
  headerExtra,
}: {
  variant: Variant;
  title: string;
  children: React.ReactNode;
  boxed?: boolean;
  delay?: number;
  headerExtra?: React.ReactNode;
}) {
  const style =
    delay != null
      ? ({ animationDelay: `${delay}s` } as React.CSSProperties)
      : undefined;
  const rootClass = `${variant}-form-group${boxed ? ` ${variant}-form-group--boxed` : ''}`;
  const headClass = variant === 'aod' ? 'aod-form-group__head' : `${variant}-form-group-head`;
  const titleClass = variant === 'aod' ? 'aod-section-title' : `${variant}-form-group-title`;
  const lineClass = variant === 'aod' ? 'aod-form-group__line' : `${variant}-form-group-line`;
  return (
    <div className={rootClass} style={style}>
      <div className={headClass}>
        <h3 className={titleClass}>{title}</h3>
        {headerExtra}
        {boxed ? <span className={lineClass} aria-hidden /> : null}
      </div>
      <div className={`${variant}-form-grid`}>{children}</div>
    </div>
  );
}

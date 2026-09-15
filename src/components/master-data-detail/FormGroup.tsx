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
      ? ({ animation: `v2fade 0.45s ${delay}s ease-out backwards` } as React.CSSProperties)
      : undefined;
  return (
    <section
      className={`${variant}-form-group${boxed ? ` ${variant}-form-group--boxed` : ''}`}
      style={style}
    >
      <header className={`${variant}-form-group-head`}>
        <h3 className={`${variant}-form-group-title`}>{title}</h3>
        {headerExtra != null ? (
          <span className={`${variant}-form-group-extra`}>{headerExtra}</span>
        ) : null}
      </header>
      <div className={`${variant}-form-grid`}>{children}</div>
    </section>
  );
}

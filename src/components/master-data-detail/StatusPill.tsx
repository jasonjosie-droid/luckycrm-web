// K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · Master 5 R-COMP-04(3) phán 15/09
//
// Emits `.${variant}-status-pill[data-status=<kind>]` with sub-atom `.${variant}-pill-dot`.
// β authors 7 kinds (active·pending·received·refunded·declined·research·archived).
// γ authors 7 kinds (active·pending·approved·rejected·received·refunded·declined).
// Shared 5 kinds. Data-attribute variant per Option A (canvas1-selectors §3).

import type { PillStatus, Variant } from './types';

export function StatusPill({
  variant,
  status,
  children,
}: {
  variant: Variant;
  status: PillStatus;
  children: React.ReactNode;
}) {
  return (
    <span className={`${variant}-status-pill`} data-status={status}>
      <span className={`${variant}-pill-dot`} />
      {children}
    </span>
  );
}

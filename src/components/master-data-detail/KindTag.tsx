// K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · R-COMP-04(4) phán 15/09
//
// Emits `.${variant}-kind-tag[data-kind=<marketplace|self-hosted>]` per Option A.
// Symmetric β + γ (β uses in Overview inline network table · γ uses in Detail
// hero + row cells). MSIcon slug per kind hardcoded here (storefront/home_storage).

import { MSIcon } from '@/components/shell/icons';
import type { Kind, Variant } from './types';

export function KindTag({
  variant,
  kind,
  showIcon = true,
}: {
  variant: Variant;
  kind: Kind;
  showIcon?: boolean;
}) {
  return (
    <span className={`${variant}-kind-tag`} data-kind={kind}>
      {showIcon ? (
        <MSIcon
          name={kind === 'marketplace' ? 'storefront' : 'home_storage'}
          size={12}
        />
      ) : null}
      {kind}
    </span>
  );
}

// K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · Q-84-13 phán · β sidebar 3rd card
//
// Emits `.${variant}-side-card` wrapper with header + items list. Item value
// may be scalar or href (renders as link). Optional footer note (canvas 1
// spec:574-576 · "Sửa hồ sơ → xem toàn bộ 21 field ở tab Hồ sơ").

import { MSIcon } from '@/components/shell/icons';
import type { PersonaSummaryItem, Variant } from './types';
import type { MSIconName } from '@/components/shell/icons';

export function PersonaSummaryCard({
  variant,
  header,
  icon,
  items,
  footerNote,
}: {
  variant: Variant;
  header: string;
  icon?: MSIconName;
  items: PersonaSummaryItem[];
  footerNote?: React.ReactNode;
}) {
  return (
    <div className={`${variant}-side-card`}>
      <div className={`${variant}-side-card-header`}>
        {icon ? <MSIcon name={icon} size={14} /> : null}
        {header}
      </div>
      <div className={`${variant}-persona-summary-list`}>
        {items.map((item, i) => (
          <div key={`${item.label}-${i}`} className={`${variant}-persona-summary-row`}>
            <span className={`${variant}-persona-summary-label`}>{item.label}</span>
            <span className={`${variant}-persona-summary-value`}>
              {item.href ? (
                <a href={item.href}>{item.value}</a>
              ) : (
                item.value
              )}
            </span>
          </div>
        ))}
      </div>
      {footerNote != null ? (
        <div className={`${variant}-placeholder-note`}>{footerNote}</div>
      ) : null}
    </div>
  );
}

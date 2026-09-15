// K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · canvas1 spec:511-559 β + canvas2 §2.3 γ
//
// Emits `.${variant}-side-card` per section with `.${variant}-related-item`
// rows + `.${variant}-related-count` right-aligned counts. Optional href on
// items renders `<a>` — RSC-safe.

import { MSIcon } from '@/components/shell/icons';
import type { RelatedSection, Variant } from './types';

export function RelatedSidebar({
  variant,
  sections,
}: {
  variant: Variant;
  sections: RelatedSection[];
}) {
  return (
    <>
      {sections.map((section, si) => (
        <div key={`${section.header}-${si}`} className={`${variant}-side-card`}>
          <div className={`${variant}-side-card-header`}>
            {section.icon ? <MSIcon name={section.icon} size={14} /> : null}
            {section.header}
          </div>
          {section.items.map((item, ii) => {
            const inner = (
              <>
                {item.icon ? <MSIcon name={item.icon} size={16} /> : null}
                <span>{item.label}</span>
                {item.count != null ? (
                  <span className={`${variant}-related-count`}>{item.count}</span>
                ) : item.value != null ? (
                  <span className={`${variant}-related-value`}>{item.value}</span>
                ) : null}
              </>
            );
            return item.href ? (
              <a key={`${item.label}-${ii}`} className={`${variant}-related-item`} href={item.href}>
                {inner}
              </a>
            ) : (
              <div key={`${item.label}-${ii}`} className={`${variant}-related-item`}>
                {inner}
              </div>
            );
          })}
        </div>
      ))}
    </>
  );
}

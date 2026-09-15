// K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · canvas1 §2.2 + canvas2 §2.3
//
// Emits `.${variant}-meta` with N items {label, value, mono?}. Mono items
// render `<span style="font-family: 'JetBrains Mono', monospace">` per canvas 1
// spec:242-248 (Persona code + User ID). RSC-safe · pure presentation.

import type { MetaItem, Variant } from './types';

export function MetaStrip({
  variant,
  items,
}: {
  variant: Variant;
  items: MetaItem[];
}) {
  return (
    <div className={`${variant}-meta`}>
      {items.map((item, i) => (
        <div key={`${item.label}-${i}`} className={`${variant}-meta-item`}>
          <span className={`${variant}-meta-label`}>{item.label}</span>
          <span
            className={`${variant}-meta-value`}
            style={item.mono ? { fontFamily: "'JetBrains Mono', ui-monospace, Menlo, monospace" } : undefined}
          >
            {item.value}
          </span>
        </div>
      ))}
    </div>
  );
}

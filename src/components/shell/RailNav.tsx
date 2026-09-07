'use client';

import { useRouter } from 'next/navigation';
import { Icon } from './icons';
import type { NavSection } from './nav-data';

export default function RailNav({
  sections,
  activeSection,
  railOnly,
  onSectionChange,
  onCollapseToggle,
}: {
  sections: NavSection[];
  activeSection: string;
  railOnly: boolean;
  onSectionChange: (key: string) => void;
  onCollapseToggle: () => void;
}) {
  const router = useRouter();
  function handleRailClick(s: NavSection) {
    onSectionChange(s.key);
    const first = s.items[0]?.href;
    if (first) router.push(first);
  }
  return (
    <aside className="gag-rail">
      <div className="gag-rail-items">
        {sections.map((s) => {
          const active = s.key === activeSection;
          return (
            <button
              key={s.key}
              type="button"
              className={`gag-rail-item ${active ? 'active' : ''}`}
              onClick={() => handleRailClick(s)}
              title={s.label}
              aria-current={active ? 'page' : undefined}
            >
              <span className="gag-rail-icon-wrap">
                <Icon name={s.icon} size={20} />
              </span>
              <span className="gag-rail-label">{s.label}</span>
            </button>
          );
        })}
      </div>
      <div className="gag-rail-footer">
        <button
          type="button"
          className="gag-rail-collapse"
          onClick={onCollapseToggle}
          title={railOnly ? 'Mở rộng drawer' : 'Thu gọn drawer (Ctrl+B)'}
        >
          <Icon name={railOnly ? 'chevron_right' : 'chevron_left'} size={20} />
          <span>{railOnly ? 'Mở rộng' : 'Thu gọn'}</span>
        </button>
      </div>
    </aside>
  );
}

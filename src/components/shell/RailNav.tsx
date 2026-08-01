'use client';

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
  return (
    <aside className="gag-rail">
      <div className="gag-rail-items">
        {sections.map((s) => (
          <button
            key={s.key}
            type="button"
            className={`gag-rail-item ${s.key === activeSection ? 'active' : ''}`}
            onClick={() => onSectionChange(s.key)}
            title={s.label}
          >
            <span className="gag-rail-icon-wrap">
              <Icon name={s.icon} size={22} />
            </span>
            <span className="gag-rail-label">{s.label}</span>
          </button>
        ))}
      </div>
      <div className="gag-rail-footer">
        <button
          type="button"
          className="gag-rail-collapse"
          onClick={onCollapseToggle}
          title={railOnly ? 'Mở rộng drawer' : 'Thu gọn drawer (Ctrl+B)'}
        >
          <Icon name={railOnly ? 'chevron_right' : 'chevron_left'} size={20} />
          <span>{railOnly ? 'Expand' : 'Collapse'}</span>
        </button>
      </div>
    </aside>
  );
}

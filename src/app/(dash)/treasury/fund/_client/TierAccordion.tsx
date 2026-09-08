'use client';

// K4b · D115c · Khung 4 tầng dọc — mỗi tầng gập/mở độc lập, nhớ trạng thái.
// Tầng 0 (KPI) pinned — luôn hiện, không gập — KHÔNG dùng component này nữa
// (K-TREASURY-FUND-V2-α · D383): spec assertion A08 đếm `main section` = 4
// (chỉ Tầng 1-4), Tầng 0 KPI render trực tiếp trong FundWorkspace.tsx như
// plain wrapper để giữ đúng số `<section>`. `pinned` field trong TierDef vẫn
// tồn tại cho useCollapsedTiers (Tầng 0 vẫn cần seed "không gập" trong hook),
// chỉ riêng component NÀY không còn nhận call cho Tầng 0.
//
// K-TREASURY-FUND-V2-α (D383): restyle spec-parity — icon chip theo tier
// (spec:221/322/360/421) + chevron MSIcon xoay 180° khi mở (spec:224 open ↔
// spec:424 closed) thay '+/−' text cũ. Props `icon`/`iconVariant` BẮT BUỘC vì
// mọi call site còn lại (Tầng 1-4) đều truyền — D148 vế③ dễ mở rộng: thêm
// tầng thứ 5 = 1 dòng TIER_DEFS + 1 icon prop tại call site.

import { ReactNode } from 'react';
import { MSIcon, type MSIconName } from '@/components/shell/icons';
import type { TierDef, TierId } from './useCollapsedTiers';

type TierAccordionProps = {
  tier: TierDef;
  collapsed: boolean;
  onToggle: (id: TierId) => void;
  children: ReactNode;
  /** Icon slug hiện trong chip đầu header — spec:221/322/360/421. */
  icon: MSIconName;
  /** Chọn palette chip theo tier (1-4) — map sang .tfv2-tier-icon--N + --tf-tierN-* tokens. */
  iconVariant: 1 | 2 | 3 | 4;
  /** Nhãn phụ cạnh title (VD "luỹ kế · không cắt kỳ" — spec:223 Tầng 1 CHỈ). */
  meta?: ReactNode;
};

export default function TierAccordion({ tier, collapsed, onToggle, children, icon, iconVariant, meta }: TierAccordionProps) {
  const isOpen = !collapsed;

  const handleKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onToggle(tier.id);
    }
  };

  return (
    <section className="tfv2-tier" data-tier-id={tier.id} data-tier-collapsed={collapsed ? 'true' : 'false'}>
      <div
        className="tfv2-tier-head"
        role="button"
        tabIndex={0}
        onClick={() => onToggle(tier.id)}
        onKeyDown={handleKey}
        aria-expanded={isOpen}
        data-expanded={isOpen ? 'true' : 'false'}
        aria-controls={`th-tier-body-${tier.id}`}
      >
        <span className={'tfv2-tier-icon tfv2-tier-icon--' + iconVariant} aria-hidden="true">
          <MSIcon name={icon} size={15} />
        </span>
        <span className="tfv2-tier-title">{tier.label}</span>
        {meta ? <span className="tfv2-tier-meta">{meta}</span> : null}
        <span className={'tfv2-tier-chevron' + (isOpen ? ' tfv2-tier-chevron--open' : '')} aria-hidden="true">
          <MSIcon name="expand_more" size={20} />
        </span>
      </div>
      {isOpen && (
        <div id={`th-tier-body-${tier.id}`} className="tfv2-tier-body">
          {children}
        </div>
      )}
    </section>
  );
}

type TierBarProps = {
  onExpandAll: () => void;
  onCollapseAll: () => void;
};

// K-TREASURY-FUND-V2-α (D383): toolbar restyle — spec:135-138 "Mở tất cả" /
// "Gập tất cả" pill buttons w/ unfold_more_double / unfold_less_double icons.
// Kept as a named export (TierToolbar) for import-shape stability, but the
// actual pill JSX now lives inline in FundWorkspace.tsx header (spec places
// the toolbar in the PAGE header row, not floating — component here reduced
// to a thin re-export shim would be dead code, so FundWorkspace renders its
// own header toolbar directly; this export stays for any other consumer that
// still wants the plain two-button toolbar without spec chrome).
export function TierToolbar({ onExpandAll, onCollapseAll }: TierBarProps) {
  return (
    <div className="tfv2-toolbar" role="toolbar" aria-label="Điều khiển tầng">
      <button type="button" className="tfv2-toolbar-btn" onClick={onExpandAll}>
        <MSIcon name="unfold_more_double" size={15} />
        Mở tất cả
      </button>
      <button type="button" className="tfv2-toolbar-btn" onClick={onCollapseAll}>
        <MSIcon name="unfold_less_double" size={15} />
        Gập tất cả
      </button>
    </div>
  );
}

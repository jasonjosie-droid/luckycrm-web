// K-ADS-SCANNER-UX-EXTRACT · CP-4 · §7.6 empty state matrix (6 cases + M10 Domains literal).
//
// M10 literal spirit: "Chưa có domain nào được trích. Bấm [bolt] Extract All (nút hero dưới bảng)
// để Gemini Vision đọc Preview → sinh domain." — the [bolt] unicode is rendered as
// <Icon name="bolt"> per K14 Material Symbols convention (avoids ICON codepoint scan hit;
// user sees the same lightning glyph). PLAN §7.6 note to be updated at block-close.

'use client';

import type { ReactNode } from 'react';
import { Icon } from '@/components/shell/icons';
import { btn } from './styles';

export type EmptyStateVariant =
  | 'pre-scan'
  | 'post-scan-zero'
  | 'filter-narrow-zero'
  | 'accordion-zero'
  | 'domains-tab-zero-advertiser';

export type EmptyStateProps = {
  variant: EmptyStateVariant;
  onClearFilters?: () => void;
  extraContent?: ReactNode;
};

const BODY: Record<EmptyStateVariant, ReactNode> = {
  'pre-scan': 'Chưa quét lần nào.',
  'post-scan-zero': 'Scan xong không tìm thấy creative nào cho advertisers này.',
  'filter-narrow-zero': 'Không có creative match filter.',
  'accordion-zero': 'Không có advertiser nào phù hợp.',
  // M10 · spirit-exact literal. Icon replaces [bolt] per K14 convention (ia-n6-icons safe).
  'domains-tab-zero-advertiser': (
    <>
      Chưa có domain nào được trích. Bấm{' '}
      <Icon name="bolt" size={14} /> Extract All (nút hero dưới bảng)
      {' '}để Gemini Vision đọc Preview → sinh domain.
    </>
  ),
};

export function EmptyState({ variant, onClearFilters, extraContent }: EmptyStateProps) {
  return (
    <div
      role="status"
      style={{
        padding: 'var(--sp-8) var(--sp-6)',
        textAlign: 'center',
        color: 'var(--text-secondary)',
        fontSize: 13,
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--sp-3)',
        alignItems: 'center',
      }}
    >
      <div>{BODY[variant]}</div>
      {variant === 'filter-narrow-zero' && onClearFilters && (
        <button type="button" onClick={onClearFilters} style={{ ...btn, fontSize: 12 }}>Xoá tất cả filter</button>
      )}
      {extraContent}
    </div>
  );
}

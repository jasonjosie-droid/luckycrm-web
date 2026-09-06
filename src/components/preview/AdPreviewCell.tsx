// K-ADS-SCANNER-UX-EXTRACT · O7 OUTBOUND · D362 · PreviewCell v2 parity with LuckyAds Extension.
//
// Spec §7.7 (D362):
//   • 230×76 wrapper (relative div)
//   • 220×76 card frame ALWAYS rendered (bg-surface-raised + border + radius 7)
//   • <img loading="lazy" referrerPolicy="no-referrer" width height object-contain max-h-150>
//   • onError swaps to fallback UI (not just hide the <img>)
//   • 3-way fallback INSIDE card frame:
//       <strong>{adTitles?.[0] || advertiser || 'Creative'}</strong>
//       <span>{adDescriptions?.[0] || (dynamicPreviewUrl ? 'Dynamic preview' : 'Không có preview ảnh')}</span>
//   • Owner badge role="img" aria-label="Chủ sở hữu" · Icon aria-hidden="true"
//     (fix "Owner (isOwner=true)" leak from CP-2 preserve).
//   • alt text = advertiser name (not empty string).
//   • intrinsic width/height per previewWidth/previewHeight for CLS stability.

'use client';

import { useState } from 'react';
import { Icon } from '@/components/shell/icons';

export type PreviewCellProps = {
  url: string | null | undefined;
  isOwner: boolean;
  advertiser: string | null | undefined;
  adTitles?: string[] | null;
  adDescriptions?: string[] | null;
  dynamicPreviewUrl?: string | null;
  previewWidth?: number | null;
  previewHeight?: number | null;
};

const WRAPPER_W = 230;
const CARD_W = 220;
const CARD_MIN_H = 76;

export function PreviewCell({
  url, isOwner, advertiser,
  adTitles, adDescriptions, dynamicPreviewUrl,
  previewWidth, previewHeight,
}: PreviewCellProps) {
  const safe = url && /^https?:\/\//i.test(url) ? url : null;
  const [imgError, setImgError] = useState(false);
  const showFallback = !safe || imgError;
  const altText = advertiser || 'Ad creative preview';

  return (
    <div style={{ position: 'relative', width: WRAPPER_W, minHeight: CARD_MIN_H }}>
      {isOwner && (
        <span
          role="img"
          aria-label="Chủ sở hữu"
          title="Chủ sở hữu"
          style={{
            position: 'absolute',
            top: -4,
            right: -4,
            background: 'var(--status-good-bg)',
            color: 'var(--status-good-fg)',
            borderRadius: '50%',
            padding: 'var(--sp-1)',
            display: 'inline-flex',
          }}
        >
          <Icon name="check_circle" size={12} aria-hidden={true} />
        </span>
      )}
      <div
        style={{
          width: CARD_W,
          minHeight: CARD_MIN_H,
          display: 'grid',
          placeItems: 'center',
          overflow: 'hidden',
          border: '1px solid var(--border-decorative)',
          borderRadius: 'var(--radius-selector)',
          background: 'var(--surface-raised)',
        }}
      >
        {showFallback ? (
          <div style={{ padding: 'var(--sp-2b)', textAlign: 'center' }}>
            <strong style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--text-primary)' }}>
              {(adTitles && adTitles.length > 0 ? adTitles[0] : null) || advertiser || 'Creative'}
            </strong>
            <span style={{ display: 'block', fontSize: 10, color: 'var(--text-secondary)', fontStyle: 'italic' }}>
              {(adDescriptions && adDescriptions.length > 0 ? adDescriptions[0] : null)
                || (dynamicPreviewUrl ? 'Dynamic preview' : 'Không có preview ảnh')}
            </span>
          </div>
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={safe!}
            alt={altText}
            loading="lazy"
            referrerPolicy="no-referrer"
            width={previewWidth || 300}
            height={previewHeight || 160}
            onError={() => setImgError(true)}
            style={{
              width: '100%',
              height: 'auto',
              maxHeight: 150,
              objectFit: 'contain',
            }}
          />
        )}
      </div>
    </div>
  );
}

// Backward-compat alias — matches O7 file basename + preserves any downstream
// import that spells the name `AdPreviewCell`. `PreviewCell` is the primary export.
export { PreviewCell as AdPreviewCell };

// Type alias for consumers that spell the props with the AdPreviewCell prefix.
export type AdPreviewCellProps = PreviewCellProps;

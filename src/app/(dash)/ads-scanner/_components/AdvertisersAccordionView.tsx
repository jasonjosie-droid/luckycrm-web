// D360 view=advertisers accordion for mode=domain.
//
// Parent row 7 cols: checkbox · chevron · ADVERTISER · ID · ADS · HIỂN THỊ GẦN NHẤT (sort DESC) · actions
// Child row 5 cols: PREVIEW · HIỂN THỊ LẦN ĐẦU · HIỂN THỊ GẦN NHẤT · ACTIVE DAY · Mở
//
// Column widths pinned via <colgroup> on BOTH parent tables (header + body owned
// by AccordionListView) so widths align across the two-table split.
// Child <thead> supplied so users can read what each column means.
//
// Child fetch reuses /api/ads-scanner/creatives?advertiserId=<id>&view=ads&limit=500.

'use client';

import { Icon } from '@/components/shell/icons';
import { AccordionListView } from '@/components/accordion/AccordionListView';
import { PreviewCell } from '@/components/preview/AdPreviewCell';
import { CopyBtn } from '@/components/copy/CopyBtn';
import { emptyRow, tableHead, td, th } from './styles';
import { OpenCreativeBtn } from './primitives';
import { fmtDateDDMMYYYY } from '@/lib/format';
import type { AdCreative, AdvertiserAgg } from './types';

// Shared <colgroup> pinning parent column widths (checkbox · chevron · ADVERTISER
// clamped · ID 220px · ADS 80px · HIỂN THỊ GẦN NHẤT 150px · actions).
// D366-adjacent (β1): ADVERTISER was fully flex — long names ate the row and
// left ID / ADS / date squeezed. Cap it at 320 with a 240 floor so ID / count /
// date have room to breathe; ADS bumps 70→80 to fit the 3-digit range.
function ParentColgroup() {
  return (
    <colgroup>
      <col style={{ width: 44 }} />
      <col style={{ width: 40 }} />
      <col style={{ minWidth: 240, maxWidth: 320 }} />
      <col style={{ width: 220 }} />
      <col style={{ width: 80 }} />
      <col style={{ width: 150 }} />
      <col style={{ width: 44 }} />
    </colgroup>
  );
}

// Child <thead> — 5 cols (PREVIEW · HIỂN THỊ LẦN ĐẦU · HIỂN THỊ GẦN NHẤT · ACTIVE DAY · Mở).
function ChildHeader() {
  return (
    <thead style={tableHead}>
      <tr>
        <th style={{ ...th, width: 240 }}>PREVIEW</th>
        <th style={{ ...th, textAlign: 'center', width: 140 }}>HIỂN THỊ LẦN ĐẦU</th>
        <th style={{ ...th, textAlign: 'center', width: 140 }}>HIỂN THỊ GẦN NHẤT</th>
        <th style={{ ...th, textAlign: 'center', width: 110 }}>ACTIVE DAY</th>
        <th style={{ ...th, textAlign: 'center', width: 60 }} aria-label="Mở"></th>
      </tr>
    </thead>
  );
}

export type AdvertisersAccordionViewProps = {
  advertisersAgg: AdvertiserAgg[];
  loadingResults: boolean;
  selected: Set<string>;
  onToggle: (v: string) => void;
  onToggleAll: (items: Array<{ id?: string; domain?: string | null; advertiserId?: string }>, v: boolean) => void;
};

async function fetchChildrenForAdvertiser(adv: AdvertiserAgg): Promise<AdCreative[]> {
  const p = new URLSearchParams();
  p.set('view', 'ads');
  p.set('advertiserId', adv.advertiserId);
  p.set('limit', '500');
  const res = await fetch(`/api/ads-scanner/creatives?${p}`);
  const data = await res.json() as { ok?: boolean; items?: AdCreative[] };
  return data.ok ? (data.items ?? []) : [];
}

export function AdvertisersAccordionView(props: AdvertisersAccordionViewProps) {
  const { advertisersAgg, loadingResults, selected, onToggle, onToggleAll } = props;

  return (
    <>
      <table className="lp-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, marginBottom: 'var(--sp-3)', tableLayout: 'fixed' }}>
        <ParentColgroup />
        <thead>
          <tr style={tableHead}>
            <th style={th}>
              <input
                type="checkbox"
                className="lp-checkbox"
                checked={advertisersAgg.length > 0 && selected.size === advertisersAgg.length}
                onChange={(e) => onToggleAll(advertisersAgg.map((a) => ({ advertiserId: a.advertiserId })), e.target.checked)}
              />
            </th>
            <th style={th} aria-hidden="true"></th>
            <th style={th}>ADVERTISER</th>
            <th style={{ ...th, textAlign: 'left' }}>ID</th>
            <th style={{ ...th, textAlign: 'right' }}>ADS</th>
            <th style={{ ...th, textAlign: 'left' }}>HIỂN THỊ GẦN NHẤT ↓</th>
            <th style={{ ...th, textAlign: 'center' }} aria-label="Menu"></th>
          </tr>
        </thead>
        <tbody>
          {loadingResults && <tr><td colSpan={7} style={emptyRow}>Đang tải...</td></tr>}
        </tbody>
      </table>
      <AccordionListView<AdvertiserAgg, AdCreative>
        parents={advertisersAgg}
        keyOfParent={(a) => a.advertiserId}
        fetchChildren={fetchChildrenForAdvertiser}
        childColSpan={7}
        renderParentColgroup={() => <ParentColgroup />}
        renderChildHeader={() => <ChildHeader />}
        emptyChildText="Không có creative nào cho advertiser này."
        loadingChildText="Đang tải creative..."
        emptyParentContent={loadingResults ? '' : 'Không có advertiser nào phù hợp.'}
        renderParentRow={(adv, ctx) => (
          <tr id={ctx.parentId} style={{ borderBottom: '1px solid var(--border-decorative)' }}>
            <td style={td}>
              <input type="checkbox" className="lp-checkbox" checked={selected.has(adv.advertiserId)} onChange={() => onToggle(adv.advertiserId)} />
            </td>
            <td style={{ ...td, width: 32 }}>
              <button
                type="button"
                onClick={ctx.onToggle}
                aria-expanded={ctx.isExpanded}
                aria-controls={ctx.childRegionId}
                data-expanded={ctx.isExpanded}
                title={ctx.isExpanded ? 'Thu gọn' : 'Mở rộng'}
                style={{ border: 0, background: 'transparent', padding: 'var(--sp-1)', cursor: 'pointer', color: 'var(--text-primary)' }}
              >
                <Icon name={ctx.isExpanded ? 'expand_more' : 'chevron_right'} size={14} />
              </button>
            </td>
            <td
              id={`${ctx.parentId}-name`}
              tabIndex={0}
              role="button"
              aria-label={`Mở rộng ${adv.advertiserName || adv.advertiserId}`}
              onClick={ctx.onToggle}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ctx.onToggle(); } }}
              style={{ ...td, fontWeight: 600, cursor: 'pointer' }}
            >
              {adv.advertiserName || '—'}
            </td>
            {/* D366 · keep font-mono on 22-char AR advertiserId for cross-row char alignment */}
            <td style={td} className="font-mono text-sm">{adv.advertiserId}<CopyBtn value={adv.advertiserId} /></td>
            <td style={{ ...td, textAlign: 'right' }}>{adv.creatives}<CopyBtn value={adv.creatives} /></td>
            <td style={td} className="text-sm tabular-nums">{fmtDateDDMMYYYY(adv.lastShown)}{adv.lastShown && <CopyBtn value={fmtDateDDMMYYYY(adv.lastShown)} />}</td>
            <td style={{ ...td, textAlign: 'center' }}>
              <button
                type="button"
                title="Thao tác"
                aria-label={`Thao tác cho ${adv.advertiserName || adv.advertiserId}`}
                style={{ border: 0, background: 'transparent', cursor: 'pointer', color: 'var(--text-secondary)', fontSize: 14, padding: 'var(--sp-1) var(--sp-2)' }}
              >
                <Icon name="menu" size={14} />
              </button>
            </td>
          </tr>
        )}
        renderChildRow={(ad) => (
          <tr key={ad.id} style={{ borderBottom: '1px solid var(--border-decorative)' }}>
            <td style={td}><PreviewCell url={ad.imageUrl} isOwner={ad.isOwner} advertiser={ad.advertiserName} /></td>
            <td style={{ ...td, textAlign: 'center' }} className="text-sm tabular-nums">{fmtDateDDMMYYYY(ad.firstShown)}{ad.firstShown && <CopyBtn value={fmtDateDDMMYYYY(ad.firstShown)} />}</td>
            <td style={{ ...td, textAlign: 'center' }} className="text-sm tabular-nums">{fmtDateDDMMYYYY(ad.lastShown)}{ad.lastShown && <CopyBtn value={fmtDateDDMMYYYY(ad.lastShown)} />}</td>
            <td style={{ ...td, textAlign: 'center' }}>{ad.daysRunning ?? '—'}<CopyBtn value={ad.daysRunning} /></td>
            <td style={{ ...td, textAlign: 'center' }}>
              <OpenCreativeBtn advertiserId={ad.advertiserId} creativeId={ad.creativeId} imageUrl={ad.imageUrl} />
            </td>
          </tr>
        )}
      />
    </>
  );
}

// K-ADS-SCANNER-UX-EXTRACT · CP-4 · D360 view=advertisers accordion for mode=domain.
// Q92 A · child row 7 cột with PreviewCell (D362 v1 · CP-8 rewrites for parity).
//
// Parent row 7 cols: checkbox · chevron · ADVERTISER · ID · # CR · HIỂN THỊ GẦN NHẤT (sort DESC) · actions
// Child row 7 cols: checkbox · PREVIEW · AD NAME · HIỂN THỊ LẦN ĐẦU · HIỂN THỊ GẦN NHẤT · NGÀY · open-external
//
// Child fetch reuses /api/ads-scanner/creatives?advertiserId=<id>&view=ads&limit=500.

'use client';

import { Icon } from '@/components/shell/icons';
import { AccordionListView } from '@/components/accordion/AccordionListView';
import { PreviewCell } from '@/components/preview/AdPreviewCell';
import { emptyRow, tableHead, td, th } from './styles';
import { CreativeIdCell, OpenCreativeBtn } from './primitives';
import { formatDateTime } from './helpers';
import type { AdCreative, AdvertiserAgg } from './types';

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
      <table className="lp-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, marginBottom: 'var(--sp-3)' }}>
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
            <th style={{ ...th, textAlign: 'right' }}># CR</th>
            <th style={{ ...th, textAlign: 'left' }}>HIỂN THỊ GẦN NHẤT ↓</th>
            <th style={{ ...th, textAlign: 'center', width: 32 }} aria-label="Menu"></th>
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
            <td style={{ ...td, fontFamily: 'monospace', fontSize: 11 }}>{adv.advertiserId}</td>
            <td style={{ ...td, textAlign: 'right' }}>{adv.creatives}</td>
            <td style={{ ...td, fontSize: 12 }}>{adv.lastShown ? new Date(adv.lastShown).toLocaleString('vi-VN') : '—'}</td>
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
            <td style={td}>
              <input type="checkbox" className="lp-checkbox" checked={selected.has(ad.id)} onChange={() => onToggle(ad.id)} />
            </td>
            <td style={td}><PreviewCell url={ad.imageUrl} isOwner={ad.isOwner} advertiser={ad.advertiserName} /></td>
            <td style={td}>{ad.advertiserName || '—'}</td>
            <td style={{ ...td, fontSize: 11, fontFamily: 'monospace' }}>{formatDateTime(ad.firstShown)}</td>
            <td style={{ ...td, fontSize: 11, fontFamily: 'monospace' }}>{formatDateTime(ad.lastShown)}</td>
            <td style={{ ...td, textAlign: 'center' }}><CreativeIdCell id={ad.creativeId} firstShown={ad.firstShown} /></td>
            <td style={{ ...td, textAlign: 'center' }}>
              <OpenCreativeBtn advertiserId={ad.advertiserId} creativeId={ad.creativeId} imageUrl={ad.imageUrl} />
            </td>
          </tr>
        )}
      />
    </>
  );
}

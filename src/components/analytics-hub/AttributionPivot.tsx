// K-MONEY-GRAIN kỳ 4 · δ · Analytics Hub v8 · S4 Attribution 5×3 (Patch D + F)
// Impact-on-Net convention · column headers "(tác động Net)" · legend below.
// Tax + Fee row: TNDN dropped per Patch F · placeholder "— chưa có mục nào" if empty.

import type { AhubVariant } from './AnalyticsHubShell';

export type AttributionRow = {
  category: string;                       // "Commission", "Ads", "Pay", "Tax + Fee", "OpCost"
  loser: {                                // Top loser this category
    label: string;                        // "CID 12345"
    impactOnNetLabel: string;             // "−$9,340 tác động"
    rawLabel?: string;                    // muted context · "raw +$9,340 chi"
    deepLinkHref?: string;
  } | null;                               // null → placeholder
  winner: {
    label: string;
    impactOnNetLabel: string;
    rawLabel?: string;
    deepLinkHref?: string;
  } | null;
};

export type AttributionPivotProps = {
  variant: AhubVariant;
  rows: AttributionRow[];                 // ≤5 rows · 1 per khoản mục
  emptyPlaceholder?: string;              // Patch F · "— chưa có mục nào"
  legend?: string;                        // "Cột hiển thị tác động tới Net (dấu ngược chi phí)"
};

export function AttributionPivot(props: AttributionPivotProps) {
  const legend = props.legend ?? 'Cột hiển thị tác động tới Net (dấu ngược chi phí)';
  const empty = props.emptyPlaceholder ?? '— chưa có mục nào';
  return (
    <div className="ahub-attribution">
      <table className="ahub-attribution-table" aria-describedby="ahub-attribution-legend">
        <thead>
          <tr>
            <th scope="col" className="ahub-attr-th-category">Khoản mục</th>
            <th scope="col" className="ahub-attr-th-loser">Loser (tác động Net)</th>
            <th scope="col" className="ahub-attr-th-winner">Winner (tác động Net)</th>
          </tr>
        </thead>
        <tbody>
          {props.rows.map((r) => (
            <tr key={r.category} data-category={r.category}>
              <th scope="row" className="ahub-attr-td-category">{r.category}</th>
              <td className="ahub-attr-td-loser">
                {r.loser ? (
                  <span>
                    {r.loser.deepLinkHref ? (
                      <a className="ahub-attr-deeplink" href={r.loser.deepLinkHref}>{r.loser.label}</a>
                    ) : (
                      <span>{r.loser.label}</span>
                    )}
                    <span className="ahub-attr-impact" data-side="loser">{r.loser.impactOnNetLabel}</span>
                    {r.loser.rawLabel ? <span className="ahub-attr-raw">{r.loser.rawLabel}</span> : null}
                  </span>
                ) : (
                  <span className="ahub-attr-empty">{empty}</span>
                )}
              </td>
              <td className="ahub-attr-td-winner">
                {r.winner ? (
                  <span>
                    {r.winner.deepLinkHref ? (
                      <a className="ahub-attr-deeplink" href={r.winner.deepLinkHref}>{r.winner.label}</a>
                    ) : (
                      <span>{r.winner.label}</span>
                    )}
                    <span className="ahub-attr-impact" data-side="winner">{r.winner.impactOnNetLabel}</span>
                    {r.winner.rawLabel ? <span className="ahub-attr-raw">{r.winner.rawLabel}</span> : null}
                  </span>
                ) : (
                  <span className="ahub-attr-empty">{empty}</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p id="ahub-attribution-legend" className="ahub-attr-legend">{legend}</p>
    </div>
  );
}

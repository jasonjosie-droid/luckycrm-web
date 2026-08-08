import './aw-overview.css';

export const dynamic = 'force-dynamic';

const DAYHOUR_PATTERN: number[][] = [
  [0,0,0,0,0,0,1,2,3,4,5,5,4,4,3,3,4,5,4,3,2,1,0,0],
  [0,0,0,0,0,1,2,3,4,5,6,6,5,5,4,5,6,7,6,5,4,3,1,0],
  [0,0,0,0,0,1,2,3,5,7,8,8,7,6,5,6,7,8,7,6,4,3,1,0],
  [0,0,0,0,0,1,2,4,6,8,9,9,8,7,6,7,8,9,8,7,5,4,2,0],
  [0,0,0,0,0,1,2,3,5,7,8,8,7,7,6,6,7,8,7,6,5,3,1,0],
  [0,0,0,0,0,1,2,3,4,5,6,6,6,5,5,5,6,7,7,6,5,4,2,0],
  [0,0,0,0,0,0,1,2,3,3,4,4,4,4,3,3,4,5,5,4,3,2,1,0],
];
// FIX-R2 §3 G3 (2026-08-08) · 10-slot heatmap → chart-density-0..9 direct-index.
// Slot 0 = surface-page (value=0 "no activity"), slot 1..9 = data-heat-1..9.
const HEAT_PALETTE = [
  'var(--chart-density-0)','var(--chart-density-1)','var(--chart-density-2)',
  'var(--chart-density-3)','var(--chart-density-4)','var(--chart-density-5)',
  'var(--chart-density-6)','var(--chart-density-7)','var(--chart-density-8)',
  'var(--chart-density-9)',
];

// FIX-R2 §3 H3 (2026-08-08) · 8 unique cells → density-0..7 rank-based (giữ ô nhạt
// nhất = surface, không phải density-1 xanh). Preserve visual density gradient
// khi thang cell luminance (0.183-0.930) không overlap thang heat (0.011-0.256).
// Rank map (sáng→tối): f1f8fe→0 · e8f0fe→1 · d2e3fc→2 · c6dafc→3 · aecbfa→4 · 669df6→5 · 4285f4→6 · 1a73e8→7.
const DEMOGRAPHICS_CELLS: string[][] = [
  ['var(--chart-density-0)','var(--chart-density-3)','var(--chart-density-5)','var(--chart-density-7)','var(--chart-density-6)','var(--chart-density-1)'],
  ['var(--chart-density-1)','var(--chart-density-4)','var(--chart-density-6)','var(--chart-density-3)','var(--chart-density-1)','var(--chart-density-0)'],
];

const KEYWORDS_ROWS = [
  { kw: '"everbee"',         cost: 'UAH498.69', clicks: '9', ctr: '17.31%',  hi: true },
  { kw: '[everbee pricing]', cost: 'UAH83.11',  clicks: '1', ctr: '50.00%',  hi: false },
  { kw: '[everbee etsy]',    cost: 'UAH35.54',  clicks: '1', ctr: '100.00%', hi: false },
  { kw: '[everbee]',         cost: 'UAH0.00',   clicks: '0', ctr: '0.00%',   hi: false },
  { kw: '[ever bee]',        cost: 'UAH0.00',   clicks: '0', ctr: '0.00%',   hi: false },
];

const SEARCH_CHIPS = [
  'everbee login','everbee promo code 2026','everbee promo code','everbee affiliate program',
  'everbee alternative','everbee discount code','everbee extension','everbee free trial',
  'everbee keyword score','everbee price','everbee pricing','everbee store','how to use everbee for etsy',
];

const TEAM_ROWS = [
  { initials: 'TL', name: 'Thùy Linh',  spend: '₴12,480', ctr: '3.8%', good: true,  bad: false, cls: '' },
  { initials: 'MH', name: 'Minh Hùng',  spend: '₴9,215',  ctr: '3.2%', good: true,  bad: false, cls: 'b' },
  { initials: 'QT', name: 'Quốc Tuấn',  spend: '₴7,830',  ctr: '2.4%', good: false, bad: false, cls: 'c' },
  { initials: 'NL', name: 'Ngọc Lan',   spend: '₴4,120',  ctr: '1.1%', good: false, bad: true,  cls: 'd' },
];

function IconMenu() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/>
    </svg>
  );
}
function IconChevronDown({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth={2} strokeLinecap="round"/>
    </svg>
  );
}
function IconCheck({ size = 12, width = 3 }: { size?: number; width?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="m5 12 5 5L20 7" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}
function IconInfo({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ verticalAlign: '-2px' }}>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth={1.6}/>
      <path d="M12 8v.5M11 12h1v4h1" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round"/>
    </svg>
  );
}

export default function CampaignsOverviewPage() {
  return (
    <div className="aw-root">
      {/* Alert banner */}
      <div className="aw-alert" role="alert">
        <div className="aw-alert-pager">
          <button aria-label="Previous">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="m15 6-6 6 6 6" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"/></svg>
          </button>
          <span>1 / 2</span>
          <button aria-label="Next">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="m9 6 6 6-6 6" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"/></svg>
          </button>
        </div>
        <span className="aw-alert-icon">!</span>
        <div className="aw-alert-msg"><b>Your ads aren&apos;t running</b> - Make a payment towards your overdue account balance</div>
        <div className="aw-alert-actions">
          <a className="hide">Hide</a>
          <a>
            Learn more
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" style={{ verticalAlign: '-1px', marginLeft: 2 }}>
              <path d="M14 4h6v6M20 4 10 14M20 14v6H4V4h6" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </a>
          <button className="aw-btn-red">Fix it</button>
        </div>
      </div>

      {/* Filter bar */}
      <div className="aw-filter-bar">
        <div className="aw-filter-row">
          <button className="aw-view-btn">
            <span className="aw-view-btn-label">View (2 filters)</span>
            <span className="aw-view-btn-value">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M3 12 12 3l9 9M5 10v10h5v-6h4v6h5V10" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round"/></svg>
              All campaigns
              <span className="chev"><IconChevronDown size={16} /></span>
            </span>
          </button>
          <button className="aw-camp-btn">
            <span className="aw-camp-btn-label">Campaigns (3)</span>
            <span className="aw-camp-btn-value">
              Select a campaign
              <span className="chev"><IconChevronDown size={16} /></span>
            </span>
          </button>
          <div className="aw-filter-spacer" />
          <button className="aw-icon-btn" aria-label="Save view">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M5 3h11l5 5v13H5V3ZM8 3v6h8V3M8 21v-8h8v8" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round"/></svg>
          </button>
        </div>
        <div className="aw-filter-row" style={{ paddingTop: 0 }}>
          <span className="aw-filter-label">Filters</span>
          <span className="aw-chip">Campaign status: Enabled, Paused <span className="x">×</span></span>
          <span className="aw-chip">Ad group status: Enabled, Paused <span className="x">×</span></span>
          <button className="aw-btn-text">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth={2} strokeLinecap="round"/></svg>
            Add filter
          </button>
        </div>
      </div>

      {/* Page header */}
      <div className="aw-page-header">
        <h1 className="aw-page-title">Overview</h1>
        <div className="aw-date-range">
          <span>All time</span>
          <div className="aw-date-picker">
            Feb 7 – Jul 31, 2026
            <span className="chev"><IconChevronDown size={16} /></span>
          </div>
          <button className="aw-icon-btn sm" aria-label="Previous period">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="m15 6-6 6 6 6" stroke="currentColor" strokeWidth={2} strokeLinecap="round"/></svg>
          </button>
          <button className="aw-icon-btn sm" aria-label="Next period">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="m9 6 6 6-6 6" stroke="currentColor" strokeWidth={2} strokeLinecap="round"/></svg>
          </button>
          <a href="#" style={{ fontSize: 13 }}>Show last 30 days</a>
        </div>
      </div>

      {/* Tabs */}
      <div className="aw-tabs">
        <button className="aw-tab active">Home</button>
        <button className="aw-tab plus">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth={2} strokeLinecap="round"/></svg>
          Add custom view
        </button>
        <button className="aw-tab" style={{ padding: '12px 8px' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth={1.8}/><path d="M12 8v.5M11 12h1v4h1" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round"/></svg>
        </button>
      </div>

      {/* Action row */}
      <div className="aw-action-row">
        <button className="aw-btn-primary">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round"/></svg>
          New campaign
        </button>
        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <button className="aw-btn-icon-text">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 4v12m0 0-5-5m5 5 5-5M4 20h16" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"/></svg>
            Download
          </button>
          <button className="aw-btn-icon-text">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M4 4h16v12H8l-4 4V4Z" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round"/></svg>
            Feedback
          </button>
        </div>
      </div>

      {/* KPI tile row */}
      <div className="aw-kpi-wrap">
        <div className="aw-kpi-row">
          <button className="aw-kpi-tile selected-blue">
            <span className="aw-kpi-metric">Clicks <IconChevronDown /></span>
            <div className="aw-kpi-value">11</div>
          </button>
          <button className="aw-kpi-tile selected-red">
            <span className="aw-kpi-metric">Impressions <IconChevronDown /></span>
            <div className="aw-kpi-value">55</div>
          </button>
          <button className="aw-kpi-tile">
            <span className="aw-kpi-metric">Avg. CPC</span>
            <div className="aw-kpi-value">₴56.12</div>
          </button>
          <button className="aw-kpi-tile">
            <span className="aw-kpi-metric">Cost</span>
            <div className="aw-kpi-value">₴617</div>
          </button>
        </div>
        <div className="aw-kpi-menu">
          <button className="aw-card-menu"><IconMenu /></button>
        </div>
      </div>

      {/* Chart card */}
      <div className="aw-chart-card">
        <div className="aw-chart-wrap">
          <span className="aw-chart-axis-label aw-chart-y-left" style={{ top: -4 }}>12</span>
          <span className="aw-chart-axis-label aw-chart-y-left" style={{ top: '48%' }}>6</span>
          <span className="aw-chart-axis-label aw-chart-y-left" style={{ bottom: -4 }}>0</span>
          <span className="aw-chart-axis-label aw-chart-y-right" style={{ top: -4 }}>60</span>
          <span className="aw-chart-axis-label aw-chart-y-right" style={{ top: '48%' }}>30</span>
          <span className="aw-chart-axis-label aw-chart-y-right" style={{ bottom: -4 }}>0</span>
          <svg viewBox="0 0 1000 240" preserveAspectRatio="none">
            <g stroke="var(--surface-sunken)" strokeWidth={1}>
              <line x1="0" y1="4" x2="1000" y2="4" />
              <line x1="0" y1="120" x2="1000" y2="120" />
              <line x1="0" y1="236" x2="1000" y2="236" />
            </g>
            <polyline fill="none" stroke="var(--chart-series-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round"
              points="0,236 60,236 120,236 180,236 240,236 300,236 360,236 420,236 480,236 500,20 520,236 580,236 640,236 700,236 760,236 820,236 880,236 940,236 1000,236" />
            <polyline fill="none" stroke="var(--chart-series-2)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" opacity={0.9}
              points="0,236 60,236 120,236 180,236 240,236 300,236 360,236 420,236 480,236 500,24 520,236 580,236 640,236 700,236 760,236 820,236 880,236 940,236 1000,236" />
          </svg>
          <span className="aw-chart-axis-label aw-chart-x" style={{ left: 0 }}>Feb 2, 2026</span>
          <span className="aw-chart-axis-label aw-chart-x" style={{ right: 0 }}>Jul 27, 2026</span>
        </div>
      </div>

      {/* Diagnostics */}
      <div className="aw-diag-card">
        <div className="aw-diag-head">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><circle cx="11" cy="11" r="6" stroke="currentColor" strokeWidth={1.8}/><path d="m20 20-4-4" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round"/></svg>
          Account diagnostics
          <div style={{ flex: 1 }} />
          <button className="aw-card-menu"><IconMenu /></button>
          <button className="aw-card-menu" aria-label="Collapse">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="m6 15 6-6 6 6" stroke="currentColor" strokeWidth={2} strokeLinecap="round"/></svg>
          </button>
        </div>
        <div className="aw-diag-body">
          <div className="aw-diag-title">Account has issues and campaigns that needs attention</div>
          <div className="aw-diag-sub">Review account issues and campaigns that need attention</div>
          <div className="aw-diag-pills">
            <button className="aw-diag-pill active">
              <span className="check"><IconCheck size={14} width={2.4} /></span>
              Top account issues
            </button>
            <button className="aw-diag-pill">Campaigns need attention</button>
          </div>
          <div className="aw-diag-issue">
            <span className="aw-alert-icon">!</span>
            <span className="msg">Account balance is overdue</span>
            <a>View details</a>
            <button className="aw-btn-red">Fix it</button>
          </div>
        </div>
      </div>

      {/* Widget grid */}
      <div className="aw-grid">

        {/* R1C1 Recommendation */}
        <div className="aw-card">
          <div className="aw-card-header">
            <svg className="aw-card-icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M9 21h6M9 18h6M7 12a5 5 0 1 1 10 0c0 2.5-2 4-2.5 6h-5C9 16 7 14.5 7 12Z" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round"/></svg>
            <span className="aw-card-title">Recommendation</span>
            <button className="aw-card-menu"><IconMenu /></button>
          </div>
          <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', paddingTop: 8 }}>
            <div style={{ width: 52, height: 52, background: 'var(--action-quiet-bg)', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none"><rect x="4" y="6" width="16" height="12" rx="1.5" stroke="var(--action-primary-bg)" strokeWidth={1.8}/><path d="M8 10h8M8 14h5" stroke="var(--action-primary-bg)" strokeWidth={1.8} strokeLinecap="round"/></svg>
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 500, fontSize: 14, color: 'var(--aw-text)' }}>Add callouts to your ads</div>
              <div style={{ color: 'var(--aw-text)', fontSize: 13, marginTop: 10, lineHeight: 1.5 }}>
                <b>Callouts are missing from 1 campaign</b>
                <div style={{ color: 'var(--aw-text-2ndy)', marginTop: 4 }}>Recommended because callouts can improve your CTR <IconInfo /></div>
              </div>
            </div>
          </div>
          <div className="aw-card-footer">
            <a href="#" style={{ fontWeight: 500 }}>View</a>
          </div>
        </div>

        {/* R1C2 Campaigns */}
        <div className="aw-card">
          <div className="aw-card-header">
            <svg className="aw-card-icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M4 20V8M10 20V4M16 20v-9M4 20h18" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round"/></svg>
            <span className="aw-card-title">Campaigns</span>
            <button className="aw-card-menu"><IconMenu /></button>
          </div>
          <div className="aw-card-sub">Summary of how your campaigns are performing</div>
          <table className="aw-mini-table">
            <thead>
              <tr>
                <th />
                <th className="num">Cost <IconChevronDown size={12} /></th>
                <th className="num">Clicks</th>
                <th className="num">CTR <IconChevronDown size={12} /></th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><span className="dot-green" />R1-EverBee</td>
                <td className="num hi">UAH617.34</td>
                <td className="num">11</td>
                <td className="num">20.00%</td>
              </tr>
              <tr>
                <td>
                  <span className="dot-green" />L1 | FITCAMX.COM |<br />
                  <span style={{ color: 'var(--aw-text-2ndy)', fontSize: 11, marginLeft: 16 }}>30-07-2026 | 970-566-...</span>
                </td>
                <td className="num">UAH0.00</td>
                <td className="num">0</td>
                <td className="num">0.00%</td>
              </tr>
            </tbody>
          </table>
          <div className="aw-card-footer">
            <a href="#" style={{ fontWeight: 500 }}>All campaigns</a>
            <div className="aw-pager"><button>‹</button><span>1 / 1</span><button>›</button></div>
          </div>
        </div>

        {/* R1C3 Devices */}
        <div className="aw-card">
          <div className="aw-card-header">
            <svg className="aw-card-icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><rect x="2" y="6" width="10" height="14" rx="1.5" stroke="currentColor" strokeWidth={1.6}/><rect x="14" y="4" width="8" height="10" rx="1" stroke="currentColor" strokeWidth={1.6}/><path d="M16 18h4v2h-4z" stroke="currentColor" strokeWidth={1.6}/></svg>
            <span className="aw-card-title">Devices</span>
            <button className="aw-card-menu"><IconMenu /></button>
          </div>
          <div className="aw-card-sub">Ad performance across devices</div>
          <div className="aw-devices-legend">
            <span className="aw-devices-legend-item">
              <span className="aw-check blue"><IconCheck /></span>
              <svg className="icon" width="14" height="14" viewBox="0 0 24 24" fill="none"><rect x="6" y="2" width="12" height="20" rx="2" stroke="currentColor" strokeWidth={1.6}/><path d="M11 19h2" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round"/></svg>
              Mobile phones
            </span>
            <span className="aw-devices-legend-item">
              <span className="aw-check red"><IconCheck /></span>
              <svg className="icon" width="14" height="14" viewBox="0 0 24 24" fill="none"><rect x="3" y="4" width="18" height="14" rx="2" stroke="currentColor" strokeWidth={1.6}/><path d="M11 21h2" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round"/></svg>
              Tablets
            </span>
            <span className="aw-devices-legend-item">
              <span className="aw-check yellow"><IconCheck /></span>
              <svg className="icon" width="14" height="14" viewBox="0 0 24 24" fill="none"><rect x="2" y="4" width="20" height="12" rx="1.5" stroke="currentColor" strokeWidth={1.6}/><path d="M8 20h8M12 16v4" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round"/></svg>
              Computers
            </span>
          </div>
          <div style={{ paddingTop: 16 }}>
            <div className="aw-bar-row">
              <div className="track" style={{ gridColumn: '1 / 3' }}>
                <div className="seg blue"   style={{ flex: 4.5 }} />
                <div className="seg red"    style={{ flex: 0.1 }} />
                <div className="seg yellow" style={{ flex: 95.5 }} />
              </div>
              <div className="metric-right">Cost <IconChevronDown size={12} /></div>
            </div>
            <div className="aw-bar-row" style={{ fontSize: 11, color: 'var(--aw-text-2ndy)', gridTemplateColumns: '1fr auto', padding: '0 0 4px' }}>
              <span>4.5%</span>
              <span style={{ textAlign: 'right' }}>0.0%{'  '}95.5%</span>
            </div>
            <div className="aw-bar-row">
              <div className="track" style={{ gridColumn: '1 / 3' }}>
                <div className="seg blue"   style={{ flex: 5.5 }} />
                <div className="seg red"    style={{ flex: 0.1 }} />
                <div className="seg yellow" style={{ flex: 94.5 }} />
              </div>
              <div className="metric-right">Impressions <IconChevronDown size={12} /></div>
            </div>
            <div className="aw-bar-row" style={{ fontSize: 11, color: 'var(--aw-text-2ndy)', gridTemplateColumns: '1fr auto', padding: '0 0 4px' }}>
              <span>5.5%</span>
              <span style={{ textAlign: 'right' }}>0.0%{'  '}94.5%</span>
            </div>
            <div className="aw-bar-row">
              <div className="track" style={{ gridColumn: '1 / 3' }}>
                <div className="seg blue"   style={{ flex: 9.1 }} />
                <div className="seg red"    style={{ flex: 0.1 }} />
                <div className="seg yellow" style={{ flex: 90.9 }} />
              </div>
              <div className="metric-right">Clicks <IconChevronDown size={12} /></div>
            </div>
            <div className="aw-bar-row" style={{ fontSize: 11, color: 'var(--aw-text-2ndy)', gridTemplateColumns: '1fr auto', padding: '0 0 4px' }}>
              <span>9.1%</span>
              <span style={{ textAlign: 'right' }}>0.0%{'  '}90.9%</span>
            </div>
          </div>
          <div className="aw-card-footer">
            <a href="#" style={{ fontWeight: 500 }}>Devices</a>
          </div>
        </div>

        {/* R2C1 Demographics */}
        <div className="aw-card">
          <div className="aw-card-header">
            <svg className="aw-card-icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth={1.6}/><path d="M4 21c1-4 4-6 8-6s7 2 8 6" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round"/></svg>
            <span className="aw-card-title">Demographics</span>
            <span style={{ color: 'var(--aw-text-2ndy)', fontSize: 12 }}>Impressions <IconChevronDown size={12} /></span>
            <button className="aw-card-menu"><IconMenu /></button>
          </div>
          <div className="aw-card-sub">Summary of the demographic groups your ads are reaching by age and gender</div>
          <div className="aw-demo-tabs">
            <button>Gender</button>
            <button className="active">Gender &amp; Age</button>
            <button>Age</button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '56px 1fr', gap: 8 }}>
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-around', fontSize: 11, color: 'var(--aw-text-2ndy)', padding: '0 8px 20px 0', textAlign: 'right' }}>
              <span>Male</span>
              <span>Female</span>
            </div>
            <div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', gap: 3 }}>
                {DEMOGRAPHICS_CELLS.flat().map((color, i) => (
                  <div key={i} className="aw-heat-cell" style={{ background: color }} />
                ))}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', gap: 3, paddingTop: 6, fontSize: 10, color: 'var(--aw-text-2ndy)', textAlign: 'center' }}>
                <span>18-24</span><span>25-34</span><span>35-44</span><span>45-54</span><span>55-64</span><span>65+</span>
              </div>
            </div>
          </div>
          <div className="aw-heat-h-note">Based on the 64% of your impressions with known gender and age. <IconInfo /></div>
          <div className="aw-card-footer">
            <a href="#" style={{ fontWeight: 500 }}>Gender &amp; Age</a>
          </div>
        </div>

        {/* R2C2 Day & hour */}
        <div className="aw-card">
          <div className="aw-card-header">
            <svg className="aw-card-icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth={1.6}/><path d="M12 7v5l3 2" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round"/></svg>
            <span className="aw-card-title">Day &amp; hour</span>
            <span style={{ color: 'var(--aw-text-2ndy)', fontSize: 12 }}>Impressions <IconChevronDown size={12} /></span>
            <button className="aw-card-menu"><IconMenu /></button>
          </div>
          <div className="aw-card-sub">Your performance by day of week and time of day</div>
          <div className="aw-demo-tabs">
            <button>Day</button>
            <button className="active">Day &amp; Hour</button>
            <button>Hour</button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '16px 1fr', gap: 6 }}>
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-around', fontSize: 10, color: 'var(--aw-text-2ndy)', paddingBottom: 20 }}>
              <span>S</span><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span>
            </div>
            <div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(24,1fr)', gridTemplateRows: 'repeat(7,14px)', gap: 2 }}>
                {DAYHOUR_PATTERN.flat().map((v, i) => (
                  <div key={i} style={{ background: HEAT_PALETTE[v] || HEAT_PALETTE[0], borderRadius: 1 }} />
                ))}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', paddingTop: 6, fontSize: 10, color: 'var(--aw-text-2ndy)' }}>
                <span>12AM</span><span style={{ textAlign: 'center' }}>6AM</span><span style={{ textAlign: 'center' }}>12PM</span><span style={{ textAlign: 'center' }}>6PM</span><span style={{ textAlign: 'right' }}>12AM</span>
              </div>
            </div>
          </div>
          <div className="aw-card-footer">
            <a href="#" style={{ fontWeight: 500 }}>Ad schedule</a>
          </div>
        </div>

        {/* R2C3 Draft campaigns */}
        <div className="aw-card">
          <div className="aw-card-header">
            <svg className="aw-card-icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M14 3h5v18H5V3h5" stroke="currentColor" strokeWidth={1.6}/><rect x="9" y="1" width="6" height="4" rx="1" stroke="currentColor" strokeWidth={1.6}/></svg>
            <span className="aw-card-title">Draft campaigns</span>
            <button className="aw-card-menu"><IconMenu /></button>
          </div>
          <div className="aw-card-sub">Continue creating your campaigns</div>
          <div>
            {[0,1,2,3].map(i => (
              <div key={i} className="aw-draft-item">
                <span className="aw-draft-icon">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none"><circle cx="11" cy="11" r="6" stroke="currentColor" strokeWidth={2.4}/><path d="m20 20-4-4" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round"/></svg>
                </span>
                <div className="body"><div className="name">L1 | Arcads.ai | 31-07-2026</div></div>
                <a href="#" className="resume">Resume draft</a>
              </div>
            ))}
          </div>
          <div className="aw-card-footer">
            <a href="#" style={{ fontWeight: 500 }}>See all drafts</a>
            <div className="aw-pager"><button>‹</button><span>1 / 4</span><button>›</button></div>
          </div>
        </div>

        {/* R3C1 Keywords */}
        <div className="aw-card">
          <div className="aw-card-header">
            <svg className="aw-card-icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M7 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm3 0 4 4-2 2 2 2 6-6-8-8" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round"/></svg>
            <span className="aw-card-title">Keywords</span>
            <button className="aw-card-head-btn">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth={2} strokeLinecap="round"/></svg>
              Add keyword
            </button>
            <button className="aw-card-menu"><IconMenu /></button>
          </div>
          <div className="aw-card-sub">Summary of how your keywords are performing</div>
          <table className="aw-mini-table">
            <thead>
              <tr>
                <th />
                <th className="num">Cost <IconChevronDown size={12} /></th>
                <th className="num">Clicks <IconChevronDown size={12} /></th>
                <th className="num">CTR <IconChevronDown size={12} /></th>
              </tr>
            </thead>
            <tbody>
              {KEYWORDS_ROWS.map((r, i) => (
                <tr key={i}>
                  <td><span className="dot-green" />{r.kw}</td>
                  <td className={r.hi ? 'num hi' : 'num'}>{r.cost}</td>
                  <td className="num">{r.clicks}</td>
                  <td className="num">{r.ctr}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="aw-card-footer">
            <span><a href="#" style={{ fontWeight: 500 }}>Keywords</a>{'  '}<a href="#" style={{ fontWeight: 500 }}>Negative keywords</a></span>
            <div className="aw-pager"><button>‹</button><span>1 / 2</span><button>›</button></div>
          </div>
        </div>

        {/* R3C2 Searches */}
        <div className="aw-card">
          <div className="aw-card-header">
            <svg className="aw-card-icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth={1.6}/><path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round"/></svg>
            <span className="aw-card-title">Searches</span>
            <span style={{ color: 'var(--aw-text-2ndy)', fontSize: 12 }}>Sort by: Impressions <IconChevronDown size={12} /></span>
            <button className="aw-card-menu"><IconMenu /></button>
          </div>
          <div style={{ color: 'var(--aw-text)', fontSize: 14, fontWeight: 400, padding: '4px 0' }}>Top searches and words within searches where people saw your ads</div>
          <div style={{ borderBottom: '1px solid var(--aw-border)', display: 'flex', gap: 32, padding: '8px 0 0' }}>
            <button style={{ padding: '8px 0', fontSize: 13, color: 'var(--aw-blue)', borderBottom: '2px solid var(--aw-blue)', fontWeight: 500, background: 'none' }}>Searches</button>
            <button style={{ padding: '8px 0', fontSize: 13, color: 'var(--aw-text-2ndy)', fontWeight: 500, background: 'none' }}>Words</button>
          </div>
          <div className="aw-chips-cloud">
            {SEARCH_CHIPS.map(s => <span key={s} className="aw-chip-ghost">{s}</span>)}
          </div>
          <div className="aw-card-footer">
            <a href="#" style={{ fontWeight: 500 }}>All searches</a>
            <div className="aw-pager"><button>‹</button><span>1 / 2</span><button>›</button></div>
          </div>
        </div>

        {/* R3C3 Billing */}
        <div className="aw-card">
          <div className="aw-card-header">
            <svg className="aw-card-icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><rect x="3" y="6" width="18" height="13" rx="2" stroke="currentColor" strokeWidth={1.6}/><path d="M3 10h18M8 15h4" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round"/></svg>
            <span className="aw-card-title">Billing</span>
            <button className="aw-card-menu"><IconMenu /></button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, paddingTop: 8 }}>
            <div>
              <div className="aw-bill-label">Balance as of Jul 31, 2026</div>
              <div className="aw-bill-big" style={{ paddingTop: 6 }}>UAH 679.07</div>
            </div>
            <div>
              <div className="aw-bill-label">Next automatic payment <IconInfo size={12} /></div>
              <div style={{ fontSize: 13, paddingTop: 8, color: 'var(--aw-text)' }}>You have no upcoming payments</div>
            </div>
          </div>
          <div style={{ paddingTop: 20 }}>
            <div className="aw-bill-label">Payment methods</div>
            <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 8, fontSize: 13, color: 'var(--aw-text)' }}>
              <span>Primary{'  '}Visa •••• 7049</span>
              <span style={{ color: 'var(--aw-text-2ndy)' }}>Backup{'  '}<a href="#">Add a backup</a></span>
            </div>
            <div className="aw-bill-warn">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="m12 3 10 18H2L12 3Z" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round"/><path d="M12 10v4M12 17v.5" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round"/></svg>
              <span>Your ads aren&apos;t running</span>
              <a href="#" style={{ fontWeight: 500, marginLeft: 4 }}>Fix it</a>
            </div>
          </div>
          <div className="aw-card-footer">
            <span><a href="#" style={{ fontWeight: 500 }}>View billing</a>{'  '}<a href="#" style={{ fontWeight: 500 }}>View statements and tax documents</a></span>
          </div>
        </div>

        {/* R4 Most-shown ads (span 2) */}
        <div className="aw-card" style={{ gridColumn: 'span 2' }}>
          <div className="aw-card-header">
            <svg className="aw-card-icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M4 6h16v10H4zM10 20h4M8 20h8" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round"/></svg>
            <span className="aw-card-title">Most-shown ads</span>
            <button className="aw-card-menu"><IconMenu /></button>
          </div>
          <div className="aw-ad-heads">
            <span className="aw-ad-head"><span className="dot-green" />R1-EverBee</span>
            <span style={{ color: 'var(--aw-text-hint)' }}>›</span>
            <span className="aw-ad-head"><span className="dot-green" />R1-EverBee_ADG</span>
          </div>
          <div className="aw-ad-preview">
            <div className="aw-ad-title">EverBee™ Etsy Automation Tool | EverBee™ : #1 Etsy Tool | Ever...</div>
            <div className="aw-ad-url"><span className="aw-ad-badge">Ad</span>www.everbee.io/official/platform</div>
            <div className="aw-ad-body">
              EverBee™ | Best products to sell on Etsy. Find the best-selling items on Etsy easily.<br />
              For Etsy Sellers, Find Trending Products on Etsy. EverBee™ Product Analytics.
            </div>
            <div className="aw-ad-sitelinks">
              <a>EverBee™ Etsy Shop Plan</a>
              <a>Sign Up for Free</a>
              <a>EverBee™ Store Plan</a>
              <a>EverBee™ Etsy Research</a>
            </div>
          </div>
          <div className="aw-ad-stats">
            <div><div className="h">Ad</div><div className="v" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}><span className="dot-green" />Enabled</div></div>
            <div><div className="h">Status</div><div className="v" style={{ fontSize: 13, color: 'var(--aw-text-2ndy)' }}>Eligible</div></div>
            <div><div className="h">Impressions</div><div className="v">55</div></div>
            <div><div className="h">Clicks <IconChevronDown size={12} /></div><div className="v">11</div></div>
            <div><div className="h">CTR <IconChevronDown size={12} /></div><div className="v">20.00%</div></div>
          </div>
          <div className="aw-card-footer">
            <span><a href="#" style={{ fontWeight: 500 }}>All ads</a>{'  '}<a href="#" style={{ fontWeight: 500 }}>All assets</a></span>
            <div className="aw-pager"><button>‹</button><span>1 / 2</span><button>›</button></div>
          </div>
        </div>

        {/* R4C3 Expert Help */}
        <div className="aw-card">
          <div className="aw-card-header">
            <svg className="aw-card-icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M20 15a2 2 0 0 1-2 2H8l-4 4V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9Z" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round"/></svg>
            <span className="aw-card-title">Expert Help</span>
            <button className="aw-card-menu"><IconMenu /></button>
          </div>
          <div className="aw-expert-body">
            <div>
              <div className="aw-expert-title">Get personalized, no-cost guidance from your dedicated Google Ads expert</div>
              <div className="aw-expert-text">Google Ads will contact you via phone or messaging app with customized help &amp; performance suggestions.</div>
            </div>
            <svg className="aw-expert-illust" viewBox="0 0 100 80" fill="none">
              <rect x="10" y="30" width="35" height="24" rx="2" fill="var(--action-quiet-bg)" stroke="var(--icon-stroke)" strokeWidth={1.5}/>
              <rect x="14" y="34" width="27" height="16" fill="var(--surface-panel)" stroke="var(--icon-stroke)" strokeWidth={1}/>
              <circle cx="20" cy="20" r="6" fill="var(--chart-series-3)"/>
              <path d="M12 34c0-6 4-10 8-10s8 4 8 10" stroke="var(--text-secondary)" strokeWidth={1.5} fill="none"/>
              <circle cx="75" cy="20" r="6" fill="var(--chart-series-4)"/>
              <path d="M67 34c0-6 4-10 8-10s8 4 8 10" stroke="var(--text-secondary)" strokeWidth={1.5} fill="none"/>
              <path d="M55 40h30v14H55z" fill="var(--status-good-bg)" stroke="var(--status-good-border)" strokeWidth={1.5}/>
              <path d="M60 45h20M60 50h15" stroke="var(--status-good-border)" strokeWidth={1}/>
            </svg>
          </div>
          <div className="aw-expert-form">
            <div className="aw-input select">United States <span className="chev"><IconChevronDown size={14} /></span></div>
            <input className="aw-input" placeholder="Enter phone number" />
            <a href="#" className="aw-expert-submit">Submit</a>
          </div>
          <div className="aw-expert-example">Example: (201) 555-0123</div>
          <div className="aw-card-footer" />
        </div>

        {/* LKCRM widget: Team Leaderboard */}
        <div className="aw-card">
          <div className="aw-card-header">
            <svg className="aw-card-icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><circle cx="9" cy="9" r="4" stroke="currentColor" strokeWidth={1.6}/><path d="M17 11a3 3 0 1 0 0-6 M3 20c1-3.5 3-5 6-5s5 1.5 6 5M15 20c.5-3 2-4 4.5-4S23 17 23.5 20" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round"/></svg>
            <span className="aw-card-title">Team Leaderboard<span className="lp-widget-tag">LKCRM</span></span>
            <button className="aw-card-menu"><IconMenu /></button>
          </div>
          <div className="aw-card-sub">Top performers by ad spend &amp; CTR (this month)</div>
          <table className="aw-mini-table">
            <thead>
              <tr><th>Employee</th><th className="num">Spend</th><th className="num">CTR</th></tr>
            </thead>
            <tbody>
              {TEAM_ROWS.map((r, i) => (
                <tr key={i}>
                  <td><span className={`lp-lead-avatar${r.cls ? ' ' + r.cls : ''}`}>{r.initials}</span>{r.name}</td>
                  <td className="num">{r.spend}</td>
                  <td className="num" style={{ color: r.good ? 'var(--aw-green)' : r.bad ? 'var(--aw-red)' : undefined }}>{r.ctr}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="aw-card-footer">
            <a href="#" style={{ fontWeight: 500 }}>View team</a>
            <div className="aw-pager"><button>‹</button><span>1 / 3</span><button>›</button></div>
          </div>
        </div>

        {/* LKCRM widget: Fund allocation */}
        <div className="aw-card">
          <div className="aw-card-header">
            <svg className="aw-card-icon" width="18" height="18" viewBox="0 0 24 24" fill="none"><rect x="3" y="6" width="18" height="13" rx="2" stroke="currentColor" strokeWidth={1.6}/><circle cx="12" cy="12.5" r="2.5" stroke="currentColor" strokeWidth={1.6}/></svg>
            <span className="aw-card-title">Fund allocation<span className="lp-widget-tag">LKCRM</span></span>
            <button className="aw-card-menu"><IconMenu /></button>
          </div>
          <div className="aw-card-sub">This account&apos;s funding sources</div>
          <div className="lp-donut-wrap">
            <svg width="120" height="120" viewBox="0 0 42 42">
              <circle cx="21" cy="21" r="15.9" fill="transparent" stroke="var(--border-decorative)" strokeWidth={6}/>
              <circle cx="21" cy="21" r="15.9" fill="transparent" stroke="var(--chart-series-2)" strokeWidth={6} strokeDasharray="55 45" strokeDashoffset={25} transform="rotate(-90 21 21)"/>
              <circle cx="21" cy="21" r="15.9" fill="transparent" stroke="var(--chart-series-4)" strokeWidth={6} strokeDasharray="30 70" strokeDashoffset={-30} transform="rotate(-90 21 21)"/>
              <circle cx="21" cy="21" r="15.9" fill="transparent" stroke="var(--chart-series-3)" strokeWidth={6} strokeDasharray="15 85" strokeDashoffset={-60} transform="rotate(-90 21 21)"/>
              <text x="21" y="20" textAnchor="middle" fontSize="6" fontFamily="Roboto" fill="var(--text-primary)" fontWeight="500">₴28,450</text>
              <text x="21" y="25" textAnchor="middle" fontSize="3.2" fontFamily="Roboto" fill="var(--text-secondary)">Total</text>
            </svg>
            <div className="lp-donut-legend">
              <div className="lp-donut-legend-row"><span className="sw" style={{ background: 'var(--chart-series-2)' }} /><span className="lbl">Main Fund</span><span className="val">55%</span></div>
              <div className="lp-donut-legend-row"><span className="sw" style={{ background: 'var(--chart-series-4)' }} /><span className="lbl">Emergency Reserve</span><span className="val">30%</span></div>
              <div className="lp-donut-legend-row"><span className="sw" style={{ background: 'var(--chart-series-3)' }} /><span className="lbl">Test Budget</span><span className="val">15%</span></div>
            </div>
          </div>
          <div className="aw-card-footer">
            <a href="#" style={{ fontWeight: 500 }}>Manage funds</a>
          </div>
        </div>

        {/* Placeholder LKCRM slot */}
        <div className="aw-card" style={{ justifyContent: 'center', alignItems: 'center', textAlign: 'center', color: 'var(--aw-text-hint)', fontSize: 13, background: 'transparent', border: '1px dashed var(--aw-border)' }}>
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round"/></svg>
          <div style={{ paddingTop: 8 }}>Add custom widget</div>
          <div style={{ paddingTop: 4, fontSize: 11 }}>(LKCRM slot)</div>
        </div>

      </div>

      <div style={{ padding: '24px 0', fontSize: 12, color: 'var(--aw-text-2ndy)' }}>
        <a href="#" style={{ color: 'var(--aw-link)' }}>Reporting is not real-time.</a> Time zone for all dates and times: (GMT-07:00) Pacific Time. <a href="#" style={{ color: 'var(--aw-link)' }}>Learn more</a><br />
        Some inventory may be provided through third party intermediaries.<br />
        You&apos;ll see Media Rating Council (MRC) accreditation noted in the column header&apos;s hover text for accredited metrics.
      </div>
    </div>
  );
}

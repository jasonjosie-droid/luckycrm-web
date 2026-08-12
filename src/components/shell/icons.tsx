// Icon registry — Material Symbols Outlined (fonts.google.com/icons · Apache 2.0).
// Variant locked: Outlined · FILL 0 · wght 400 · GRAD 0 · opsz 24 (IA v2 D10).
//
// Self-host: paths inlined below, KHÔNG icon-font/CDN. Slug = tên chính thức
// trên fonts.google.com/icons. Path là APPROXIMATION dựng offline theo semantic
// slug (DEMO_NOTES §4) — pixel-perfect polish khi có kết nối lấy SVG chính hãng
// và thay TỪNG path, KHÔNG đổi tên slug (nav-data.ts, AppBar, DrawerNav, RailNav
// tham chiếu slug).
//
// Utility slugs (chevron/menu/expand_more/help) là hợp đồng shell — RailNav,
// DrawerNav, AppBar đang import trực tiếp.

import type { SVGProps } from 'react';

export type IconName =
  // Section rails (7)
  | 'view_apps' | 'business_chip' | 'terminal' | 'campaign' | 'finance_mode'
  | 'diversity_2' | 'api'
  // Item icons — Overview / Operations / Tools / Ads / Finance / Management
  | 'donut_small' | 'handshake' | 'receipt_long' | 'mail'
  | 'radar' | 'trending_up' | 'link' | 'visibility' | 'layers' | 'schedule'
  | 'badge' | 'shield' | 'how_to_reg' | 'file_upload'
  | 'bar_chart_4_bars' | 'garage_money' | 'checkbook' | 'assessment'
  | 'group' | 'target' | 'event_available' | 'account_balance_wallet'
  | 'emoji_events' | 'account_tree'
  // Item icons — System (18)
  | 'admin_panel_settings' | 'workspaces' | 'star' | 'description' | 'key'
  | 'webhook' | 'backup' | 'notifications' | 'settings' | 'extension'
  | 'send' | 'vpn_key' | 'lock' | 'devices' | 'inventory_2' | 'bug_report'
  // AppBar / DrawerNav / RailNav utility
  | 'help' | 'menu' | 'search' | 'expand_more' | 'chevron_left' | 'chevron_right';

const P: Record<IconName, React.ReactElement> = {
  // ── Section rails ──────────────────────────────────────────────────────
  view_apps: (<><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>),
  business_chip: (<><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="8" y="8" width="8" height="8"/><path d="M9 2v2M15 2v2M9 20v2M15 20v2M2 9h2M2 15h2M20 9h2M20 15h2"/></>),
  terminal: (<><rect x="3" y="4" width="18" height="16" rx="1"/><path d="m7 9 3 3-3 3"/><line x1="13" y1="15" x2="17" y2="15"/></>),
  campaign: (<><path d="M3 11v2a2 2 0 0 0 2 2h1v4h3v-4l10 3V6L9 9H5a2 2 0 0 0-2 2z"/></>),
  finance_mode: (<><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/><path d="M7 15h4"/><circle cx="16" cy="15" r="1.5" fill="currentColor" stroke="none"/></>),
  diversity_2: (<><circle cx="12" cy="5" r="2.5"/><circle cx="5.5" cy="16" r="2.5"/><circle cx="18.5" cy="16" r="2.5"/><path d="M12 7.5v3M7 14l3.5-2M17 14l-3.5-2M7.5 17.5h9"/></>),
  api: (<><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3"/><circle cx="12" cy="12" r="3"/></>),

  // ── Overview / Operations ──────────────────────────────────────────────
  donut_small: (<><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 3v5"/><path d="M17.5 8.5 15 11"/></>),
  handshake: (<><path d="M11 5 8 8H4v6l4 4 4-4 4 4 4-4V8h-4l-3-3z"/><path d="M11 14 9 12"/></>),
  receipt_long: (<><path d="M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21z"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="9" y1="12" x2="15" y2="12"/><line x1="9" y1="16" x2="13" y2="16"/></>),
  mail: (<><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></>),

  // ── Tools ──────────────────────────────────────────────────────────────
  radar: (<><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12 20 6"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/></>),
  trending_up: (<><polyline points="3 17 9 11 13 15 21 7"/><polyline points="15 7 21 7 21 13"/></>),
  link: (<><path d="M10 14a3.5 3.5 0 0 1 0-5l3-3a3.5 3.5 0 0 1 5 5l-2 2"/><path d="M14 10a3.5 3.5 0 0 1 0 5l-3 3a3.5 3.5 0 0 1-5-5l2-2"/></>),
  visibility: (<><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></>),
  layers: (<><path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/><path d="m3 17 9 5 9-5"/></>),
  schedule: (<><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></>),

  // ── Ads ────────────────────────────────────────────────────────────────
  badge: (<><rect x="4" y="6" width="16" height="14" rx="2"/><path d="M9 6V4h6v2"/><circle cx="12" cy="12" r="2.5"/><path d="M8.5 17c.5-1.5 2-2.5 3.5-2.5s3 1 3.5 2.5"/></>),
  shield: (<><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/></>),
  how_to_reg: (<><circle cx="10" cy="8" r="4"/><path d="M2 21c0-4 3.5-7 8-7"/><polyline points="15 16 17.5 18.5 22 14"/></>),
  file_upload: (<><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="14 3 14 9 20 9"/><path d="m9 15 3-3 3 3"/><line x1="12" y1="12" x2="12" y2="18"/></>),

  // ── Finance ────────────────────────────────────────────────────────────
  bar_chart_4_bars: (<><line x1="5" y1="20" x2="5" y2="10"/><line x1="10" y1="20" x2="10" y2="4"/><line x1="15" y1="20" x2="15" y2="13"/><line x1="20" y1="20" x2="20" y2="7"/></>),
  garage_money: (<><path d="M3 10 12 4l9 6v10H3z"/><rect x="7" y="13" width="10" height="7"/><path d="M10 16h4"/></>),
  checkbook: (<><rect x="3" y="6" width="18" height="12" rx="1"/><path d="M3 10h18"/><line x1="7" y1="14" x2="13" y2="14"/><path d="m15 14 2 2 3-3"/></>),
  assessment: (<><rect x="4" y="4" width="16" height="16" rx="1"/><line x1="9" y1="17" x2="9" y2="13"/><line x1="12" y1="17" x2="12" y2="9"/><line x1="15" y1="17" x2="15" y2="11"/></>),

  // ── Management ─────────────────────────────────────────────────────────
  group: (<><circle cx="9" cy="9" r="3.5"/><path d="M2 20c0-3 3-5 7-5s7 2 7 5"/><circle cx="17" cy="8" r="2.5"/><path d="M17 13c2.5 0 5 1.5 5 4"/></>),
  target: (<><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/></>),
  event_available: (<><rect x="3" y="5" width="18" height="16" rx="1"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="8" y1="3" x2="8" y2="7"/><line x1="16" y1="3" x2="16" y2="7"/><polyline points="9 15 11 17 15 13"/></>),
  account_balance_wallet: (<><path d="M4 7h13a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4z"/><path d="M4 7V5a1 1 0 0 1 1-1h11"/><circle cx="16" cy="13" r="1.5" fill="currentColor" stroke="none"/><path d="M14 11h6v4h-6a2 2 0 0 1 0-4z"/></>),
  emoji_events: (<><path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5v2a3 3 0 0 0 3 3M16 6h3v2a3 3 0 0 1-3 3"/><line x1="10" y1="14" x2="14" y2="14"/><path d="M9 20h6l-1-4h-4z"/></>),
  account_tree: (<><rect x="3" y="4" width="6" height="4"/><rect x="15" y="2" width="6" height="4"/><rect x="15" y="10" width="6" height="4"/><rect x="15" y="18" width="6" height="4"/><path d="M9 6h3v14h3"/><path d="M12 12h3"/></>),

  // ── System items ───────────────────────────────────────────────────────
  admin_panel_settings: (<><path d="M12 2 4 5v7c0 4 3 7 8 8 5-1 8-4 8-8V5z"/><circle cx="12" cy="10" r="2"/><path d="M9 16c.5-1.5 1.5-2.5 3-2.5s2.5 1 3 2.5"/></>),
  workspaces: (<><rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="8" y="13" width="8" height="8" rx="1"/></>),
  star: (<polygon points="12 3 15 9.5 22 10.3 17 15.3 18.2 22 12 18.8 5.8 22 7 15.3 2 10.3 9 9.5"/>),
  description: (<><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="14 3 14 9 20 9"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="14" y2="17"/></>),
  key: (<><circle cx="8" cy="12" r="4"/><path d="m12 12 9 0"/><path d="m17 12 0 4"/><path d="m21 12 0 3"/></>),
  webhook: (<><circle cx="7" cy="17" r="3"/><circle cx="17" cy="17" r="3"/><circle cx="12" cy="7" r="3"/><path d="M10 17h4"/><path d="m9 15 3-5"/><path d="m15 15-3-5"/></>),
  backup: (<><path d="M4 7v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-4-4H6a2 2 0 0 0-2 2z"/><circle cx="12" cy="14" r="3"/><polyline points="12 11 12 8 15 8"/></>),
  notifications: (<><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></>),
  settings: (<><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/><circle cx="12" cy="12" r="4"/></>),
  extension: (<><path d="M9 3v3a1 1 0 0 1-1 1H5a2 2 0 0 0-2 2v3a1 1 0 0 0 1 1 2 2 0 0 1 0 4 1 1 0 0 0-1 1v3a2 2 0 0 0 2 2h3a1 1 0 0 0 1-1 2 2 0 0 1 4 0 1 1 0 0 0 1 1h3a2 2 0 0 0 2-2v-3a1 1 0 0 0-1-1 2 2 0 0 1 0-4 1 1 0 0 0 1-1V9a2 2 0 0 0-2-2h-3a1 1 0 0 1-1-1V3z"/></>),
  send: (<><path d="m3 3 18 9-18 9 4-9z"/><line x1="7" y1="12" x2="21" y2="12"/></>),
  vpn_key: (<><circle cx="7" cy="14" r="3.5"/><path d="M10.5 14H21"/><path d="M17 14v3M21 14v2"/></>),
  lock: (<><rect x="5" y="11" width="14" height="10" rx="1"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/><circle cx="12" cy="16" r="1.3" fill="currentColor" stroke="none"/></>),
  devices: (<><rect x="2" y="6" width="14" height="9" rx="1"/><rect x="15" y="10" width="7" height="10" rx="1"/><line x1="6" y1="19" x2="12" y2="19"/></>),
  inventory_2: (<><rect x="3" y="7" width="18" height="14" rx="1"/><path d="M3 7 5 3h14l2 4"/><line x1="9" y1="12" x2="15" y2="12"/></>),
  bug_report: (<><rect x="7" y="8" width="10" height="12" rx="5"/><path d="M12 8V5"/><path d="m9 5-2-2M15 5l2-2"/><line x1="4" y1="14" x2="7" y2="14"/><line x1="17" y1="14" x2="20" y2="14"/><line x1="4" y1="18" x2="7" y2="17"/><line x1="17" y1="17" x2="20" y2="18"/><line x1="12" y1="12" x2="12" y2="20"/></>),

  // ── AppBar / DrawerNav / RailNav utility ────────────────────────────────
  help: (<><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 5 0c0 1.5-2.5 2-2.5 3.5"/><circle cx="12" cy="16.5" r="1" fill="currentColor" stroke="none"/></>),
  menu: <path d="M4 6h16M4 12h16M4 18h16"/>,
  search: (<><circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35"/></>),
  expand_more: <path d="m6 9 6 6 6-6"/>,
  chevron_left: <path d="m15 18-6-6 6-6"/>,
  chevron_right: <path d="m9 18 6-6-6-6"/>,
};

export function Icon({ name, size = 20, ...rest }: { name: IconName; size?: number } & Omit<SVGProps<SVGSVGElement>, 'name'>) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size} height={size}
      fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
      {...rest}
    >
      {P[name]}
    </svg>
  );
}

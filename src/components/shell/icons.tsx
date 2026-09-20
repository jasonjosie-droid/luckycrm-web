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
  | 'badge' | 'shield' | 'how_to_reg' | 'file_upload' | 'contact_page'
  | 'bar_chart_4_bars' | 'garage_money' | 'checkbook' | 'assessment'
  | 'group' | 'target' | 'event_available' | 'account_balance_wallet'
  | 'emoji_events' | 'account_tree'
  // Item icons — System (18)
  | 'admin_panel_settings' | 'workspaces' | 'star' | 'description' | 'key'
  | 'webhook' | 'backup' | 'notifications' | 'settings' | 'extension'
  | 'send' | 'vpn_key' | 'lock' | 'devices' | 'inventory_2' | 'bug_report'
  // AppBar / DrawerNav / RailNav utility
  | 'help' | 'menu' | 'search' | 'expand_more' | 'unfold_more' | 'chevron_left' | 'chevron_right'
  // ── N6 sweep additions (D10) — DEMO_NOTES §1 + call-site derived ──────
  // Tool body actions (Jason chốt 12/08 · DEMO_NOTES §1 Tool body)
  | 'play_arrow' | 'stop' | 'save' | 'folder_open' | 'refresh' | 'delete'
  | 'rocket_launch' | 'push_pin' | 'auto_awesome' | 'edit' | 'close'
  | 'check_circle' | 'cancel' | 'filter_list' | 'check'
  // Status / notification / emphasis
  | 'warning' | 'info' | 'add_circle' | 'checklist' | 'do_not_disturb_on'
  | 'arrow_forward' | 'expand_less' | 'sync' | 'celebration' | 'lightbulb'
  | 'hourglass_top' | 'bolt' | 'power_settings_new' | 'verified_user'
  | 'confirmation_number'
  // ── Nt-3 P3 (13/08) — AdsScanner + AffiliatePrograms port from LuckyAds Ext ──
  | 'content_copy' | 'open_in_new'
  // Finance / money surface (cockpit + widget)
  | 'attach_money' | 'credit_card' | 'card_giftcard' | 'trending_down' | 'trending_flat' | 'help_outline'
  // Data widgets / lists / files
  | 'article' | 'folder' | 'person' | 'group_add' | 'science' | 'explore'
  | 'favorite' | 'receipt' | 'smart_toy' | 'business' | 'access_time'
  | 'download' | 'upload' | 'notification_important' | 'chat'
  | 'insights' | 'flight' | 'wave' | 'money';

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
  // K-AFFPROFILE-MODEL M2 (2026-09-13 · Master 2 · D412): nav icon for
  // /affiliate-profiles (Operations block). Persona-first · profile card shape.
  contact_page: (<><rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="10" r="2.5"/><path d="M8 17c.75-2 2-3 4-3s3.25 1 4 3"/></>),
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
  unfold_more: (<><path d="m8 9 4-4 4 4"/><path d="m16 15-4 4-4-4"/></>),
  chevron_left: <path d="m15 18-6-6 6-6"/>,
  chevron_right: <path d="m9 18 6-6-6-6"/>,

  // ── N6 sweep additions (D10) ────────────────────────────────────────────
  // Tool body actions
  play_arrow: <path d="M8 5v14l11-7z"/>,
  stop: <rect x="6" y="6" width="12" height="12" rx="1"/>,
  save: (<><path d="M5 5h11l3 3v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/><path d="M8 5v5h7V5"/><rect x="8" y="14" width="8" height="5"/></>),
  folder_open: (<><path d="M3 6a1 1 0 0 1 1-1h5l2 3h9v2H3z"/><path d="M3 10h18l-2 9H5z"/></>),
  refresh: (<><path d="M4 12a8 8 0 0 1 14-5.3"/><polyline points="18 3 18 8 13 8"/><path d="M20 12a8 8 0 0 1-14 5.3"/><polyline points="6 21 6 16 11 16"/></>),
  delete: (<><path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7v13a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></>),
  rocket_launch: (<><path d="M14 4c4 0 6 2 6 6l-3 3-6-6z"/><path d="M14 10c-3 3-6 5-8 5l-1 4 4-1c0-2 2-5 5-8z"/><circle cx="15" cy="9" r="1.3" fill="currentColor" stroke="none"/></>),
  push_pin: (<><path d="M14 3 9 8H5l4 4-5 5 1 1 5-5 4 4v-4l5-5z"/></>),
  auto_awesome: (<><path d="m12 3 1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></>),
  edit: (<><path d="M4 20h4L20 8l-4-4L4 16z"/><path d="m14 6 4 4"/></>),
  close: <path d="M6 6l12 12M18 6L6 18"/>,
  check: <polyline points="4 12 10 18 20 6"/>,
  check_circle: (<><circle cx="12" cy="12" r="9"/><polyline points="8 12 11 15 16 9"/></>),
  cancel: (<><circle cx="12" cy="12" r="9"/><path d="m8 8 8 8M16 8l-8 8"/></>),
  filter_list: <path d="M4 6h16M7 12h10M10 18h4"/>,

  // Status / notification / emphasis
  warning: (<><path d="M12 3 2 20h20z"/><line x1="12" y1="10" x2="12" y2="14"/><circle cx="12" cy="17" r="1" fill="currentColor" stroke="none"/></>),
  info: (<><circle cx="12" cy="12" r="9"/><line x1="12" y1="11" x2="12" y2="16"/><circle cx="12" cy="8" r="1" fill="currentColor" stroke="none"/></>),
  add_circle: (<><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></>),
  checklist: (<><polyline points="4 6 6 8 10 4"/><polyline points="4 13 6 15 10 11"/><polyline points="4 20 6 22 10 18"/><line x1="13" y1="6" x2="20" y2="6"/><line x1="13" y1="13" x2="20" y2="13"/><line x1="13" y1="20" x2="20" y2="20"/></>),
  do_not_disturb_on: (<><circle cx="12" cy="12" r="9"/><line x1="7" y1="12" x2="17" y2="12"/></>),
  arrow_forward: (<><line x1="4" y1="12" x2="20" y2="12"/><polyline points="14 6 20 12 14 18"/></>),
  expand_less: <path d="m6 15 6-6 6 6"/>,
  sync: (<><path d="M4 12a8 8 0 0 1 13-6"/><polyline points="17 3 17 7 13 7"/><path d="M20 12a8 8 0 0 1-13 6"/><polyline points="7 21 7 17 11 17"/></>),
  celebration: (<><path d="m3 21 4-12 10 10z"/><path d="M13 3v3M18 5l-2 2M21 10h-3M18 15l-2-2"/></>),
  lightbulb: (<><path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 1 4 10c-1 1-1.5 2-1.5 3h-5c0-1-.5-2-1.5-3a6 6 0 0 1 4-10z"/></>),
  hourglass_top: (<><path d="M6 3h12v3l-6 6 6 6v3H6v-3l6-6-6-6z"/><path d="M8 5h8v1L12 10 8 6z" fill="currentColor" stroke="none"/></>),
  bolt: <path d="M13 3 4 14h6l-2 7 9-11h-6z"/>,
  power_settings_new: (<><path d="M12 3v9"/><path d="M8 6a7 7 0 1 0 8 0"/></>),
  verified_user: (<><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><polyline points="8 12 11 15 16 9"/></>),
  confirmation_number: (<><path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z"/><line x1="10" y1="10" x2="10" y2="14"/><line x1="14" y1="10" x2="14" y2="14"/></>),

  // Finance / money surface
  attach_money: (<><line x1="12" y1="3" x2="12" y2="21"/><path d="M16 7h-5.5a2.5 2.5 0 0 0 0 5h3a2.5 2.5 0 0 1 0 5H8"/></>),
  credit_card: (<><rect x="3" y="6" width="18" height="12" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="7" y1="15" x2="11" y2="15"/></>),
  card_giftcard: (<><rect x="3" y="8" width="18" height="12" rx="1"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="12" y1="8" x2="12" y2="20"/><path d="M8 8c0-3 4-4 4-1 0-3 4-2 4 1"/></>),
  trending_down: (<><polyline points="3 7 9 13 13 9 21 17"/><polyline points="15 17 21 17 21 11"/></>),
  trending_flat: (<><polyline points="3 12 18 12"/><polyline points="15 8 21 12 15 16"/></>),
  help_outline: (<><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 0 1 5 0c0 1.5-1 1.9-2 2.6-.5.4-.5 1-.5 1.4"/><circle cx="12" cy="17" r="1" fill="currentColor" stroke="none"/></>),

  // Data / lists / files
  article: (<><rect x="4" y="4" width="16" height="16" rx="2"/><line x1="7" y1="9" x2="17" y2="9"/><line x1="7" y1="13" x2="17" y2="13"/><line x1="7" y1="17" x2="13" y2="17"/></>),
  folder: (<><path d="M3 6a1 1 0 0 1 1-1h5l2 3h9v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/></>),
  person: (<><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.5-7 8-7s8 3 8 7"/></>),
  group_add: (<><circle cx="9" cy="9" r="3.5"/><path d="M2 20c0-3 3-5 7-5s7 2 7 5"/><line x1="18" y1="7" x2="18" y2="13"/><line x1="15" y1="10" x2="21" y2="10"/></>),
  science: (<><path d="M9 3v6l-5 10a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1L15 9V3"/><line x1="8" y1="3" x2="16" y2="3"/><line x1="6" y1="15" x2="18" y2="15"/></>),
  explore: (<><circle cx="12" cy="12" r="9"/><path d="m8 16 3-6 5-2-3 6z"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/></>),
  favorite: <path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11z"/>,
  receipt: (<><path d="M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5z"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="9" y1="12" x2="15" y2="12"/></>),
  smart_toy: (<><rect x="4" y="8" width="16" height="11" rx="2"/><path d="M12 4v4"/><circle cx="9" cy="13" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="13" r="1" fill="currentColor" stroke="none"/><line x1="9" y1="17" x2="15" y2="17"/></>),
  business: (<><rect x="3" y="10" width="8" height="11"/><rect x="11" y="4" width="10" height="17"/><line x1="14" y1="8" x2="14" y2="8.01"/><line x1="18" y1="8" x2="18" y2="8.01"/><line x1="14" y1="13" x2="14" y2="13.01"/><line x1="18" y1="13" x2="18" y2="13.01"/></>),
  access_time: (<><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></>),
  download: (<><line x1="12" y1="4" x2="12" y2="16"/><polyline points="7 11 12 16 17 11"/><line x1="5" y1="20" x2="19" y2="20"/></>),
  upload: (<><line x1="12" y1="20" x2="12" y2="8"/><polyline points="7 13 12 8 17 13"/><line x1="5" y1="4" x2="19" y2="4"/></>),
  notification_important: (<><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/><line x1="12" y1="8" x2="12" y2="12"/><circle cx="12" cy="14.5" r="1" fill="currentColor" stroke="none"/></>),
  chat: (<><path d="M4 5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H9l-5 4z"/></>),
  insights: (<><polyline points="4 17 10 11 13 14 20 7"/><circle cx="4" cy="17" r="1.5" fill="currentColor" stroke="none"/><circle cx="10" cy="11" r="1.5" fill="currentColor" stroke="none"/><circle cx="13" cy="14" r="1.5" fill="currentColor" stroke="none"/><circle cx="20" cy="7" r="1.5" fill="currentColor" stroke="none"/></>),
  flight: <path d="M3 12 12 3l2 2-4 5h5l3-3 2 2-3 3v5l-5-4-5 4-2-2 3-3z"/>,
  wave: (<><path d="M3 12c2-3 4-3 6 0s4 3 6 0 4-3 6 0"/><path d="M3 17c2-3 4-3 6 0s4 3 6 0 4-3 6 0"/></>),
  money: (<><rect x="3" y="7" width="18" height="10" rx="1"/><circle cx="12" cy="12" r="2.5"/><path d="M6 10v.01M18 14v.01"/></>),

  // ── Nt-3 P3 · AdsScanner + AffiliatePrograms port additions ────────────
  // vpn_key đã có sẵn từ N6 sweep (line 108) — Nt-3 chỉ thêm 2 slug mới.
  content_copy: (<><rect x="8" y="8" width="12" height="12" rx="1"/><path d="M16 4H5a1 1 0 0 0-1 1v11"/></>),
  open_in_new: (<><path d="M14 3h7v7"/><path d="M21 3l-9 9"/><path d="M19 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h6"/></>),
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

// K-DASH-V2-HF-α (2026-09-07 · Jason phán · Issue 5): Material Symbols Outlined font glyph icon.
// Renders as `<span>` consuming the MS Outlined font loaded in root layout (src/app/layout.tsx).
// Pixel-perfect vector glyphs replacing hand-drawn SVG approximations for /dashboard
// rail + drawer nav (Dashboard v2.dc.html spec §rail-nav §7 · §drawer-nav §5).
// IconName slug (100+) maps 1:1 to fonts.google.com/icons slug — no translation needed.
// FILL 0 · wght 400 · GRAD 0 · opsz 20 (default MS Outlined variant · D371 spec-parity).
//
// K-AFFOFF-V2-β (2026-09-08 · D379 §MSICON-SCOPE extension per D380): MSIconName is
// a SUPERSET of IconName carrying route-surface MS glyphs that don't need SVG fallback
// (D379 §MSICON-SCOPE sunset allows route-level MS binding · SVG Icon() consumer set
// is separate concern per Option-y split). Real Material Symbols Outlined slugs
// verified against fonts.google.com/icons registry. CẤM invent slug (D379 Error J).
//
// K-TREASURY-FUND-V2-α (2026-09-08 · D383): +14 slugs verified against the
// Material Symbols Outlined codepoints registry (google/material-design-icons)
// for Treasury Fund v2.dc.html spec parity. `redeem` already present above.
// grid_view·memory·payments = rail nav icons (shared shell, spec:70/74/78).
// account_balance·balance·savings·output·functions·calendar_month·sync_alt·
// business_center·table_chart·unfold_more_double·unfold_less_double = route
// content icons (KPI cards · formula strip · date pill · tier headers ·
// toolbar) spec:107/111/136/137/151/157/180/213/322/384/421.
export type MSIconName =
  | IconName
  | 'add' | 'block' | 'experiment' | 'gpp_bad' | 'pause_circle' | 'redeem' | 'stop_circle'
  | 'grid_view' | 'memory' | 'payments' | 'account_balance' | 'balance'
  | 'unfold_more_double' | 'unfold_less_double' | 'savings' | 'output' | 'functions'
  | 'calendar_month' | 'sync_alt' | 'business_center' | 'table_chart'
  // K-AOD-α (2026-09-13 · D398 · D379 §MSICON-SCOPE extension for
  // /affiliate-offers/[id] spec parity): 37 Material Symbols Outlined slugs
  // measured missing from MSIconName at icons.tsx:227 during BOOT-5 grep.
  // Each verified against fonts.google.com/icons registry (Error J rule).
  // Consumers span α (shell/spine · chevron_right/unfold_more/question_mark)
  // + β (KPI + hero + timeline + STAFF) + γ (enrichment + campaign table)
  // + δ (topup/expense) + ε (audit rail). Note: some slugs also live in the
  // SVG IconName registry above (chevron_right, unfold_more, expand_more,
  // handshake, badge, redeem, calendar_month, mail, close, download,
  // arrow_forward, check, task_alt, dashboard, campaign, save, search,
  // refresh, verified, sync, lock, link, block) — duplicating them in the
  // MSIconName union is a no-op (TS unions dedupe) but keeps this list
  // reviewable against the spec-parity assertions A39-A78.
  | 'account_balance_wallet' | 'add_circle' | 'alt_route' | 'arrow_forward'
  | 'assignment_ind' | 'attach_money' | 'badge' | 'campaign' | 'check'
  | 'checklist' | 'chevron_right' | 'contact_page' | 'content_copy'
  | 'credit_card' | 'dashboard' | 'download' | 'expand_more' | 'fingerprint'
  | 'handshake' | 'hourglass_top' | 'language' | 'link' | 'lock' | 'mail'
  | 'monitoring' | 'question_mark' | 'refresh' | 'save' | 'search' | 'speed'
  | 'sync' | 'task_alt' | 'travel_explore' | 'trending_up' | 'unfold_more'
  | 'verified' | 'workspace_premium'
  // K-AFFPROFILE-PAGES-V2 · kỳ 3 (2026-09-15 · D440): 13 slugs consumed by
  // α MasterDataDetailShell / IdentityHeader / NetworkTablist / KpiStrip /
  // RelatedSidebar + β profile detail 5-tab + γ account detail 3-tab.
  // Each verified against fonts.google.com/icons (Material Symbols Outlined).
  // Consumers annotated inline for E35 ship-report tokenization.
  | 'account_circle'   // β Overview Related · γ hero fallback
  | 'archive'          // β/γ header action
  | 'bolt'             // β Quick Actions sidebar header
  | 'delete'           // γ Detail actions column
  | 'edit'             // β/γ Sửa button + row action
  | 'history'          // β/γ Lịch sử tab
  | 'home_storage'     // γ self-hosted kind badge
  | 'hub'              // β Related sidebar header
  | 'info'             // β Persona Summary sidebar header
  | 'key'              // γ vault section title (password reveal card)
  | 'open_in_new'      // γ tab-body-header "Mở trang <Network>" button
  | 'storefront'       // γ marketplace kind badge
  | 'swap_horiz'       // β Handover pill button
  // K-MONEY-HF-δ-2 (2026-09-20 · Analytics Hub v8 canonical · gap-list δ.10.3):
  // 12 slugs consumed by v8 shell components (AnalyticsHubShell + section
  // atoms + AI panel controls) per Analytics-Hub-v8-canonical.dc.html.
  // Each verified against fonts.google.com/icons (Material Symbols Outlined).
  | 'picture_as_pdf'          // S1 · Export PDF button
  | 'menu'                    // Mobile · hamburger fab
  | 'trending_down'           // S2 chip Δ negative + S3 bar
  | 'warning'                 // S2 MTD warning banner
  | 'local_fire_department'   // S2 chip · Đốt / tháng
  | 'ads_click'               // S3 icon · Ads breakdown row
  | 'home_work'               // S3 icon · OpCost row
  | 'receipt_long'            // S3 icon · Tax + Fee row
  | 'filter_alt'              // S8 AI · Phạm vi picker
  | 'tune'                    // S8 AI · Ngữ cảnh header
  | 'neurology'               // S8 AI · Model picker
  | 'auto_awesome';           // S8 AI · Send + Đang phân tích

export function MSIcon({ name, size = 20, style: callerStyle, ...rest }: { name: MSIconName; size?: number } & Omit<React.HTMLAttributes<HTMLSpanElement>, 'name'>) {
  // K-AOD-β-HF4 (2026-09-14 · Jason audit) — TypeScript `Omit<..., 'style'>`
  // is ERASED at runtime; the pre-HF4 spread pattern `{...rest as Omit<...>}`
  // still spread `style` from `rest`, OVERWRITING the base style object with
  // just the caller's `{color: ...}` inline. Result on prod: glyph rendered
  // as literal text (Inter Tight font instead of Material Symbols) because
  // fontFamily / fontSize / fontVariationSettings / display were stripped.
  // Fix: destructure `style` out of the props by name at parameter-binding
  // time, then merge caller's style AFTER the base declarations so it wins
  // per-key without eliminating the base font declarations.
  return (
    <span
      aria-hidden="true"
      style={{
        fontFamily: "'Material Symbols Outlined'",
        fontSize: size,
        lineHeight: 1,
        fontVariationSettings: "'FILL' 0, 'wght' 400, 'GRAD' 0, 'opsz' 20",
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: size,
        ...callerStyle,
      }}
      {...rest}
    >
      {name}
    </span>
  );
}

// K-ADS-SCANNER-UX-EXTRACT · CP-2 · shared types + constants (moved from AdsScannerClient.tsx monolith).
// Behavior-preserve: identical values, no rename.

export type Mode = 'domain' | 'advertiser';
export type View = 'ads' | 'domains' | 'advertisers' | 'sessions';
// K-ADS-SCANNER-UX-EXTRACT · CP-3 · D357/D316 clause 2 · dropped 'new' (Mới Nhú) chip
// per Jason 06/09 palette 4-hue (Tất cả · Đang chạy · Winner · VIP). "Mới" data affordance
// preserved as per-row CreativeIdCell badge (M25).
export type StatusMode = 'all' | 'active' | 'winner' | 'vip';

export type AdCreative = {
  id: string; advertiserId: string; creativeId?: string | null; advertiserName?: string | null;
  domain?: string | null; format: string;
  firstShown?: string | null; lastShown?: string | null; daysRunning?: number | null;
  imageUrl?: string | null; region?: string | null; isOwner: boolean;
  ownerScore?: number | null; ownerSignals?: unknown;
  crawledAt?: string | null;
  monthlyVisits?: number | null;
};

export type DomainAgg = { domain: string; creatives: number; firstShown?: string | null; lastShown?: string | null };
export type AdvertiserAgg = { advertiserId: string; advertiserName: string; creatives: number; firstShown?: string | null; lastShown?: string | null };
export type ScanSession = {
  id: string; mode: string; targets: unknown; format: string; limit: number;
  status: string; totalTargets: number; doneTargets: number; totalCreatives: number;
  startedAt: string; finishedAt?: string | null; errorMessage?: string | null;
};

export type ScanConfig = {
  mode: Mode; format: string; limit: string; country: string;
  startDate: string; endDate: string;
};

export type TrafficFilter = '' | '1m' | '100k' | '10k' | 'lt10k' | 'none';

export const FORMATS = ['ALL', 'TEXT', 'IMAGE', 'VIDEO'];
export const LIMITS = [
  { v: '100', l: '100' }, { v: '500', l: '500' }, { v: '1000', l: '1.000' },
  { v: '5000', l: '5.000' }, { v: '0', l: 'Tất cả' },
];
export const PAGE_SIZES = ['100', '200', '300', '400', '500', 'all'];
export const COUNTRIES = [
  { v: '', l: 'Mọi quốc gia' },
  { v: 'US', l: 'US · United States' }, { v: 'GB', l: 'GB · United Kingdom' },
  { v: 'DE', l: 'DE · Germany' }, { v: 'FR', l: 'FR · France' },
  { v: 'VN', l: 'VN · Vietnam' }, { v: 'JP', l: 'JP · Japan' },
  { v: 'AU', l: 'AU · Australia' }, { v: 'CA', l: 'CA · Canada' },
];

import type { IconName } from '@/components/shell/icons';
import type { ChipHueSlot } from '@/components/filter-chips/StatusChipRow';

// D357 4-hue palette (Q88 B chrome mono for reset). "Mới Nhú" dropped CP-3 per Jason 06/09.
export const STATUS_TABS: Array<{ v: StatusMode; l: string; icon?: IconName; hint: string; hueSlot?: ChipHueSlot }> = [
  { v: 'all',    l: 'Tất cả',   hint: 'Không filter' },                        // chrome mono
  { v: 'active', l: 'Đang chạy', hint: 'Last shown trong X ngày', hueSlot: 'orange' },
  { v: 'winner', l: 'Winner',   icon: 'rocket_launch', hint: 'Days running ≥ N', hueSlot: 'green' },
  { v: 'vip',    l: 'VIP',      icon: 'star', hint: 'Advertiser có ≥N creative & ≥M ngày (chỉ view Advertisers)', hueSlot: 'violet' },
];

export const LS_SCAN_CONFIG = 'lkcrm-ads-scanner-config';

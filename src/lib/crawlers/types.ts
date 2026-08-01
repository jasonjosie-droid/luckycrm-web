// Shared types cho crawler pipeline.
// Mọi crawler phải implement `CrawlerModule` để plug vào registry.

export type CrawlerPlatform = 'rewardful' | 'goaffpro' | 'uppromote' | 'google-ads-transparency';

export type CrawlerProgress =
  | { type: 'status'; message: string }
  | { type: 'progress'; phase: 'discover' | 'scrape'; done?: number; total?: number; percent?: number; found: number }
  | { type: 'program'; data: PartialProgram }
  | { type: 'creative'; data: PartialCreative }
  | { type: 'done'; total: number; created: number; updated: number; dead: number }
  | { type: 'error'; message: string };

export type PartialProgram = {
  platform: string;
  externalId: string;
  name: string;
  domain?: string;
  signupUrl?: string;
  logoUrl?: string;
  description?: string;
  commission?: string;
  commissionType?: string;
  cookieDuration?: string;
  commissionDur?: string;
  currency?: string;
  category?: string;
  status?: string;
  autoApprove?: boolean;
  extra?: Record<string, unknown>;
};

export type PartialCreative = {
  advertiserId: string;
  creativeId: string;
  advertiserName?: string;
  domain?: string;
  format: 'text' | 'image' | 'video' | 'unknown';
  firstShown?: string;
  lastShown?: string;
  daysRunning?: number;
  imageUrl?: string;
  region?: string;
};

export type CrawlerOptions = {
  limit?: number;                          // max results, 0 = unlimited
  query?: Record<string, unknown>;         // platform-specific: {token, mode, value, type,...}
  proxies?: string[];                      // decrypted proxy URLs (only used cho google-ads-transparency)
  abortSignal?: AbortSignal;               // external cancel
};

export type OnProgress = (event: CrawlerProgress) => void;

export type CrawlerModule = {
  platform: CrawlerPlatform;
  displayName: string;
  needsAuth: boolean;                      // true = cần token / credential (UpPromote)
  needsProxy: boolean;                     // true = warn user nếu proxy pool rỗng (google-ads-transparency)
  run(onProgress: OnProgress, options: CrawlerOptions): Promise<PartialProgram[] | PartialCreative[]>;
};

// Crawler registry — thêm crawler mới = 1 dòng dưới đây.
// Ai muốn dispatch: import `getCrawler(platform)` → check tồn tại → gọi `.run()`.
// Crawler thật sự (P1+) chưa wire — placeholder throw để P0 xanh, tránh bậy nhầm.

import type { CrawlerModule, CrawlerPlatform } from './types';

const REGISTRY = new Map<CrawlerPlatform, CrawlerModule>();

export function registerCrawler(module: CrawlerModule): void {
  REGISTRY.set(module.platform, module);
}

export function getCrawler(platform: string): CrawlerModule | null {
  return REGISTRY.get(platform as CrawlerPlatform) || null;
}

export function listCrawlers(): CrawlerModule[] {
  return [...REGISTRY.values()];
}

export const CRAWLER_PLATFORMS: CrawlerPlatform[] = [
  'rewardful',
  'goaffpro',
  'uppromote',
  'google-ads-transparency',
];

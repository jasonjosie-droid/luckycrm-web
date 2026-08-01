// Central register — import từ mọi crawler module + đăng ký registry.
// Chỉ import file này ở API route level để tránh side effect bên trong dev tool.

import { registerCrawler } from './registry';
import { rewardfulCrawler } from './rewardful';
import { goaffproCrawler } from './goaffpro';
import { uppromoteCrawler } from './uppromote';

let bootstrapped = false;

export function bootstrapCrawlers(): void {
  if (bootstrapped) return;
  registerCrawler(rewardfulCrawler);
  registerCrawler(goaffproCrawler);
  registerCrawler(uppromoteCrawler);
  // Google Ads Transparency đăng ký ở P2 riêng (crawler khác shape — trả PartialCreative, không phải PartialProgram).
  bootstrapped = true;
}

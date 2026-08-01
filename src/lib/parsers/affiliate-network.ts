// Affiliate Network detection — port từ LuckyAds lib/affiliate-network.js.
// 29+ network signature dict, ranked host>url>script>text>selector.
// registerLinkFor(network, domain) build best-guess signup URL theo brand slug.

export const AFFILIATE_PATH_PATTERNS: string[] = [
  '/affiliate', '/affiliates', '/affiliate-program', '/affiliate-programs',
  '/affiliate-signup', '/affiliate-registration', '/affiliate-policy', '/affiliate-terms',
  '/affiliate-partners', '/affiliate-marketing',
  '/partner', '/partners', '/partner-program', '/partner-programs', '/partner-with-us',
  '/become-a-partner', '/become-an-affiliate', '/become-an-ambassador',
  '/ambassador', '/ambassadors', '/ambassador-program', '/ambassador-registration',
  '/collab', '/collabs', '/collaborate', '/collaborations', '/influencer', '/influencers',
  '/influencer-program', '/creator', '/creators', '/creator-program',
  '/pages/affiliate', '/pages/affiliates', '/pages/affiliate-program',
  '/pages/affiliate-signup', '/pages/affiliate-registration', '/pages/affiliate-policy',
  '/pages/ambassador', '/pages/ambassador-registration', '/pages/ambassadors',
  '/pages/partner', '/pages/partners', '/pages/partner-program',
  '/pages/collab', '/pages/collabs', '/pages/collaborate',
  '/pages/become-an-affiliate', '/pages/become-an-ambassador',
  '/pages/influencer', '/pages/influencer-program', '/pages/creator', '/pages/creators',
  '/en-us/pages/programme-ambassadrice', '/fr/pages/programme-ambassadrice',
  '/en/affiliate', '/en/partner', '/en/affiliates',
  '/refer', '/referrals', '/referral-program', '/referral-programs', '/referral',
  '/pages/referral-program', '/pages/referrals', '/pages/refer-a-friend', '/refer-a-friend',
  '/rewards', '/loyalty', '/earn',
  '/pages/authorized-partner', '/pages/acasis-authorized-partner',
  '/pages/distributor', '/distributors', '/pages/distributors',
  '/pages/reseller', '/resellers', '/pages/resellers', '/wholesale', '/pages/wholesale',
  '/pages/become-a-distributor', '/pages/become-a-reseller',
];

type SignatureType = 'host' | 'url' | 'script' | 'text' | 'selector';
type SlugBuilder = (slug: string) => string;
type Signature = { network: string; type: SignatureType; pattern: RegExp | string; registerSlug: SlugBuilder };

const SIGNATURES: Signature[] = [
  { network: 'UpPromote', type: 'host', pattern: /\baf\.uppromote\.com$/i, registerSlug: (s) => `https://af.uppromote.com/${s}/register` },
  { network: 'UpPromote', type: 'url', pattern: /(?:af\.|marketplace\.)uppromote\.com/i, registerSlug: (s) => `https://af.uppromote.com/${s}/register` },
  { network: 'UpPromote', type: 'script', pattern: /uppromote\.com/i, registerSlug: (s) => `https://af.uppromote.com/${s}/register` },
  { network: 'GoAffPro', type: 'host', pattern: /\.goaffpro\.com$/i, registerSlug: (s) => `https://${s}.goaffpro.com/create-account` },
  { network: 'GoAffPro', type: 'url', pattern: /goaffpro\.com/i, registerSlug: (s) => `https://${s}.goaffpro.com/create-account` },
  { network: 'GoAffPro', type: 'script', pattern: /goaffpro\.com/i, registerSlug: (s) => `https://${s}.goaffpro.com/create-account` },
  { network: 'Tolt.io', type: 'host', pattern: /\btolt\.io$/i, registerSlug: (s) => `https://${s}.tolt.io/signup` },
  { network: 'Tolt.io', type: 'url', pattern: /\btolt\.io/i, registerSlug: (s) => `https://${s}.tolt.io/signup` },
  { network: 'Tolt.io', type: 'script', pattern: /tolt\.io/i, registerSlug: (s) => `https://${s}.tolt.io/signup` },
  { network: 'FirstPromoter', type: 'host', pattern: /\bfirstpromoter\.com$/i, registerSlug: (s) => `https://${s}.firstpromoter.com` },
  { network: 'FirstPromoter', type: 'url', pattern: /firstpromoter\.com/i, registerSlug: (s) => `https://${s}.firstpromoter.com` },
  { network: 'FirstPromoter', type: 'script', pattern: /firstpromoter\.com/i, registerSlug: (s) => `https://${s}.firstpromoter.com` },
  { network: 'Rewardful', type: 'host', pattern: /\b(wdfl\.co|getrewardful\.com)$/i, registerSlug: (s) => `https://${s}.wdfl.co/signup` },
  { network: 'Rewardful', type: 'url', pattern: /(?:wdfl\.co|getrewardful\.com)/i, registerSlug: (s) => `https://${s}.wdfl.co/signup` },
  { network: 'Rewardful', type: 'script', pattern: /(?:wdfl\.co|getrewardful\.com|rewardful)/i, registerSlug: (s) => `https://${s}.wdfl.co/signup` },
  { network: 'Rewardful', type: 'selector', pattern: 'script[data-rewardful]', registerSlug: (s) => `https://${s}.wdfl.co/signup` },
  { network: 'PartnerStack', type: 'host', pattern: /\bpartnerstack\.com$/i, registerSlug: () => 'https://app.partnerstack.com/signup' },
  { network: 'PartnerStack', type: 'url', pattern: /partnerstack\.com/i, registerSlug: () => 'https://app.partnerstack.com/signup' },
  { network: 'PartnerStack', type: 'script', pattern: /partnerstack\.com/i, registerSlug: () => 'https://app.partnerstack.com/signup' },
  { network: 'PartnerStack', type: 'host', pattern: /\bgrsm\.io$/i, registerSlug: () => 'https://app.partnerstack.com/signup' },
  { network: 'Tapfiliate', type: 'host', pattern: /\btapfiliate\.com$/i, registerSlug: (s) => `https://${s}.tapfiliate.com/signup` },
  { network: 'Tapfiliate', type: 'url', pattern: /tapfiliate\.com/i, registerSlug: (s) => `https://${s}.tapfiliate.com/signup` },
  { network: 'Tapfiliate', type: 'script', pattern: /tapfiliate\.com/i, registerSlug: (s) => `https://${s}.tapfiliate.com/signup` },
  { network: 'Trackdesk', type: 'url', pattern: /trackdesk\.com/i, registerSlug: (s) => `https://${s}.trackdesk.com/sign-up` },
  { network: 'Trackdesk', type: 'script', pattern: /trackdesk\.com/i, registerSlug: (s) => `https://${s}.trackdesk.com/sign-up` },
  { network: 'Post Affiliate Pro', type: 'url', pattern: /(?:postaffiliatepro\.com|paplead\.com|paplinks\.com)/i, registerSlug: (s) => `https://${s}.postaffiliatepro.com/affiliates/signup.php` },
  { network: 'Post Affiliate Pro', type: 'script', pattern: /postaffiliatepro\.com|paplead\.com|paplinks\.com/i, registerSlug: (s) => `https://${s}.postaffiliatepro.com/affiliates/signup.php` },
  { network: 'Refersion', type: 'url', pattern: /refersion\.com|refersion\.net/i, registerSlug: (s) => `https://${s}.refersion.com/affiliate/registration` },
  { network: 'Refersion', type: 'script', pattern: /refersion\.com|refersion\.net/i, registerSlug: (s) => `https://${s}.refersion.com/affiliate/registration` },
  { network: 'Refersion', type: 'url', pattern: /\/widget\/refersion|data-refersion|refersion[_-]widget/i, registerSlug: (s) => `https://${s}.refersion.com/affiliate/registration` },
  { network: 'Affiliatly', type: 'url', pattern: /affiliatly\.com/i, registerSlug: () => 'https://affiliatly.com/register' },
  { network: 'Affiliatly', type: 'script', pattern: /affiliatly\.com/i, registerSlug: () => 'https://affiliatly.com/register' },
  { network: 'Social Snowball', type: 'url', pattern: /socialsnowball\.io/i, registerSlug: () => 'https://app.socialsnowball.io/signup' },
  { network: 'Social Snowball', type: 'script', pattern: /socialsnowball\.io/i, registerSlug: () => 'https://app.socialsnowball.io/signup' },
  { network: 'Shopify Collabs', type: 'url', pattern: /collabs\.shopify\.com/i, registerSlug: () => 'https://collabs.shopify.com' },
  { network: 'Shopify Collabs', type: 'script', pattern: /collabs\.shopify\.com/i, registerSlug: () => 'https://collabs.shopify.com' },
  { network: 'Dub Partners', type: 'url', pattern: /partners\.dub\.co|dub\.co\/partners/i, registerSlug: () => 'https://partners.dub.co/signup' },
  { network: 'Dub Partners', type: 'script', pattern: /dub\.co/i, registerSlug: () => 'https://partners.dub.co/signup' },
  { network: 'LemonSqueezy', type: 'url', pattern: /(?:lemonsqueezy\.com\/affiliates|app\.lemonsqueezy\.com\/affiliates)/i, registerSlug: () => 'https://app.lemonsqueezy.com/affiliates/sign-up' },
  { network: 'LemonSqueezy', type: 'script', pattern: /lemonsqueezy\.com/i, registerSlug: () => 'https://app.lemonsqueezy.com/affiliates/sign-up' },
  { network: 'Reditus', type: 'url', pattern: /getreditus\.com|reditus\.io/i, registerSlug: () => 'https://app.getreditus.com/signup' },
  { network: 'Reditus', type: 'script', pattern: /getreditus\.com|reditus\.io/i, registerSlug: () => 'https://app.getreditus.com/signup' },
  { network: 'BixGrow', type: 'url', pattern: /bixgrow\.com/i, registerSlug: () => 'https://app.bixgrow.com/affiliate/signup' },
  { network: 'BixGrow', type: 'script', pattern: /bixgrow\.com/i, registerSlug: () => 'https://app.bixgrow.com/affiliate/signup' },
  { network: 'ShareASale', type: 'url', pattern: /shareasale\.com/i, registerSlug: () => 'https://account.shareasale.com/newsignup.cfm' },
  { network: 'Awin', type: 'url', pattern: /(?:awin\.com|awin1\.com)/i, registerSlug: () => 'https://ui.awin.com/affiliate-signup' },
  { network: 'Impact', type: 'url', pattern: /\b(app\.impact\.com|impactradius\.com|impactradius\.net|impact-cdn\.com|impact\.com\/campaign|i\d{4,7}\.net|r\.eu\.impactradius\.net|track\.[a-z0-9-]+\.com\/\?ic_)/i, registerSlug: () => 'https://app.impact.com/secure/login/signup-creator-publisher' },
  { network: 'Impact', type: 'script', pattern: /\b(impact-cdn\.com|impactradius\.com|impactradius\.net|app\.impact\.com|impact\.com\/sdk|impact\.com\/snippet)/i, registerSlug: () => 'https://app.impact.com/secure/login/signup-creator-publisher' },
  { network: 'Impact', type: 'url', pattern: /[?&]irclickid=|\bImpactRadiusUtils\b/i, registerSlug: () => 'https://app.impact.com/secure/login/signup-creator-publisher' },
  { network: 'Impact', type: 'text', pattern: /\b(?:powered\s+by|managed\s+(?:via|on|by|through)|join\s+us\s+on|find\s+us\s+on)\s+impact(?:\.com|\s+radius)?\b/i, registerSlug: () => 'https://app.impact.com/secure/login/signup-creator-publisher' },
  { network: 'Refersion', type: 'text', pattern: /\b(?:powered\s+by|managed\s+(?:via|on|by|through))\s+refersion\b/i, registerSlug: (s) => `https://${s}.refersion.com/affiliate/registration` },
  { network: 'ShareASale', type: 'text', pattern: /\bshareasale\b|\bshare\s*a\s*sale\b/i, registerSlug: () => 'https://account.shareasale.com/newsignup.cfm' },
  { network: 'Awin', type: 'text', pattern: /\bawin\b/i, registerSlug: () => 'https://ui.awin.com/affiliate-signup' },
  { network: 'CJ Affiliate', type: 'text', pattern: /\bcommission\s+junction\b|\bCJ\s+Affiliate\b/i, registerSlug: () => 'https://signup.cj.com/member/publisherSignUp.do' },
  { network: 'CJ Affiliate', type: 'url', pattern: /cj\.com|commissionjunction\.com/i, registerSlug: () => 'https://signup.cj.com/member/publisherSignUp.do' },
  { network: 'AvantLink', type: 'url', pattern: /avantlink\.com/i, registerSlug: () => 'https://www.avantlink.com/affiliate-registration.php' },
  { network: 'ClickBank', type: 'url', pattern: /clickbank\.com|hop\.clickbank\.net/i, registerSlug: () => 'https://accounts.clickbank.com/signup' },
  { network: 'Partnerize', type: 'url', pattern: /partnerize\.com|prf\.hn/i, registerSlug: () => 'https://account.partnerize.com/publishers/registration' },
  { network: 'Affise', type: 'url', pattern: /affise\.com/i, registerSlug: () => 'https://affise.com' },
  { network: 'Everflow', type: 'host', pattern: /\.everflowclient\.io$/i, registerSlug: () => 'https://everflow.io' },
  { network: 'Everflow', type: 'url', pattern: /everflow(?:client)?\.io|eflow\.team/i, registerSlug: () => 'https://everflow.io' },
  { network: 'Cuelinks', type: 'url', pattern: /cuelinks\.com/i, registerSlug: () => 'https://www.cuelinks.com/affiliate-network-signup' },
];

const REGISTER_BUILDER = (() => {
  const map = new Map<string, SlugBuilder>();
  for (const sig of SIGNATURES) if (!map.has(sig.network)) map.set(sig.network, sig.registerSlug);
  return map;
})();

const MULTIPART_TLDS_RE = /\.(co\.uk|com\.au|co\.nz|co\.jp|co\.kr|com\.br|com\.mx|com\.tr|com\.vn|com\.tw|com\.hk|com\.sg|com\.my|com\.ph|com\.ar)$/i;
export function brandSlugForNetwork(domain: string): string {
  let host = String(domain || '').toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/\.+$/, '');
  host = host.replace(/^www\./, '').replace(MULTIPART_TLDS_RE, '');
  return (host.split('.').filter(Boolean)[0] || '').replace(/[^a-z0-9-]/g, '');
}

export function registerLinkFor(network: string, domain: string): string {
  const b = REGISTER_BUILDER.get(network);
  if (!b) return '';
  const slug = brandSlugForNetwork(domain);
  try { return b(slug); } catch { return ''; }
}

export type NetworkDetection = {
  network: string | null;
  networks: string[];
  signals: Array<{ network: string; type: SignatureType; evidence: string }>;
};

const RANK: Record<SignatureType, number> = { host: 5, url: 4, script: 3, selector: 2, text: 1 };

export function detectAffiliateNetwork(input: { html?: string; url?: string; anchors?: string[]; scripts?: string[] }): NetworkDetection {
  const matches = new Map<string, { type: SignatureType; evidence: string }>();
  const addMatch = (network: string, type: SignatureType, evidence: string) => {
    if (!matches.has(network)) matches.set(network, { type, evidence });
  };
  const { html = '', url = '', anchors = [], scripts = [] } = input;
  for (const sig of SIGNATURES) {
    if (sig.type === 'host') {
      const candidates: string[] = [];
      if (url) try { candidates.push(new URL(url).hostname); } catch { /* skip */ }
      for (const href of anchors) try { candidates.push(new URL(href).hostname); } catch { /* skip */ }
      for (const src of scripts) try { candidates.push(new URL(src).hostname); } catch { /* skip */ }
      for (const host of candidates) {
        if ((sig.pattern as RegExp).test(host)) { addMatch(sig.network, 'host', host); break; }
      }
    } else if (sig.type === 'url') {
      const hay = [...anchors, ...scripts, url].filter(Boolean);
      for (const c of hay) if ((sig.pattern as RegExp).test(c)) { addMatch(sig.network, 'url', c); break; }
    } else if (sig.type === 'script') {
      for (const src of scripts) if ((sig.pattern as RegExp).test(src)) { addMatch(sig.network, 'script', src); break; }
    } else if (sig.type === 'text' && html) {
      if ((sig.pattern as RegExp).test(html)) addMatch(sig.network, 'text', 'html');
    } else if (sig.type === 'selector' && html) {
      // Node không có DOMParser — convert CSS selector "tag[attr]" thành regex.
      // Hỗ trợ hiện tại: "script[data-rewardful]" → /<script[^>]+data-rewardful/i
      const sel = String(sig.pattern).trim();
      const m = sel.match(/^([a-z]+)\[([a-z0-9_-]+)(?:=["']([^"']+)["'])?\]$/i);
      if (m) {
        const [, tag, attr, val] = m;
        const attrPart = val ? `${attr}=["']${val}["']` : attr;
        const re = new RegExp(`<${tag}\\b[^>]+\\b${attrPart}`, 'i');
        if (re.test(html)) addMatch(sig.network, 'selector', sel);
      }
    }
  }
  if (!matches.size) return { network: null, networks: [], signals: [] };
  const ranked = [...matches.entries()]
    .map(([network, { type, evidence }]) => ({ network, type, evidence, weight: RANK[type] }))
    .sort((a, b) => b.weight - a.weight);
  return {
    network: ranked[0].network,
    networks: [...new Set(ranked.map((r) => r.network))],
    signals: ranked.map(({ network, type, evidence }) => ({ network, type, evidence })),
  };
}

export const NETWORK_NAMES = [...new Set(SIGNATURES.map((s) => s.network))];

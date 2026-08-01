// Bulk Campaign templates + column defs — port từ LuckyAds lib/campaign-template.js.
// 5 loại: physical | saas | tool | hosting | supplements.

export const LIMITS = {
  headline: 30,
  description: 90,
  path: 15,
  sitelinkText: 25,
  sitelinkDescription: 35,
  callout: 25,
} as const;

export type ColumnDef = { key: string; header: string; hint: string; pendingOnly?: boolean; manualOnly?: boolean; negativesOnly?: boolean };

export const COLUMN_DEFS: ColumnDef[] = [
  { key: 'rowType', header: 'Row Type', hint: '# Optional.\nSupported values: Campaign.' },
  { key: 'action', header: 'Action', hint: 'Optional.\nSupported values: Add; Edit; Remove.' },
  { key: 'campaignStatus', header: 'Campaign status', hint: '' },
  { key: 'adGroupStatus', header: 'Ad group status', hint: '' },
  { key: 'adStatus', header: 'Ad status', hint: '' },
  { key: 'keywordStatus', header: 'Keyword status', hint: '' },
  { key: 'assetAction', header: 'Asset action', hint: '' },
  { key: 'level', header: 'Level', hint: '' },
  { key: 'campaign', header: 'Campaign', hint: 'Required.' },
  { key: 'adGroup', header: 'Ad group', hint: '' },
  { key: 'sitelinkText', header: 'Sitelink text', hint: '' },
  { key: 'calloutText', header: 'Callout text', hint: '' },
  { key: 'sitelinkDesc1', header: 'Description 1', hint: '' },
  { key: 'sitelinkDesc2', header: 'Description 2', hint: '' },
  { key: 'campaignType', header: 'Campaign type', hint: '' },
  { key: 'adGroupType', header: 'Ad group type', hint: '' },
  { key: 'adRotation', header: 'Ad rotation', hint: '' },
  { key: 'adType', header: 'Ad type', hint: '' },
  { key: 'networks', header: 'Networks', hint: '' },
  { key: 'budget', header: 'Budget', hint: '' },
  { key: 'deliveryMethod', header: 'Delivery method', hint: '' },
  { key: 'budgetType', header: 'Budget type', hint: '' },
  { key: 'bidStrategy', header: 'Bid strategy type', hint: '' },
  { key: 'startDate', header: 'Campaign start date', hint: '', pendingOnly: true },
  { key: 'location', header: 'Location', hint: '' },
  { key: 'exclusion', header: 'Exclusion', hint: '' },
  { key: 'devices', header: 'Devices', hint: '' },
  { key: 'headline1', header: 'Headline 1', hint: '' },
  { key: 'headline2', header: 'Headline 2', hint: '' },
  { key: 'headline3', header: 'Headline 3', hint: '' },
  { key: 'headline4', header: 'Headline 4', hint: '' },
  { key: 'headline5', header: 'Headline 5', hint: '' },
  { key: 'headline6', header: 'Headline 6', hint: '' },
  { key: 'headline7', header: 'Headline 7', hint: '' },
  { key: 'headline8', header: 'Headline 8', hint: '' },
  { key: 'headline9', header: 'Headline 9', hint: '' },
  { key: 'headline10', header: 'Headline 10', hint: '' },
  { key: 'headline11', header: 'Headline 11', hint: '' },
  { key: 'headline12', header: 'Headline 12', hint: '' },
  { key: 'headline13', header: 'Headline 13', hint: '' },
  { key: 'headline14', header: 'Headline 14', hint: '' },
  { key: 'headline15', header: 'Headline 15', hint: '' },
  { key: 'headline1Pos', header: 'Headline 1 position', hint: '' },
  { key: 'headline2Pos', header: 'Headline 2 position', hint: '' },
  { key: 'headline3Pos', header: 'Headline 3 position', hint: '' },
  { key: 'adDesc1', header: 'Description 1', hint: '' },
  { key: 'adDesc2', header: 'Description 2', hint: '' },
  { key: 'adDesc3', header: 'Description 3', hint: '' },
  { key: 'adDesc4', header: 'Description 4', hint: '' },
  { key: 'path1', header: 'Path 1', hint: '' },
  { key: 'path2', header: 'Path 2', hint: '' },
  { key: 'finalUrl', header: 'Final URL', hint: '' },
  { key: 'keyword', header: 'Keyword', hint: '' },
  { key: 'negativeKeyword', header: 'Negative keyword', hint: '', negativesOnly: true },
  { key: 'keywordOrList', header: 'Keyword or list', hint: '', negativesOnly: true },
  { key: 'matchType', header: 'Match Type', hint: '' },
  { key: 'euPoliticalAds', header: 'EU political ads', hint: '' },
  { key: 'maxCpc', header: 'Default max. CPC', hint: '', manualOnly: true },
];

export const FORMAT_LIMITS = {
  full: { headlines: 15, descriptions: 4, sitelinks: 5, callouts: 20 },
  compact: { headlines: 9, descriptions: 2, sitelinks: 2, callouts: 2 },
} as const;

const COMPACT_DROP = new Set(['headline10', 'headline11', 'headline12', 'headline13', 'headline14', 'headline15', 'adDesc3', 'adDesc4']);
const HEADLINE_POSITION_KEYS = new Set(['headline1Pos', 'headline2Pos', 'headline3Pos']);

export type CampaignFormat = 'full' | 'compact';

export function campaignColumns(
  pending: boolean,
  format: CampaignFormat = 'full',
  opts: { manual?: boolean; negatives?: boolean; includeHeadlinePositions?: boolean } = {},
): ColumnDef[] {
  let cols = pending ? COLUMN_DEFS : COLUMN_DEFS.filter((c) => !c.pendingOnly);
  if (format === 'compact') cols = cols.filter((c) => !COMPACT_DROP.has(c.key));
  if (!opts.manual) cols = cols.filter((c) => !c.manualOnly);
  if (opts.negatives === false) cols = cols.filter((c) => !c.negativesOnly);
  if (!opts.includeHeadlinePositions) cols = cols.filter((c) => !HEADLINE_POSITION_KEYS.has(c.key));
  return cols;
}

// Currency dropdown 29 unit + default daily budget (~$39 USD-equivalent).
export const CURRENCY_OPTIONS = [
  { code: 'UAH', name: 'Hryvnia', budget: '1686' },
  { code: 'USD', name: 'US Dollar', budget: '39' },
  { code: 'EUR', name: 'Euro', budget: '36' },
  { code: 'GBP', name: 'Pound Sterling', budget: '31' },
  { code: 'AUD', name: 'Australian Dollar', budget: '60' },
  { code: 'CAD', name: 'Canadian Dollar', budget: '53' },
  { code: 'NZD', name: 'NZ Dollar', budget: '65' },
  { code: 'CHF', name: 'Swiss Franc', budget: '35' },
  { code: 'SEK', name: 'Swedish Krona', budget: '420' },
  { code: 'NOK', name: 'Norwegian Krone', budget: '430' },
  { code: 'DKK', name: 'Danish Krone', budget: '270' },
  { code: 'PLN', name: 'Polish Zloty', budget: '156' },
  { code: 'CZK', name: 'Czech Koruna', budget: '910' },
  { code: 'HUF', name: 'Hungarian Forint', budget: '14000' },
  { code: 'RON', name: 'Romanian Leu', budget: '180' },
  { code: 'BGN', name: 'Bulgarian Lev', budget: '71' },
  { code: 'TRY', name: 'Turkish Lira', budget: '1350' },
  { code: 'BRL', name: 'Brazilian Real', budget: '215' },
  { code: 'MXN', name: 'Mexican Peso', budget: '720' },
  { code: 'ZAR', name: 'South African Rand', budget: '720' },
  { code: 'INR', name: 'Indian Rupee', budget: '3300' },
  { code: 'SGD', name: 'Singapore Dollar', budget: '53' },
  { code: 'HKD', name: 'Hong Kong Dollar', budget: '305' },
  { code: 'JPY', name: 'Japanese Yen', budget: '6000' },
  { code: 'KRW', name: 'Korean Won', budget: '53000' },
  { code: 'THB', name: 'Thai Baht', budget: '1400' },
  { code: 'PHP', name: 'Philippine Peso', budget: '2280' },
  { code: 'AED', name: 'UAE Dirham', budget: '143' },
  { code: 'ILS', name: 'Israeli Shekel', budget: '145' },
] as const;

export const CURRENCY_BUDGET: Record<string, string> = Object.fromEntries(CURRENCY_OPTIONS.map((c) => [c.code, c.budget]));

const EXCLUSION_DEFAULT = 'India; Vietnam; Pakistan; Israel; Ukraine; China; Taiwan; Singapore; Thailand; Philippines; Malaysia; Indonesia; Cambodia';
const DEVICES_DEFAULT = 'Computers; Mobile devices with full browsers; Tablets with full browsers:-100%';
const DEFAULT_PATHS: [string, string] = ['', 'get_yours_$$$'];

const NEG_PHYSICAL = ['hotline', 'damaged', 'complaint', 'warranty', 'giveaway', 'fake', 'cancel', 'support', 'signin', 'sign in', 'free', 'careers', 'service center', 'jobs', 'login', 'return policy', 'tracking', 'log in'];
const NEG_SAAS = ['what is', 'what are', 'tutorial', 'login', 'log in', 'signin', 'sign in', 'password', 'support', 'help center', 'customer service', 'free', 'crack', 'jobs', 'hiring', 'review', 'alternative', 'api', 'docs'];
const NEG_TOOL = ['what is', 'what are', 'tutorial', 'login', 'log in', 'signin', 'sign in', 'password', 'support', 'help center', 'customer service', 'free', 'crack', 'jobs', 'hiring', 'review', 'alternative', 'download'];
const NEG_HOSTING = ['login', 'log in', 'signin', 'sign in', 'support', 'help center', 'customer service', 'cpanel login', 'whmcs login', 'free', 'crack', 'jobs', 'hiring', 'review', 'alternative', 'cancel', 'refund', 'tutorial', 'docs'];
const NEG_SUPPLEMENTS = ['side effects', 'lawsuit', 'recall', 'scam', 'fake', 'warranty', 'return policy', 'tracking', 'login', 'log in', 'signin', 'sign in', 'support', 'free', 'jobs', 'review', 'alternative', 'complaint', 'cancel'];

export type CampaignType = 'physical' | 'saas' | 'tool' | 'hosting' | 'supplements';

export const TYPE_DEFAULTS: Record<CampaignType, {
  label: string;
  budget: string;
  location: string;
  exclusion: string;
  devices: string;
  paths: [string, string];
  sitelinkTarget: number;
  sitelinkHasDescriptions: boolean;
  negativeKeywords: string[];
  defaultHeadlines: string[];
}> = {
  physical: {
    label: 'PHYSICAL PRODUCT',
    budget: '444000',
    location: 'Germany; Italy; Portugal; Spain; United States; United Kingdom; Australia; Canada',
    exclusion: EXCLUSION_DEFAULT,
    devices: DEVICES_DEFAULT,
    paths: DEFAULT_PATHS,
    sitelinkTarget: 5,
    sitelinkHasDescriptions: true,
    negativeKeywords: NEG_PHYSICAL,
    defaultHeadlines: [
      '2-Year Warranty Included', 'Fast 3-5 Day Delivery', '30-Day Money Back', 'Shop Online Today',
      'New Arrivals Online', 'Limited Time Promo', 'Fast Shipping Available', 'Selling Out Fast',
      'Buy Direct & Save Today', 'XXXX ® Official Website', 'XXXX ® Official Store',
      '100% Satisfaction Guaranteed', 'Shop Now, Earn Rewards', '30-Day Easy Returns', '100K+ of Happy Customers',
    ],
  },
  saas: {
    label: 'AI SAAS DIGITAL PRODUCT',
    budget: '444000',
    location: 'Belgium; Canada; Croatia; Denmark; Finland; France; Germany; Ireland; Italy; Lithuania; Netherlands; Poland; Portugal; Slovakia; Slovenia; Spain; Sweden; Switzerland; United States; Mexico; Australia; Brazil; United Kingdom; Austria; Romania; Hungary; Bulgaria; Norway',
    exclusion: EXCLUSION_DEFAULT,
    devices: DEVICES_DEFAULT,
    paths: DEFAULT_PATHS,
    sitelinkTarget: 4,
    sitelinkHasDescriptions: false,
    negativeKeywords: NEG_SAAS,
    defaultHeadlines: [
      'AI-Powered Automation', 'Save Hours Every Day', 'Try Free — No Credit Card', 'Trusted by 100K+ Teams',
      'Built for Modern Teams', 'Integrate in Minutes', 'Enterprise Ready & Secure', 'Boost Team Productivity',
      'Try XXXX ® Free Today', 'Free 14-Day Trial', 'Official Site', 'Cancel Anytime',
      'Loved by Users', 'Powered by AI', 'Faster than Manual Work',
    ],
  },
  tool: {
    label: 'ONLINE TOOL',
    budget: '444000',
    location: 'Belgium; Canada; Croatia; Denmark; Finland; France; Germany; Ireland; Italy; Netherlands; Poland; Spain; Sweden; United States; Australia; United Kingdom',
    exclusion: EXCLUSION_DEFAULT,
    devices: DEVICES_DEFAULT,
    paths: DEFAULT_PATHS,
    sitelinkTarget: 4,
    sitelinkHasDescriptions: false,
    negativeKeywords: NEG_TOOL,
    defaultHeadlines: [
      'Fast & Free Online Tool', 'No Signup Required', 'Works in Browser', 'Batch Processing',
      'Try XXXX ® Now', 'Instant Results', 'Multiple File Formats', 'Simple to Use',
      '100% Free Tier', 'Official Site', 'Trusted by Millions', 'No Watermark',
      'Fast & Accurate', 'Web-Based Tool', 'Get Started in Seconds',
    ],
  },
  hosting: {
    label: 'HOSTING / VPS / CLOUD',
    budget: '444000',
    location: 'United States; United Kingdom; Germany; France; Australia; Canada',
    exclusion: EXCLUSION_DEFAULT,
    devices: DEVICES_DEFAULT,
    paths: DEFAULT_PATHS,
    sitelinkTarget: 5,
    sitelinkHasDescriptions: true,
    negativeKeywords: NEG_HOSTING,
    defaultHeadlines: [
      '99.9% Uptime Guaranteed', 'Fast NVMe SSD Servers', 'Free SSL Included', '24/7 Expert Support',
      'One-Click WordPress', 'Free Migration Included', 'Money-Back Guarantee', 'DDoS Protection Free',
      'Global Datacenter Network', 'XXXX ® Official Site', 'cPanel Included', 'Instant Setup',
      'Scalable Cloud Servers', 'Managed Hosting', 'Enterprise-Grade Infra',
    ],
  },
  supplements: {
    label: 'SUPPLEMENTS / WELLNESS',
    budget: '444000',
    location: 'United States; United Kingdom; Australia; Canada; Germany',
    exclusion: EXCLUSION_DEFAULT,
    devices: DEVICES_DEFAULT,
    paths: DEFAULT_PATHS,
    sitelinkTarget: 5,
    sitelinkHasDescriptions: true,
    negativeKeywords: NEG_SUPPLEMENTS,
    defaultHeadlines: [
      'Doctor Formulated', 'Third-Party Tested', 'Non-GMO Ingredients', 'Vegan & Gluten-Free',
      'Subscribe & Save 20%', 'Money-Back Guarantee', 'Free US Shipping', 'GMP Certified Facility',
      'XXXX ® Official Store', 'Trusted Wellness Brand', 'Made in the USA', 'Fast 3-Day Delivery',
      '90-Day Refund Policy', 'Natural Formula', 'Loved by Customers',
    ],
  },
};

export function normalizeCampaignType(v: string | undefined): CampaignType {
  const k = String(v || '').toLowerCase();
  return (['physical', 'saas', 'tool', 'hosting', 'supplements'] as CampaignType[]).includes(k as CampaignType) ? (k as CampaignType) : 'physical';
}

export function normalizeCurrency(code: string | undefined): string {
  return CURRENCY_BUDGET[String(code || '').toUpperCase()] ? String(code).toUpperCase() : 'UAH';
}

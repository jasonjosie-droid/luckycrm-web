// Xlsx builder with row-type color coding — port từ LuckyAds lib/campaign-template.js buildXlsx.
// Dùng xlsx-js-style (fork của community xlsx với style support).

// eslint-disable-next-line @typescript-eslint/no-require-imports
const XLSX = require('xlsx-js-style');

import { campaignColumns, TYPE_DEFAULTS, LIMITS, type CampaignType, type CampaignFormat, CURRENCY_BUDGET } from './templates';
import type { ValidatedContent } from './character-validator';

// Row-type color per template CURRENCY WON.
const COLOR_HINT      = { fgColor: { rgb: 'EEEEEE' } };
const COLOR_CAMPAIGN  = { fgColor: { rgb: 'D9EAD3' } }; // green
const COLOR_ADGROUP   = { fgColor: { rgb: 'FFE599' } }; // light yellow
const COLOR_AD        = { fgColor: { rgb: 'F4CCCC' } }; // light red
const COLOR_KEYWORD   = { fgColor: { rgb: 'F4CCCC' } };
const COLOR_SITELINK  = { fgColor: { rgb: 'FFF2CC' } }; // yellow
const COLOR_CALLOUT   = { fgColor: { rgb: 'FFF2CC' } };
const COLOR_NEGATIVE  = { fgColor: { rgb: 'CFE2F3' } }; // blue

type CellStyle = { fill?: { fgColor: { rgb: string } }; font?: { bold?: boolean } };
type Row = Record<string, string | number>;

export type BuildXlsxOpts = {
  domain: string;
  brand: string;
  finalUrl: string;
  refLink?: string;
  type: CampaignType;
  format: CampaignFormat;
  pending: boolean;
  manualCpc: boolean;
  maxCpcValue?: string;
  currency: string;
  budget?: string;                     // override, else TYPE_DEFAULTS or CURRENCY_BUDGET
  location?: string;
  exclusion?: string;
  devices?: string;
  path1?: string;
  path2?: string;
  startDatePlusDays?: number;          // for PENDING, default 90
  bidStrategy?: 'Maximize clicks' | 'Manual CPC';
  negatives: boolean;
  includeHeadlinePositions?: boolean;
  content: ValidatedContent;
  sitelinks: Array<{ url: string; text: string }>;    // parsed sitelinks
};

// Compose campaign name.
function campaignName(brand: string): string {
  return `${brand} Campaign`;
}

// Sanitize component cho filesystem — strip / \ : * ? " < > | \0 và control chars, cap length 60.
// Windows còn cấm reserved name (CON, PRN, AUX, NUL, COM1-9, LPT1-9) — replace bằng underscore.
function sanitizeFilenamePart(s: string): string {
  if (!s) return '';
  const stripped = s
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, '_')
    .replace(/\.+$/, '')                            // trailing dots
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
  const RESERVED = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;
  return RESERVED.test(stripped) ? `_${stripped}_` : stripped;
}

// Compose filename theo pattern: [{prefix} - ]{cur} - {Pending|StartNow} - {Manual CPC|Maximize clicks} - {brand}.xlsx
export function buildFilename(opts: { prefix?: string; currency: string; pending: boolean; manualCpc: boolean; brand: string; suffix?: string }): string {
  const parts: string[] = [];
  if (opts.prefix) parts.push(sanitizeFilenamePart(opts.prefix));
  parts.push(sanitizeFilenamePart(opts.currency));
  parts.push(opts.pending ? 'Pending' : 'StartNow');
  parts.push(opts.manualCpc ? 'Manual CPC' : 'Maximize clicks');
  parts.push(sanitizeFilenamePart(opts.brand) || 'brand');
  if (opts.suffix) parts.push(sanitizeFilenamePart(opts.suffix));
  return `${parts.filter(Boolean).join(' - ')}.xlsx`;
}

// Build rows theo template Google Ads Editor.
function buildRows(opts: BuildXlsxOpts): { rows: Row[]; colors: CellStyle[] } {
  const t = TYPE_DEFAULTS[opts.type];
  const camp = campaignName(opts.brand);
  const adGroup = `${camp}_ADG`;
  const budget = opts.budget || CURRENCY_BUDGET[opts.currency] || t.budget;
  const location = opts.location ?? t.location;
  const exclusion = opts.exclusion ?? t.exclusion;
  const devices = opts.devices ?? t.devices;
  const path1 = opts.path1 ?? t.paths[0];
  const path2 = opts.path2 ?? t.paths[1];
  const bidStrategy = opts.bidStrategy || (opts.manualCpc ? 'Manual CPC' : 'Maximize clicks');
  const startDate = opts.pending ? new Date(Date.now() + (opts.startDatePlusDays ?? 90) * 86400000).toISOString().slice(0, 10) : '';
  const finalUrlWithRef = opts.refLink ? `${opts.finalUrl}?${opts.refLink}` : opts.finalUrl;

  const rows: Row[] = [];
  const colors: CellStyle[] = [];

  // 1) Campaign row
  const camRow: Row = {
    rowType: 'Campaign', campaignStatus: 'Enabled', campaign: camp,
    campaignType: 'Search', budget, budgetType: 'Daily', deliveryMethod: 'Standard',
    bidStrategy, networks: 'Google search',
    location, exclusion, devices,
    ...(opts.pending ? { startDate } : {}),
    euPoliticalAds: 'FALSE',
  };
  rows.push(camRow);
  colors.push({ fill: COLOR_CAMPAIGN });

  // 2) Ad group row
  const agRow: Row = {
    rowType: 'Ad group', adGroupStatus: 'Enabled', campaign: camp, adGroup, adGroupType: 'Standard', adRotation: 'Optimize',
    ...(opts.manualCpc && opts.maxCpcValue ? { maxCpc: opts.maxCpcValue } : {}),
  };
  rows.push(agRow);
  colors.push({ fill: COLOR_ADGROUP });

  // 3) Ad row (RSA)
  const adRow: Row = {
    rowType: 'Ad', adStatus: 'Enabled', campaign: camp, adGroup,
    adType: 'Responsive search ad', path1, path2, finalUrl: finalUrlWithRef,
  };
  opts.content.headlines.forEach((h, i) => { adRow[`headline${i + 1}`] = h; });
  opts.content.descriptions.forEach((d, i) => { adRow[`adDesc${i + 1}`] = d; });
  if (opts.includeHeadlinePositions) {
    adRow.headline1Pos = 1; adRow.headline2Pos = 2; adRow.headline3Pos = 3;
  }
  rows.push(adRow);
  colors.push({ fill: COLOR_AD });

  // 4) Keyword rows (empty for now — will be filled by builder caller)
  // Sitelinks
  opts.sitelinks.forEach((s, i) => {
    const sitelinkRow: Row = {
      rowType: 'Sitelink', assetAction: 'Create new', campaign: camp,
      sitelinkText: s.text, finalUrl: s.url,
    };
    const sd = opts.content.sitelinkDescriptions[i];
    if (sd) {
      sitelinkRow.sitelinkDesc1 = sd.desc1;
      sitelinkRow.sitelinkDesc2 = sd.desc2;
    }
    rows.push(sitelinkRow);
    colors.push({ fill: COLOR_SITELINK });
  });

  // Callouts
  opts.content.callouts.forEach((c) => {
    rows.push({ rowType: 'Callout', assetAction: 'Create new', campaign: camp, calloutText: c });
    colors.push({ fill: COLOR_CALLOUT });
  });

  // Keywords (brand-anchored, exact match)
  opts.content.keywords.forEach((kw) => {
    rows.push({ rowType: 'Keyword', keywordStatus: 'Enabled', campaign: camp, adGroup, keyword: kw, matchType: 'Exact match' });
    colors.push({ fill: COLOR_KEYWORD });
  });

  // Negative keywords (per type defaults)
  if (opts.negatives) {
    for (const nk of t.negativeKeywords) {
      rows.push({ rowType: 'Negative keyword', level: 'Campaign', campaign: camp, negativeKeyword: nk, matchType: 'Broad match' });
      colors.push({ fill: COLOR_NEGATIVE });
    }
  }

  return { rows, colors };
}

// Build workbook + serialize buffer.
export function buildXlsxBuffer(opts: BuildXlsxOpts): Buffer {
  const cols = campaignColumns(opts.pending, opts.format, {
    manual: opts.manualCpc,
    negatives: opts.negatives,
    includeHeadlinePositions: opts.includeHeadlinePositions,
  });
  const headers = cols.map((c) => c.header);
  const hintRow = cols.map((c) => c.hint);
  const { rows, colors } = buildRows(opts);

  // Convert rows to 2D array in column order
  const dataRows = rows.map((r) => cols.map((c) => (r[c.key] ?? '')));

  // Sheet AOA: [headers, hintRow, ...dataRows]
  const aoa = [headers, hintRow, ...dataRows];
  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // Apply styles
  const range = XLSX.utils.decode_range(ws['!ref']);
  for (let R = range.s.r; R <= range.e.r; R++) {
    for (let C = range.s.c; C <= range.e.c; C++) {
      const addr = XLSX.utils.encode_cell({ r: R, c: C });
      if (!ws[addr]) continue;
      if (R === 0) {
        ws[addr].s = { font: { bold: true }, fill: { fgColor: { rgb: 'DDDDDD' } } };
      } else if (R === 1) {
        ws[addr].s = { fill: COLOR_HINT, font: { italic: true, sz: 9 } };
      } else {
        const dataRowIdx = R - 2;
        const style = colors[dataRowIdx];
        if (style && ws[addr].v !== '') ws[addr].s = style;
      }
    }
  }

  ws['!cols'] = cols.map((c) => ({ wch: Math.max(c.header.length, 15) }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, TYPE_DEFAULTS[opts.type].label.slice(0, 30));
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

// Guard: warn nếu content overshoot limit (post-validate should be zero).
export function auditContentLimits(content: ValidatedContent): string[] {
  const warnings: string[] = [];
  content.headlines.forEach((h, i) => { if (h.length > LIMITS.headline) warnings.push(`Headline ${i + 1} > ${LIMITS.headline} (${h.length})`); });
  content.descriptions.forEach((d, i) => { if (d.length > LIMITS.description) warnings.push(`Description ${i + 1} > ${LIMITS.description}`); });
  content.callouts.forEach((c, i) => { if (c.length > LIMITS.callout) warnings.push(`Callout ${i + 1} > ${LIMITS.callout}`); });
  return warnings;
}

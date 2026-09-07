#!/usr/bin/env node
// bake.mjs — pre-render Dashboard-v2.clean.html into a fully static
// Dashboard-v2.baked.html by resolving DCLogic template tokens with fixed
// sample values from the mockup's own <script type="text/x-dc"> block.
//
// Rationale (MASTER phán at Block 2 prep review · post-Ambig-3):
//   Baseline capture needs the mockup to render fully — with sample values
//   substituted for {{ comm }} / {{ np }} / {{ ads }} / {{ pay }} tokens
//   and 7 monthly-P&L bars rendered from cur/prev arrays. Without this,
//   headline cards show literal `{{ comm }}` text and P&L chart is empty,
//   so pixel diffs against actual LKCRM `/dashboard` render become useless.
//
// Simpler than a runtime shim: pre-bake once, capture static PNGs, commit
// baseline. Re-bake only when Dashboard-v2.clean.html changes.
//
// Usage:
//   node scripts/verify-dashboard-v2/bake.mjs
//     Reads   scratchpad/dashv2-workflow/Dashboard-v2.clean.html
//     Writes  scratchpad/dashv2-workflow/Dashboard-v2.baked.html
//
// The path is fixed to the scratchpad location documented in sections.mjs
// PATHS.mockupHtml (override via DASHBOARD_V2_MOCKUP env var). The baked
// output sits next to the source so `<link>`/`<script>` relative paths
// still resolve when served over http.

import fs from 'node:fs';
import path from 'node:path';

const SRC = process.env.DASHBOARD_V2_MOCKUP
  ?? 'C:/Users/TGC/AppData/Local/Temp/claude/k--CBC-CODE-LuckyCRM-and-LuckyPlayer/ee55fb51-d2b5-410c-8e2c-50de5488b34e/scratchpad/dashv2-workflow/Dashboard-v2.clean.html';
const OUT = SRC.replace(/\.clean\.html$/, '.baked.html');

// ---- Values sourced verbatim from the mockup's <script type="text/x-dc">
// block (Dashboard-v2.clean.html lines 493-563). Do NOT invent values here.
const TARGETS = { comm: 48200, np: 33400, ads: 27800, pay: 18200 };
const MONTHS  = ['03/26','04/26','05/26','06/26','07/26','08/26','09/26'];
const CUR     = [8200, 12400, -3600, 9800, 15200, 11600, 18400];
const PREV    = [6800, 9400, 2200, 7600, 11800, 12400, 14900];

const fmt = (v) => (v < 0 ? '−$' : '$') + Math.abs(Math.round(v)).toLocaleString('en-US');
const fmtSigned = (v) => (v < 0 ? '−$' : '+$') + Math.abs(Math.round(v)).toLocaleString('en-US');

// ---- Chart range math (mirrors class Component in mockup script)
const maxPos = 18400;
const maxNeg = -3600;
const range = maxPos - maxNeg; // 22000
const zero = (maxPos / range) * 100; // 83.6364

function bars() {
  return CUR.map((v, i) => {
    const h = Math.abs(v) / range * 100;
    const gv = PREV[i];
    const gH = Math.abs(gv) / range * 100;
    return {
      label: MONTHS[i],
      top: (v >= 0 ? zero - h : zero).toFixed(2),
      h: h.toFixed(2),
      gTop: (gv >= 0 ? zero - gH : zero).toFixed(2),
      gH: gH.toFixed(2),
      fill: v >= 0
        ? 'linear-gradient(180deg,#34d399 0%,#059669 100%)'
        : 'linear-gradient(180deg,#f87171,#dc2626)',
      origin: v >= 0 ? '50% 100%' : '50% 0%',
      delay: (0.35 + i * 0.06).toFixed(2) + 's',
      valStr: fmtSigned(v),
      valColor: v >= 0 ? '#047857' : '#b91c1c',
    };
  });
}

function bakeMonthlyPLBars(html) {
  const BARS = bars();
  // ---- 1. Replace the two <sc-for> blocks in the chart body.
  // The chart's inner-column loop contains a nested <sc-if value="{{ prevOverlay }}">
  // block that we KEEP (rendered flat since prevOverlay=true).
  const barsHtml = BARS.map((b) => `
                <div style="flex:1;position:relative;height:100%">
                  <div style="position:absolute;left:8%;width:84%;border-radius:5px;background:#ede9fe;top:${b.gTop}%;height:${b.gH}%"></div>
                  <div style="position:absolute;left:24%;width:52%;border-radius:5px;background:${b.fill};top:${b.top}%;height:${b.h}%;transform-origin:${b.origin}"></div>
                </div>`).join('');
  const chartLoopRe = /<sc-for list="\{\{ bars \}\}"[^>]*>[\s\S]*?<\/sc-for>/;
  html = html.replace(chartLoopRe, barsHtml);

  // ---- 2. Values row (per-bar numeric labels)
  const valuesHtml = BARS.map((b) => `<span style="flex:1;text-align:center;color:${b.valColor}">${b.valStr}</span>`).join('\n                  ');
  html = html.replace(/<sc-for list="\{\{ bars \}\}"[^>]*>\s*<span style="flex:1;text-align:center;color:\{\{ b\.valColor \}\}">\{\{ b\.valStr \}\}<\/span>\s*<\/sc-for>/, valuesHtml);

  // ---- 3. Month label row
  const labelsHtml = BARS.map((b) => `<span style="flex:1;text-align:center">${b.label}</span>`).join('\n                  ');
  html = html.replace(/<sc-for list="\{\{ bars \}\}"[^>]*>\s*<span style="flex:1;text-align:center">\{\{ b\.label \}\}<\/span>\s*<\/sc-for>/, labelsHtml);

  return html;
}

function bakePrevOverlayIf(html) {
  // <sc-if value="{{ prevOverlay }}"> ... </sc-if> — resolve to inner content
  // since prevOverlay defaults true in the mockup script.
  // Match ALL remaining sc-if blocks. The chart body's inner sc-if was
  // absorbed by bakeMonthlyPLBars above.
  return html.replace(/<sc-if value="\{\{ prevOverlay \}\}"[^>]*>([\s\S]*?)<\/sc-if>/g, '$1');
}

function bakeTipShowIf(html) {
  // <sc-if value="{{ tipShow }}"> ... </sc-if> — hide (baseline is idle · no cursor · tipShow=false).
  return html.replace(/<sc-if value="\{\{ tipShow \}\}"[^>]*>[\s\S]*?<\/sc-if>/g, '');
}

function bakeSimpleTokens(html) {
  // Replace {{ comm }} / {{ np }} / {{ ads }} / {{ pay }} with baked strings.
  return html
    .replace(/\{\{ comm \}\}/g, fmt(TARGETS.comm))
    .replace(/\{\{ np \}\}/g,   fmt(TARGETS.np))
    .replace(/\{\{ ads \}\}/g,  fmt(TARGETS.ads))
    .replace(/\{\{ pay \}\}/g,  fmt(TARGETS.pay));
}

function stripInteractionHandlers(html) {
  // Chart handlers reference undefined props post-bake — strip so browsers
  // don't error. Baseline is static; no cursor input is expected.
  return html
    .replace(/onMouseMove="\{\{ onChartMove \}\}"/g, '')
    .replace(/onMouseLeave="\{\{ onChartLeave \}\}"/g, '');
}

function stripSupportScript(html) {
  // Baked HTML is self-sufficient — no DCLogic runtime needed.
  return html.replace(/<script src="\.\/support\.js"><\/script>/g, '');
}

function stripDcScript(html) {
  // The <script type="text/x-dc" data-dc-script>...</script> block is not
  // executed by browsers (unknown MIME type) but drop for cleanliness.
  return html.replace(/<script type="text\/x-dc"[\s\S]*?<\/script>/g, '');
}

function stripXDcSchema(html) {
  // Unknown custom elements <x-dc>, <helmet>, <sc-if>, <sc-for> may still
  // appear if a bake step missed a match — surface them as PLAIN wrappers
  // by stripping the custom tags. Preserve their inner content.
  return html
    .replace(/<\/?x-dc>/g, '')
    .replace(/<helmet>/g, '')
    .replace(/<\/helmet>/g, '');
}

function main() {
  if (!fs.existsSync(SRC)) {
    console.error(`Source not found: ${SRC}`);
    process.exit(1);
  }
  let html = fs.readFileSync(SRC, 'utf8');
  html = bakeMonthlyPLBars(html);
  html = bakePrevOverlayIf(html);
  html = bakeTipShowIf(html);
  html = bakeSimpleTokens(html);
  html = stripInteractionHandlers(html);
  html = stripSupportScript(html);
  html = stripDcScript(html);
  html = stripXDcSchema(html);

  // Add a top-of-file marker comment so viewers know this is generated.
  const header = `<!-- BAKED · generated from Dashboard-v2.clean.html by scripts/verify-dashboard-v2/bake.mjs · DO NOT EDIT -->\n`;
  html = header + html;

  fs.writeFileSync(OUT, html);
  console.log(`Baked → ${OUT}`);

  // Sanity check · warn if any {{ ... }} tokens remain (indicates bake incomplete)
  const leftoverMatches = html.match(/\{\{\s*[^}]+\s*\}\}/g);
  if (leftoverMatches) {
    console.warn(`WARN: ${leftoverMatches.length} unresolved template token(s) remain:`);
    for (const m of new Set(leftoverMatches)) console.warn(`  ${m}`);
  }
  const remainingSc = html.match(/<sc-(if|for)/g);
  if (remainingSc) {
    console.warn(`WARN: ${remainingSc.length} unresolved <sc-*> element(s) remain`);
  }
}

main();

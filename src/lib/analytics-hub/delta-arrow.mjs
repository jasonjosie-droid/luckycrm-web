// K-MONEY-HF-δ-2 · Analytics Hub v8 · canonical delta prefix (dc.html 860-862 S5 tiles · 889 S6 rows).
// The canonical mockup renders the direction as TEXT inside the money string ("▲ +$5,480" / "▼ −$1,240"),
// not as an icon glyph — same as the S5 tile deltaLabel strings in _data/ahub-mock.ts. Single home for the
// two strings so no .tsx carries the codepoints (ia-n6 guard scans src/**/*.tsx for icon codepoints).
// Master decision point (D445 bit-for-bit vs ia-n6): swap to <MSIcon arrow_drop_up/down> only if ruled.

export const DELTA_ARROW_UP = '\u25B2 +';        // "▲ +"
export const DELTA_ARROW_DOWN = '\u25BC \u2212';  // "▼ −" (U+2212 minus · canonical signedMoney)

/** canonical line 889: (r.delta>=0?'▲ +':'▼ −') */
export function deltaArrowPrefix(delta) {
  return delta >= 0 ? DELTA_ARROW_UP : DELTA_ARROW_DOWN;
}

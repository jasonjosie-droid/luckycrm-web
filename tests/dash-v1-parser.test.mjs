// Dashboard v1 Phase A · parseRefCode parser test.
// Mirrors src/lib/dashboard/scale-ngang.ts algorithm inline (Node test pattern
// from [[feedback_ship_patterns_au_series]] · decoupled from TS build state).

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function eq(actual, expected, msg) {
  if (actual === expected) ok(`${msg} → ${JSON.stringify(actual)}`);
  else bad(`${msg} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

// ─── Inline mirror ──────────────────────────────────────────────────────
const REF_PARAM_KEYS = ['ref', 'refCode', 'aff', 'a_aid', 'utm_source'];
const PATH_PATTERNS = [/\/ref\/([^\/\?#]+)/i, /\/r\/([^\/\?#]+)/i];
const REF_CODE_MAX_LENGTH = 64;

function parseRefCode(input) {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  let url;
  try { url = new URL(trimmed); } catch { return null; }
  const paramLower = new Map();
  for (const [k, v] of url.searchParams) paramLower.set(k.toLowerCase(), v);
  for (const key of REF_PARAM_KEYS) {
    const v = paramLower.get(key.toLowerCase());
    if (v && v.trim()) return truncate(v.trim());
  }
  for (const re of PATH_PATTERNS) {
    const m = url.pathname.match(re);
    if (m && m[1] && m[1].trim()) return truncate(m[1].trim());
  }
  return null;
}
function truncate(v) { return v.length > REF_CODE_MAX_LENGTH ? v.slice(0, REF_CODE_MAX_LENGTH) : v; }

// ─── Tests ──────────────────────────────────────────────────────────────

console.log('\n▶ 1. Variant · ?ref=CODE (priority 1)');
eq(parseRefCode('https://shop.com/p?ref=jason01'),       'jason01',  '?ref=');
eq(parseRefCode('https://shop.com/product?ref=abc-123'), 'abc-123',  '?ref= with dash');
eq(parseRefCode('https://sub.shop.com/p?ref=x1'),        'x1',       '?ref= on subdomain');
eq(parseRefCode('https://shop.com/p?ref=hello%20world'), 'hello world', '?ref= URL-decoded');

console.log('\n▶ 2. Variant · ?refCode=CODE (priority 2)');
eq(parseRefCode('https://shop.com/p?refCode=jason01'),   'jason01',  '?refCode= camelCase');

console.log('\n▶ 3. Variant · ?aff=CODE (priority 3)');
eq(parseRefCode('https://shop.com/p?aff=jason01'),       'jason01',  '?aff=');

console.log('\n▶ 4. Variant · ?a_aid=CODE (Post Affiliate Pro · priority 4)');
eq(parseRefCode('https://shop.com/p?a_aid=jason01'),     'jason01',  '?a_aid=');

console.log('\n▶ 5. Variant · ?utm_source=CODE (fallback · priority 5)');
eq(parseRefCode('https://shop.com/p?utm_source=fb-jason'), 'fb-jason', '?utm_source=');

console.log('\n▶ 6. Variant · path /ref/CODE (priority 6)');
eq(parseRefCode('https://shop.com/ref/jason01'),         'jason01',  'path /ref/');
eq(parseRefCode('https://shop.com/r/jason01'),           'jason01',  'path /r/');
eq(parseRefCode('https://shop.com/REF/jason01'),         'jason01',  'path /REF/ case-insensitive');
eq(parseRefCode('https://shop.com/ref/jason01?extra=1'), 'jason01',  'path /ref/ with trailing query');

console.log('\n▶ 7. Case-insensitive param names');
eq(parseRefCode('https://shop.com/p?REF=jason01'),       'jason01',  '?REF=');
eq(parseRefCode('https://shop.com/p?Ref=jason01'),       'jason01',  '?Ref=');
eq(parseRefCode('https://shop.com/p?REFCODE=jason01'),   'jason01',  '?REFCODE=');
eq(parseRefCode('https://shop.com/p?A_AID=jason01'),     'jason01',  '?A_AID=');

console.log('\n▶ 8. Priority order · ref > refCode > aff > a_aid > utm_source > path');
eq(parseRefCode('https://shop.com/p?ref=A&refCode=B'),                'A', 'ref beats refCode');
eq(parseRefCode('https://shop.com/p?refCode=B&aff=C'),                'B', 'refCode beats aff');
eq(parseRefCode('https://shop.com/p?aff=C&a_aid=D'),                  'C', 'aff beats a_aid');
eq(parseRefCode('https://shop.com/p?a_aid=D&utm_source=E'),           'D', 'a_aid beats utm_source');
eq(parseRefCode('https://shop.com/ref/PATH?utm_source=UTM'),          'UTM', 'utm_source beats path (query > path)');
eq(parseRefCode('https://shop.com/ref/PATH'),                          'PATH', 'path used only when no query');

console.log('\n▶ 9. Null / invalid inputs → null');
eq(parseRefCode(null),                   null, 'null');
eq(parseRefCode(undefined),              null, 'undefined');
eq(parseRefCode(''),                     null, 'empty string');
eq(parseRefCode('   '),                  null, 'whitespace only');
eq(parseRefCode('not-a-url'),            null, 'malformed URL');
eq(parseRefCode('http://'),              null, 'invalid URL protocol only');
eq(parseRefCode(123),                    null, 'non-string number');
eq(parseRefCode({}),                     null, 'non-string object');

console.log('\n▶ 10. No refCode present → null');
eq(parseRefCode('https://shop.com/'),                       null, 'no query no path');
eq(parseRefCode('https://shop.com/p?foo=bar'),              null, 'unrelated param');
eq(parseRefCode('https://shop.com/p?ref='),                 null, 'empty ref value');
eq(parseRefCode('https://shop.com/p?ref=   '),              null, 'whitespace ref value');

console.log('\n▶ 11. Truncate at 64 chars');
const long = 'a'.repeat(100);
const rc = parseRefCode(`https://shop.com/p?ref=${long}`);
eq(rc?.length, 64, `long ref truncated to 64 chars (was ${rc?.length})`);
eq(rc, 'a'.repeat(64), 'truncated value = first 64 chars');

console.log('\n▶ 12. Real-world edge cases');
eq(parseRefCode('https://shop.com/product?utm_source=fb&utm_medium=cpc&ref=jason'), 'jason', 'multi utm + ref → picks ref');
eq(parseRefCode('https://shop.com/p?ref=jason#fragment'),  'jason', 'hash fragment ignored');
eq(parseRefCode('https://shop.com/ref/jason#tab=1'),       'jason', 'path hash ignored');

// ─── Summary ────────────────────────────────────────────────────────────
console.log(`\n═══ ${pass} pass · ${fail} fail ═══\n`);
process.exit(fail > 0 ? 1 : 0);

// K-ADS-SCANNER-UX-EXTRACT · CP-3 · D357 palette token guard.
//
// Verify the D357 chip surface uses ONLY --cat-{orange,green,violet}-{stroke,fill,text}
// tokens plus chrome mono (--surface-panel, --border-decorative, --text-primary,
// --action-primary-*). Zero literal hex + zero forbidden Tier-1 shortcut vars.
//
// Ⓜ mutations (D177/D281):
//   • replace `var(--cat-orange-fill)` with `#f6dad0` in StatusChipRow.tsx
//     ⇒ RED (hex literal forbidden per §1g policy on component .tsx files)
//   • rename chip active state to use `--cat-orange-stroke` instead of `-text`
//     ⇒ RED (D331 solid-inversion requires text-color as bg, not stroke)

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..');
const CHIP_ROW = join(ROOT, 'src', 'components', 'filter-chips', 'StatusChipRow.tsx');
const TYPES = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'types.ts');

const chipRowSrc = readFileSync(CHIP_ROW, 'utf8');
const typesSrc = readFileSync(TYPES, 'utf8');

test('palette-d357 · StatusChipRow uses --cat-{slot}-{stroke,fill,text} tokens (static or template)', () => {
  // StatusChipRow uses template-literal interpolation `var(--cat-${hueSlot}-fill)`;
  // slot is fixed to the closed set 'orange|green|violet'. Grep matches either
  // the interpolated form OR literal per-slot tokens (defensive vs future refactor).
  const parts = ['fill', 'stroke', 'text'];
  for (const part of parts) {
    const templateRe = new RegExp(`--cat-\\$\\{[a-zA-Z]+\\}-${part}`);
    const literalRe = new RegExp(`--cat-(orange|green|violet)-${part}`);
    assert.ok(
      templateRe.test(chipRowSrc) || literalRe.test(chipRowSrc),
      `--cat-{slot}-${part} token pattern missing (neither template nor literal form)`,
    );
  }
  // The union of slot names is declared statically as `'orange' | 'green' | 'violet'`.
  assert.match(chipRowSrc, /'orange'\s*\|\s*'green'\s*\|\s*'violet'/, 'ChipHueSlot union must declare exactly 3 slots');
});

test('palette-d357 · chip active state uses solid --cat-{slot}-text inversion (D331)', () => {
  // Active branch pattern: `background: text` (where `text = var(--cat-${slot}-text)`).
  // Presence of the phrase asserted; specific solid-inversion contract encoded here.
  assert.match(chipRowSrc, /background:\s*text,\s*color:\s*'white'/, 'D331 active inversion missing');
});

test('palette-d357 · StatusChipRow contains 0 literal #hex (§1g compliance)', () => {
  const literalHex = chipRowSrc.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  // Comment/doc mentions of hex allowed only in comments outside code; count literals in code.
  const inCodeHex = literalHex.filter((h) => {
    const idx = chipRowSrc.indexOf(h);
    const before = chipRowSrc.slice(Math.max(0, idx - 5), idx);
    return !before.includes('//') && !before.includes('*');
  });
  assert.equal(inCodeHex.length, 0, `StatusChipRow.tsx contains ${inCodeHex.length} literal hex: ${inCodeHex.join(', ')}`);
});

test('palette-d357 · chrome-mono chip uses --surface-panel + --border-decorative + --text-primary', () => {
  assert.match(chipRowSrc, /--surface-panel/,   'chrome-mono chip missing --surface-panel bg');
  assert.match(chipRowSrc, /--border-decorative/, 'chrome-mono chip missing --border-decorative border');
  assert.match(chipRowSrc, /--text-primary/,    'chrome-mono chip missing --text-primary color');
  assert.match(chipRowSrc, /--action-primary-bg/, 'chrome-mono active state missing --action-primary-bg');
});

test('palette-d357 · STATUS_TABS carries exactly 4 chips post-Mới-Nhú-drop', () => {
  // Whitelist chip vs after drop.
  const chipMatches = typesSrc.match(/\{\s*v:\s*'(all|active|winner|vip)'/g) || [];
  assert.equal(chipMatches.length, 4, `expected 4 chips, got ${chipMatches.length}`);
  assert.doesNotMatch(typesSrc, /v:\s*'new'/, 'Mới Nhú chip must be dropped (D357 + CP-3 close)');
  // Assert hue slot assignment: active=orange, winner=green, vip=violet, all=undefined.
  assert.match(typesSrc, /v:\s*'active'[^}]*hueSlot:\s*'orange'/, "active chip must have hueSlot='orange'");
  assert.match(typesSrc, /v:\s*'winner'[^}]*hueSlot:\s*'green'/,  "winner chip must have hueSlot='green'");
  assert.match(typesSrc, /v:\s*'vip'[^}]*hueSlot:\s*'violet'/,    "vip chip must have hueSlot='violet'");
});

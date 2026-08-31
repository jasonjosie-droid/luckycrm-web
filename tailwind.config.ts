import type { Config } from 'tailwindcss';

// FIX-A1 (2026-08-08): Tailwind 3.x không parse được chuỗi 'var(--x)' thô khi
// gặp alpha modifier `/N` → bỏ hẳn utility, im lặng. Bọc bằng color function:
// - không modifier ⇒ ra `var(--m11-*)` y hệt hex/string cũ
// - có modifier ⇒ ra `color-mix(in srgb, var(--m11-*) N%, transparent)`
// Guard: tests/theme-guard.test.mjs chặn ai đó tái phát bằng cách viết var() thô mới.
//
// Return type `any`: Tailwind runtime chấp nhận function form cho color value
// (documented — opacityValue callback), nhưng Config['theme']['extend']['colors']
// TypeScript type chỉ khai báo `string | RecursiveKeyValuePair<string,string>`.
// `any` cast là đường sạch nhất; tránh phải cast từng dòng colors bên dưới.
type OpacityArg = { opacityValue?: string } | undefined;
const m11 = (v: string): any => (arg: OpacityArg = {}) => {
  const o = arg?.opacityValue;
  return o === undefined || String(o).includes('--tw-')
    ? `var(${v})`
    : `color-mix(in srgb, var(${v}) calc(${o} * 100%), transparent)`;
};

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    // Dashboard V1 M11 v2 custom breakpoints (Phase C · F5 patch)
    // Aligns with mockup_M11_v2.html media queries + adds explicit 375 + 1440.
    // Order matters: Tailwind uses mobile-first prefixes → smallest first.
    screens: {
      xs: '375px',   // mobile S (iPhone SE portrait)
      sm: '480px',   // mobile L (mockup line 159)
      md: '768px',   // tablet portrait (mockup line 143)
      lg: '1024px',  // tablet landscape (mockup line 139)
      xl: '1200px',  // desktop (mockup line 135)
      '2xl': '1440px', // wide
    },
    extend: {
      colors: {
        // Phase A-R (2026-08-08): trỏ thẳng TIER 1. Không còn hex rời rạc,
        // không còn bậc nào rơi vào vùng 300–600 khi có chữ đè.
        // Legacy top-level base — giữ cho .card/.lp-btn/.lp-table cũ + sidebar.
        ink:      m11('--n-900'),
        muted:    m11('--n-600'),
        soft:     m11('--n-600'),   // hệ chỉ có 2 bậc chữ — n-500 không đủ (3.90:1)
        line:     m11('--n-200'),
        surface:  m11('--n-50'),
        good:     m11('--good-700'),
        bad:      m11('--bad-700'),
        // TIER 2 · vai trò trạng thái. Dùng bộ ba bg/fg/line thay cho việc mỗi
        // component tự chế tint bằng alpha modifier hoặc color-mix.
        'status-good-bg': m11('--good-100'), 'status-good-fg': m11('--good-800'), 'status-good-line': m11('--good-600'),
        'status-bad-bg':  m11('--bad-100'),  'status-bad-fg':  m11('--bad-800'),  'status-bad-line':  m11('--bad-600'),
        'status-warn-bg': m11('--warn-100'), 'status-warn-fg': m11('--warn-800'), 'status-warn-line': m11('--warn-600'),
        'status-info-bg': m11('--info-100'), 'status-info-fg': m11('--info-800'), 'status-info-line': m11('--info-600'),
        // FIX-R2 §5 (2026-08-08): rút hết dash-* alias, mở đủ bộ utility vai trò
        // Tier 2. Class đọc thành lời (`bg-surface-panel`, `text-primary`,
        // `bg-badge-good`, `ring-focus`), không còn tên "dash-*" phải giải mã.
        // Guard §1f chặn typo — khoá không có trong theme.colors ⇒ FAIL.
        //
        // Surface (nền, không chữ đè trực tiếp — pair với text-primary/on-solid).
        'surface-page':        m11('--surface-page'),        // n-25
        'surface-panel':       m11('--surface-panel'),       // n-0
        'surface-raised':      m11('--surface-raised'),      // n-50 (thay dash-panel-alt / dash-highlight)
        'surface-sunken':      m11('--surface-sunken'),      // n-100
        // Text roles (chỉ 2 bậc: primary n-900 · secondary n-600 · on-solid n-0).
        'primary':             m11('--text-primary'),        // thay dash-ink / dash-ink-strong / dash-muted-2 (mượn vai trò)
        'secondary':           m11('--text-secondary'),      // n-600 (đã có, giữ)
        'secondary-on-tint':   m11('--text-secondary-on-tint'), // n-700 · S-19 · text-secondary FAILS 5.5 on rose fill (5.464), --n-700 clears 5.5 on all --cat-*-fill (7.25–8.04)
        'on-solid':            m11('--text-on-solid'),       // n-0 (chữ trên badge/hero solid, alias cho text-white)
        // Action roles (button primary + accent-quiet chip).
        'action-primary':      m11('--action-primary-bg'),        // accent-700 (thay bg-dash-accent)
        'action-primary-hover':m11('--action-primary-bg-hover'),  // accent-800 (thay bg-dash-accent-2 hover)
        'action-quiet-bg':     m11('--action-quiet-bg'),     // accent-100 (đã có)
        'action-quiet-fg':     m11('--action-quiet-fg'),     // accent-800 (đã có)
        // Nav roles (rail/drawer/pill container).
        'nav-active':          m11('--nav-active-bg'),       // accent-100 (thay bg-dash-pill-bg)
        'nav-active-fg':       m11('--nav-active-fg'),       // accent-800
        // Link + focus.
        'link':                m11('--link-fg'),             // accent-700 (thay text-dash-accent)
        'focus':               m11('--focus-ring'),          // accent-600 (thay ring-dash-accent)
        // Badge (solid nền + chữ trắng).
        'badge-good':          m11('--badge-good-bg'),       // good-700 (thay bg-dash-good)
        'badge-good-hover':    m11('--badge-good-bg-hover'), // good-800 (thay to-dash-good-2 gradient stop)
        'badge-bad':           m11('--badge-bad-bg'),        // bad-700  (thay bg-dash-bad)
        'badge-warn':          m11('--badge-warn-bg'),       // warn-700 (thay bg-dash-warn)
        'badge-info':          m11('--badge-info-bg'),       // info-700 (thay bg-dash-info)
        // Data (chữ số dương/âm trên panel).
        'data-pos':            m11('--data-pos'),            // good-700 (thay text-dash-good)
        'data-neg':            m11('--data-neg'),            // bad-700  (thay text-dash-bad)
        // Border roles.
        'decorative':          m11('--border-decorative'),   // n-200 (đã có, thay border-dash-border)
        'subtle':              m11('--border-subtle'),       // n-100 (thay border-dash-border-soft)
        'strong':              m11('--border-strong'),       // n-300
        'input':               m11('--border-input'),        // n-500
        // Category chrome triples · K-PALETTE-ROOT (Wave 6 · D327 · S-15/S-18).
        // 15 color entries → 20 literal utilities consumers use (bg-*-fill · border-*-stroke ·
        // text-*-text · bg-*-stroke for focal chip). Consumer contract: literal
        // Record<HueSlot,string> only — NEVER `bg-cat-${slot}-fill` template (Tailwind extractor
        // sees only literals; template goes silently unemitted and §1f stays green while nothing
        // renders). See src/app/globals.css `--cat-*-*` block for full commentary.
        'cat-cyan-stroke':     m11('--cat-cyan-stroke'),
        'cat-cyan-fill':       m11('--cat-cyan-fill'),
        'cat-cyan-text':       m11('--cat-cyan-text'),
        'cat-orange-stroke':   m11('--cat-orange-stroke'),
        'cat-orange-fill':     m11('--cat-orange-fill'),
        'cat-orange-text':     m11('--cat-orange-text'),
        'cat-violet-stroke':   m11('--cat-violet-stroke'),
        'cat-violet-fill':     m11('--cat-violet-fill'),
        'cat-violet-text':     m11('--cat-violet-text'),
        'cat-green-stroke':    m11('--cat-green-stroke'),
        'cat-green-fill':      m11('--cat-green-fill'),
        'cat-green-text':      m11('--cat-green-text'),
        'cat-rose-stroke':     m11('--cat-rose-stroke'),
        'cat-rose-fill':       m11('--cat-rose-fill'),
        'cat-rose-text':       m11('--cat-rose-text'),
      },
      fontFamily: {
        // K5a-TOKEN-SWEEP · D316 clause 1 refinement (2026-08-30). Geist has vietnamese subset covering
        // U+1EA0-1EF1 (full VI precomposed vowels); Instrument Serif does NOT have vietnamese subset →
        // reserved for EN-only via `.en` helper class. Geist Mono for code/hex/route/timestamp.
        sans:  ['Geist', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
        mono:  ['Geist Mono', 'ui-monospace', 'SF Mono', 'Menlo', 'Consolas', 'Liberation Mono', 'monospace'],
        serif: ['Instrument Serif', 'Georgia', 'Times New Roman', 'serif'],  // EN-only via `.en` helper (no VI subset)
      },
    },
  },
  plugins: [],
};

export default config;

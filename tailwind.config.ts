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
    // K-DS DS-4 lô A · Path β' · align Tailwind screens to L1 §1.11 five nấc per R9-3.
    // Values verbatim from _survey/L1-SPEC.css §1.11 (--bp-sm/md/lg/xl/2xl).
    // Order matters: Tailwind uses mobile-first prefixes → smallest first.
    screens: {
      sm: '480px',   // --bp-sm
      md: '768px',   // --bp-md · L4 sanctioned boundary (down = 767.95px)
      lg: '1024px',  // --bp-lg · L4 sanctioned boundary (down = 1023.95px)
      xl: '1440px',  // --bp-xl
      '2xl': '1920px', // --bp-2xl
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
        'n-500':               m11('--n-500'),               // D344 · neutral dot marker (thay bg-gray-500)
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
        // D374 · slot 6 · Total Ads headline · WCAG-verified #92400e text · #fef3c7 fill · #d97706 stroke
        'cat-amber-stroke':    m11('--cat-amber-stroke'),
        'cat-amber-fill':      m11('--cat-amber-fill'),
        'cat-amber-text':      m11('--cat-amber-text'),
        // ═══ K-DS L1 · PRIMITIVE bridge (DS-2 LÔ 1) · SOURCE: L1-SPEC.css §1.1..1.16 + 1.5b ═══
        // ĐỔI theme = SỬA giá trị token trong globals.css §1.1..1.16; các entry dưới đây
        // tự động follow qua Tailwind classes. Guard M4 kiểm hai chiều token định nghĩa ⇄ consumer.
        // §1.1 alpha ink
        'ink-1':               m11('--ink-1'),
        'ink-2':               m11('--ink-2'),
        'ink-3':               m11('--ink-3'),
        'ink-4':               m11('--ink-4'),
        'ink-line':            m11('--ink-line'),
        'ink-hover':           m11('--ink-hover'),
        'ink-strong':          m11('--ink-strong'),
        // §1.2 name-baked pair (--c-<vai> + --c-<vai>-on) · BD-09
        'c-anchor':            m11('--c-anchor'),
        'c-anchor-on':         m11('--c-anchor-on'),
        'c-action':            m11('--c-action'),
        'c-action-on':         m11('--c-action-on'),
        'c-chrome-en':         m11('--c-chrome-en'),
        'c-chrome-en-on':      m11('--c-chrome-en-on'),
        // §1.4 surface tokens (L1 layer · distinct from TIER 2 --surface-*)
        'surface-layout':      m11('--surface-layout'),
        'surface-container':   m11('--surface-container'),
        'surface-elevated':    m11('--surface-elevated'),
        // --surface-sunken already bridged above (legacy TIER 2); L1 §1.4 declares same value directly.
        // §1.15 category raw hex primitives (L2 §2.5 consumes these · BD-01 keeps L2 pure)
        'raw-cat-cyan-solid':      m11('--raw-cat-cyan-solid'),
        'raw-cat-cyan-contrast':   m11('--raw-cat-cyan-contrast'),
        'raw-cat-cyan-fg':         m11('--raw-cat-cyan-fg'),
        'raw-cat-cyan-subtle':     m11('--raw-cat-cyan-subtle'),
        'raw-cat-cyan-muted':      m11('--raw-cat-cyan-muted'),
        'raw-cat-cyan-emphasized': m11('--raw-cat-cyan-emphasized'),
        'raw-cat-cyan-border':     m11('--raw-cat-cyan-border'),
        'raw-cat-cyan-focus':      m11('--raw-cat-cyan-focus'),
        'raw-cat-orange-solid':      m11('--raw-cat-orange-solid'),
        'raw-cat-orange-contrast':   m11('--raw-cat-orange-contrast'),
        'raw-cat-orange-fg':         m11('--raw-cat-orange-fg'),
        'raw-cat-orange-subtle':     m11('--raw-cat-orange-subtle'),
        'raw-cat-orange-muted':      m11('--raw-cat-orange-muted'),
        'raw-cat-orange-emphasized': m11('--raw-cat-orange-emphasized'),
        'raw-cat-orange-border':     m11('--raw-cat-orange-border'),
        'raw-cat-orange-focus':      m11('--raw-cat-orange-focus'),
        'raw-cat-violet-solid':      m11('--raw-cat-violet-solid'),
        'raw-cat-violet-contrast':   m11('--raw-cat-violet-contrast'),
        'raw-cat-violet-fg':         m11('--raw-cat-violet-fg'),
        'raw-cat-violet-subtle':     m11('--raw-cat-violet-subtle'),
        'raw-cat-violet-muted':      m11('--raw-cat-violet-muted'),
        'raw-cat-violet-emphasized': m11('--raw-cat-violet-emphasized'),
        'raw-cat-violet-border':     m11('--raw-cat-violet-border'),
        'raw-cat-violet-focus':      m11('--raw-cat-violet-focus'),
        'raw-cat-green-solid':       m11('--raw-cat-green-solid'),
        'raw-cat-green-contrast':    m11('--raw-cat-green-contrast'),
        'raw-cat-green-fg':          m11('--raw-cat-green-fg'),
        'raw-cat-green-subtle':      m11('--raw-cat-green-subtle'),
        'raw-cat-green-muted':       m11('--raw-cat-green-muted'),
        'raw-cat-green-emphasized':  m11('--raw-cat-green-emphasized'),
        'raw-cat-green-border':      m11('--raw-cat-green-border'),
        'raw-cat-green-focus':       m11('--raw-cat-green-focus'),
        'raw-cat-rose-solid':      m11('--raw-cat-rose-solid'),
        'raw-cat-rose-contrast':   m11('--raw-cat-rose-contrast'),
        'raw-cat-rose-fg':         m11('--raw-cat-rose-fg'),
        'raw-cat-rose-subtle':     m11('--raw-cat-rose-subtle'),
        'raw-cat-rose-muted':      m11('--raw-cat-rose-muted'),
        'raw-cat-rose-emphasized': m11('--raw-cat-rose-emphasized'),
        'raw-cat-rose-border':     m11('--raw-cat-rose-border'),
        'raw-cat-rose-focus':      m11('--raw-cat-rose-focus'),
        // §1.16 mix primitives (for color-mix state derivation in L3)
        'tint-black':          m11('--tint-black'),
      },
      // ═══ K-DS L1 · non-color bridges (DS-2 LÔ 1) ═══
      // §1.5 typography
      fontSize: {
        '2xs':  'var(--type-2xs)',
        // 'xs', 'sm', 'base', 'md', 'lg', 'xl', '2xl', '3xl' below override Tailwind defaults
        // to point at L1 tokens; consumers using text-xs, text-sm, etc. now follow theme swap.
        'xs':   'var(--type-xs)',
        'sm':   'var(--type-sm)',
        'base': 'var(--type-base)',
        'md':   'var(--type-md)',
        'lg':   'var(--type-lg)',
        'xl':   'var(--type-xl)',
        '2xl':  'var(--type-2xl)',
        '3xl':  'var(--type-3xl)',
      },
      fontWeight: {
        'regular':  'var(--weight-regular)',
        'vi-tint':  'var(--weight-vi-tint)',
        'strong':   'var(--weight-strong)',
      },
      // §1.5b line-height / letter-spacing
      lineHeight: {
        'tight':   'var(--lh-tight)',
        'normal':  'var(--lh-normal)',
        'relaxed': 'var(--lh-relaxed)',
      },
      letterSpacing: {
        'tight':   'var(--ls-tight)',
        'normal':  'var(--ls-normal)',
        'wide':    'var(--ls-wide)',
      },
      // §1.6 spacing (12 nấc + --sp-2b β D340) + §1.8 control/selector sizes
      // Prefixed to avoid collision with Tailwind's default spacing scale.
      spacing: {
        'sp-0':  'var(--sp-0)',
        'sp-1':  'var(--sp-1)',
        'sp-2':  'var(--sp-2)',
        'sp-2b': 'var(--sp-2b)',
        'sp-3':  'var(--sp-3)',
        'sp-4':  'var(--sp-4)',
        'sp-5':  'var(--sp-5)',
        'sp-6':  'var(--sp-6)',
        'sp-7':  'var(--sp-7)',
        'sp-8':  'var(--sp-8)',
        'sp-9':  'var(--sp-9)',
        'sp-10': 'var(--sp-10)',
        'ctl-xs': 'var(--ctl-xs)',
        'ctl-sm': 'var(--ctl-sm)',
        'ctl-md': 'var(--ctl-md)',
        'ctl-lg': 'var(--ctl-lg)',
        'sel-sm': 'var(--sel-sm)',
        'sel-md': 'var(--sel-md)',
        'size-unit': 'var(--size-unit)',
      },
      // §1.7 border radius (5 role tokens + seed)
      borderRadius: {
        'radius':   'var(--radius)',
        'selector': 'var(--radius-selector)',
        'field':    'var(--radius-field)',
        'box':      'var(--radius-box)',
        'pill':     'var(--radius-pill)',
        'flat':     'var(--radius-flat)',
      },
      // §1.9 motion (durations + easing)
      transitionDuration: {
        'fast':    'var(--motion-fast)',
        'base':    'var(--motion-base)',
        'slow':    'var(--motion-slow)',
        'enter':   'var(--motion-enter)',
        'leave':   'var(--motion-leave)',
      },
      transitionTimingFunction: {
        'standard': 'var(--ease-standard)',
        'out':      'var(--ease-out)',
        'in':       'var(--ease-in)',
        'sharp':    'var(--ease-sharp)',
      },
      // §1.10 z-index (9-tier centralized)
      zIndex: {
        'base':     'var(--z-base)',
        'sticky':   'var(--z-sticky)',
        'rail':     'var(--z-rail)',
        'appbar':   'var(--z-appbar)',
        'drawer':   'var(--z-drawer)',
        'dropdown': 'var(--z-dropdown)',
        'modal':    'var(--z-modal)',
        'toast':    'var(--z-toast)',
        'tooltip':  'var(--z-tooltip)',
      },
      // §1.12 shadow (single token · D321)
      boxShadow: {
        'panel': 'var(--shadow-panel)',
      },
      // §1.11 breakpoints: Tailwind screens aligned to L1 §1.11 at DS-4 lô A (R9-3).
      // Values above match --bp-* declared in globals.css §1.11 (theme swap = one place).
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

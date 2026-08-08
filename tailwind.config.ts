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
        ink:      m11('--n-900'),
        muted:    m11('--n-600'),
        soft:     m11('--n-600'),   // hệ chỉ có 2 bậc chữ — n-500 không đủ (3.90:1)
        line:     m11('--n-200'),
        surface:  m11('--n-50'),
        good:     m11('--good-700'),
        bad:      m11('--bad-700'),
        // Giữ tên dash-* để không vỡ 152 file; giá trị nâng lên bậc solid.
        // dash-accent → accent-700 (không phải 500): an toàn CẢ HAI chiều với
        // trắng, nên mọi lượt text-dash-accent / bg-dash-accent đều tự đạt.
        'dash-bg':           m11('--n-25'),
        'dash-ink':          m11('--n-900'),
        'dash-ink-strong':   m11('--n-900'),
        'dash-muted':        m11('--n-600'),
        'dash-muted-2':      m11('--n-700'),
        'dash-border':       m11('--n-200'),
        'dash-border-soft':  m11('--n-100'),
        'dash-panel':        m11('--n-0'),
        'dash-panel-alt':    m11('--n-50'),
        'dash-accent':       m11('--accent-700'),
        'dash-accent-2':     m11('--accent-800'),
        'dash-accent-3':     m11('--accent-800'),
        'dash-good':         m11('--good-700'),
        'dash-good-2':       m11('--good-800'),
        'dash-bad':          m11('--bad-700'),
        'dash-bad-2':        m11('--bad-800'),
        'dash-warn':         m11('--warn-700'),
        'dash-info':         m11('--info-700'),
        'dash-highlight':    m11('--n-50'),
        'dash-pill-bg':      m11('--accent-100'),
        // TIER 2 · vai trò trạng thái. Dùng bộ ba bg/fg/line thay cho việc mỗi
        // component tự chế tint bằng alpha modifier hoặc color-mix.
        'status-good-bg': m11('--good-100'), 'status-good-fg': m11('--good-800'), 'status-good-line': m11('--good-600'),
        'status-bad-bg':  m11('--bad-100'),  'status-bad-fg':  m11('--bad-800'),  'status-bad-line':  m11('--bad-600'),
        'status-warn-bg': m11('--warn-100'), 'status-warn-fg': m11('--warn-800'), 'status-warn-line': m11('--warn-600'),
        'status-info-bg': m11('--info-100'), 'status-info-fg': m11('--info-800'), 'status-info-line': m11('--info-600'),
      },
      fontFamily: {
        sans: ['Google Sans Text', 'Google Sans', 'Product Sans', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['ui-monospace', 'SF Mono', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;

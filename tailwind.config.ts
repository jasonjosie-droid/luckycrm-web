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
        ink:      m11('--m11-ink'),
        muted:    m11('--m11-muted'),
        soft:     m11('--m11-muted'),
        line:     m11('--m11-border'),
        surface:  m11('--m11-panel-alt'),
        good:     m11('--m11-good'),
        bad:      m11('--m11-bad'),
        // Dashboard V1 M11 v2 palette — alias vào --m11-* (globals.css :root).
        // Giữ nguyên tên dash-* để không vỡ dashboard/analytics-hub.
        'dash-bg':           m11('--m11-bg'),
        'dash-ink':          m11('--m11-ink'),
        'dash-ink-strong':   m11('--m11-ink-strong'),
        'dash-muted':        m11('--m11-muted'),
        'dash-muted-2':      m11('--m11-muted-2'),
        'dash-border':       m11('--m11-border'),
        'dash-border-soft':  m11('--m11-border-soft'),
        'dash-panel':        m11('--m11-panel'),
        'dash-panel-alt':    m11('--m11-panel-alt'),
        'dash-accent':       m11('--m11-accent'),
        'dash-accent-2':     m11('--m11-accent-2'),
        'dash-accent-3':     m11('--m11-accent-3'),
        'dash-good':         m11('--m11-good'),
        'dash-good-2':       m11('--m11-good-2'),
        'dash-bad':          m11('--m11-bad'),
        'dash-bad-2':        m11('--m11-bad-2'),         // M7 (2026-08-08): đối xứng --m11-bad-2 (FIX-A4)
        'dash-warn':         m11('--m11-warn'),
        'dash-info':         m11('--m11-info'),
        'dash-highlight':    m11('--m11-panel-alt'),
        'dash-pill-bg':      m11('--m11-pill'),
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

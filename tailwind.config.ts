import type { Config } from 'tailwindcss';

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
        ink: 'var(--m11-ink)',
        muted: 'var(--m11-muted)',
        soft: 'var(--m11-muted)',
        line: 'var(--m11-border)',
        surface: 'var(--m11-panel-alt)',
        good: 'var(--m11-good)',
        bad: 'var(--m11-bad)',
        // Dashboard V1 M11 v2 palette — nay alias vào --m11-* (globals.css :root).
        // Giữ nguyên tên dash-* để không vỡ dashboard/analytics-hub.
        'dash-bg':           'var(--m11-bg)',
        'dash-ink':          'var(--m11-ink)',
        'dash-ink-strong':   'var(--m11-ink-strong)',
        'dash-muted':        'var(--m11-muted)',
        'dash-muted-2':      'var(--m11-muted-2)',
        'dash-border':       'var(--m11-border)',
        'dash-border-soft':  'var(--m11-border-soft)',
        'dash-panel':        'var(--m11-panel)',
        'dash-panel-alt':    'var(--m11-panel-alt)',
        'dash-accent':       'var(--m11-accent)',
        'dash-accent-2':     'var(--m11-accent-2)',
        'dash-good':         'var(--m11-good)',
        'dash-good-2':       'var(--m11-good-2)',
        'dash-bad':          'var(--m11-bad)',
        'dash-warn':         'var(--m11-warn)',
        'dash-info':         'var(--m11-info)',
        'dash-highlight':    'var(--m11-panel-alt)',
        'dash-pill-bg':      'var(--m11-pill)',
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

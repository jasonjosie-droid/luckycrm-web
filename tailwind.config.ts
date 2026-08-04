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
        ink: '#111111',
        muted: '#6b7280',
        soft: '#9ca3af',
        line: '#e4e4e7',
        surface: '#f7f7f8',
        good: '#16a34a',
        bad: '#dc2626',
        // Dashboard V1 M11 v2 palette (Solar Warm-derived, mockup 1:1)
        // Scoped 'dash-*' to avoid collision. See mockup_M11_v2.html.
        'dash-bg':           '#fdfaf3',
        'dash-ink':          '#2a2620',
        'dash-ink-strong':   '#1c1811',
        'dash-muted':        '#7a6c50',
        'dash-muted-2':      '#5a4a20',
        'dash-border':       '#eadfc4',
        'dash-border-soft':  '#f4ede0',
        'dash-panel':        '#ffffff',
        'dash-panel-alt':    '#fbf7ea',
        'dash-accent':       '#c8811c',
        'dash-accent-2':     '#a86612',
        'dash-good':         '#0f7b3f',
        'dash-good-2':       '#0a5a2c',
        'dash-bad':          '#c22b2b',
        'dash-warn':         '#c17c00',
        'dash-info':         '#0b6e99',
        'dash-highlight':    '#fbf7ea',
        'dash-pill-bg':      '#e8ddc1',
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['ui-monospace', 'SF Mono', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;

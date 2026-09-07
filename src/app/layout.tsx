import './globals.css';
import '../styles/ds-layers.css';
import type { Metadata } from 'next';
import { Inter_Tight } from 'next/font/google';
import '@/lib/webhook-boot';

/* K-PALETTE-REV3-PURPLE · D370 · 2026-09-07
   font-sans GLOBAL Inter Tight (was Geist stack in globals.css §1.5).
   next/font/google auto-hosts the font, emits --font-inter-tight CSS var,
   applies font-display:swap (zero FOUT), and preloads latin+vietnamese
   subsets (Vietnamese diacritic sàn S-19). --font-mono (Geist Mono) still
   loaded via bare <link> below per D370 GUARD scope (sans only). */
const interTight = Inter_Tight({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-inter-tight',
});

export const metadata: Metadata = {
  title: 'Lucky CRM',
  description: 'Google Ads CRM nội bộ — Lucky CRM',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" suppressHydrationWarning className={interTight.variable}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* K-UI-BUGFIX (Wave 6 · 30/08) · lối α — Instrument Serif dropped from
            URL. It has no vietnamese subset (missing U+1EA0-1EF1 ~170 glyphs)
            and had zero JSX consumers repo-wide. `.en` class stays defined at
            globals.css:261 pointing to Georgia/Times fallback for the rare
            EN-only decorative span. A future block wanting real Instrument
            Serif must re-add it here. Guard G-09 enforces this. */}
        {/* K-PALETTE-REV3-PURPLE · D370 · 2026-09-07 — Geist regular stripped from
            URL (Inter Tight now via next/font/google above). Geist Mono KEPT here
            per D370 GUARD (--font-mono UNCHANGED · scope: sans only). */}
        <link
          href="https://fonts.googleapis.com/css2?family=Geist+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
        {/* K-DASH-V2-HF-α (2026-09-07 · Jason phán · Issue 5 sidebar icons parity):
            Load Material Symbols Outlined font for pixel-perfect icon rendering
            matching Dashboard v2.dc.html spec (rail/drawer nav glyphs). Existing
            inline SVG paths in components/shell/icons.tsx are hand-drawn approximations
            (`DEMO_NOTES §4`) and read as blurry vs spec. This CDN link overrides the
            prior "KHÔNG icon-font/CDN" restriction in icons.tsx comment; new MSIcon
            component consumes this font per §rail-nav §7 spec. */}
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=swap"
          rel="stylesheet"
        />
      </head>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}

import './globals.css';
import '../styles/ds-layers.css';
import type { Metadata } from 'next';
import '@/lib/webhook-boot';

export const metadata: Metadata = {
  title: 'Lucky CRM',
  description: 'Google Ads CRM nội bộ — Lucky CRM',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* K-UI-BUGFIX (Wave 6 · 30/08) · lối α — Instrument Serif dropped from
            URL. It has no vietnamese subset (missing U+1EA0-1EF1 ~170 glyphs)
            and had zero JSX consumers repo-wide. `.en` class stays defined at
            globals.css:261 pointing to Georgia/Times fallback for the rare
            EN-only decorative span. A future block wanting real Instrument
            Serif must re-add it here. Guard G-09 enforces this. */}
        <link
          href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}

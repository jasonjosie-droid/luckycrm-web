import './globals.css';
import type { Metadata } from 'next';
import '@/lib/webhook-boot';

export const metadata: Metadata = {
  title: 'Lucky CRM',
  description: 'Google Ads CRM nội bộ — Lucky CRM',
};

const themeBootScript = `
try {
  var t = localStorage.getItem('lkcrm-theme');
  if (t === 'solar' || t === 'paper') document.documentElement.setAttribute('data-theme', t);
  else document.documentElement.setAttribute('data-theme', 'solar');
} catch(e) {}
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Google+Sans+Text:wght@400;500;700&display=swap"
          rel="stylesheet"
        />
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}

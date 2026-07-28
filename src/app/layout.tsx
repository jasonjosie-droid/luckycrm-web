import './globals.css';
import type { Metadata } from 'next';
import '@/lib/webhook-boot';

export const metadata: Metadata = {
  title: 'Lucky CRM',
  description: 'Google Ads CRM nội bộ — Lucky CRM',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}

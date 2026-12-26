import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '../src/style.css';

export const metadata: Metadata = {
  title: 'CoinKeeper • รายรับรายจ่ายส่วนตัว',
  description: 'CoinKeeper สมุดบันทึกรายรับรายจ่ายส่วนตัว',
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
  appleWebApp: {
    capable: true,
    title: 'CoinKeeper',
    statusBarStyle: 'default',
  },
};

export const viewport: Viewport = { themeColor: '#375eed' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="th" suppressHydrationWarning><body>{children}</body></html>;
}

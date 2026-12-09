import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '../src/style.css';

export const metadata: Metadata = {
  title: 'CoinKeeper • รายรับรายจ่ายส่วนตัว',
  description: 'CoinKeeper สมุดบันทึกรายรับรายจ่ายส่วนตัว',
};

export const viewport: Viewport = { themeColor: '#167b63' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="th" suppressHydrationWarning><body>{children}</body></html>;
}

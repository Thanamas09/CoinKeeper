import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'CoinKeeper • รายรับรายจ่ายส่วนตัว',
    short_name: 'CoinKeeper',
    description: 'สมุดบันทึกรายรับรายจ่ายส่วนตัว จัดการงบประมาณ บัญชี และกระเป๋าเงิน',
    start_url: '/',
    display: 'standalone',
    background_color: '#f7f9ff',
    theme_color: '#375eed',
    lang: 'th',
    categories: ['finance', 'productivity'],
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
      {
        src: '/icon-maskable.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'เพิ่มรายการ',
        short_name: 'เพิ่มรายการ',
        url: '/?action=add',
      },
      {
        name: 'ลองโหมด Demo',
        short_name: 'Demo',
        url: '/#demo',
      },
    ],
  };
}

import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Cormorant_Garamond, Dancing_Script } from 'next/font/google';
import 'react-datepicker/dist/react-datepicker.css';
import './globals.css';

const cormorantGaramond = Cormorant_Garamond({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-letter-serif',
  display: 'swap',
});

const dancingScript = Dancing_Script({
  subsets: ['latin', 'vietnamese'],
  weight: ['500', '600', '700'],
  variable: '--font-letter-script',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Noel 3D — Cây Thông Giáng Sinh & Ngôi Sao Điều Ước Đôi',
  description:
    'Cây thông Noel 3D lung linh, người tuyết tạo dần từ tuyết rơi và không gian thả ngôi sao điều ước dành riêng cho các cặp đôi.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="vi"
      className={`${cormorantGaramond.variable} ${dancingScript.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}


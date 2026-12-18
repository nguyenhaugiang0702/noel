import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import 'react-datepicker/dist/react-datepicker.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'Noel 3D — Cây Thông Giáng Sinh & Ngôi Sao Điều Ước Đôi',
  description:
    'Cây thông Noel 3D lung linh, người tuyết tạo dần từ tuyết rơi và không gian thả ngôi sao điều ước dành riêng cho các cặp đôi.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}


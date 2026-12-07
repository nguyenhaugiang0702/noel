import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Noel 3D — Cây Thông & Cử Chỉ Tay',
  description:
    'Ứng dụng Three.js vẽ cây thông Noel, cảnh trang trí Giáng Sinh, khung ảnh tương tác bằng cử chỉ tay hoặc giả lập bàn phím.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}


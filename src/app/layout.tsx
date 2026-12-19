import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Cormorant_Garamond, Dancing_Script } from 'next/font/google';
import { SITE_METADATA_LABELS } from '../config/labelConst';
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
  title: SITE_METADATA_LABELS.home.title,
  description: SITE_METADATA_LABELS.home.description,
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#061024',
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


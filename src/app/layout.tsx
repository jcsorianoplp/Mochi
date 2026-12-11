import type { Metadata, Viewport } from 'next';
import { Caveat, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const sans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

const hand = Caveat({
  subsets: ['latin'],
  variable: '--font-hand',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Mochi — For Two',
  description:
    'A private sticky-note canvas, 1-tap status board, haptic ping, and daily check-in built exclusively for two.',
  applicationName: 'Mochi',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Mochi',
  },
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#FAF7F2',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${hand.variable}`}>
      <body className="min-h-[100dvh] bg-[#FAF7F2] text-[#2D2926] antialiased">
        {children}
      </body>
    </html>
  );
}

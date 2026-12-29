import type { Metadata, Viewport } from 'next';
import { Instrument_Serif, Inter_Tight, JetBrains_Mono } from 'next/font/google';
import './globals.css';

// adjustFontFallback is off so missing glyphs (→, box-drawing) fall through to
// the stacks in globals.css (ui-monospace, Consolas…) exactly as before.

const serif = Instrument_Serif({ subsets: ['latin'], weight: '400', style: ['normal', 'italic'], variable: '--font-serif', display: 'swap', adjustFontFallback: false });
const sans = Inter_Tight({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-sans', display: 'swap', adjustFontFallback: false });
const mono = JetBrains_Mono({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-mono', display: 'swap', adjustFontFallback: false });

export const metadata: Metadata = {
  title: 'ChronoFS: Time travel for your files',
  description:
    'ChronoFS is a lightweight C++17 version control system built from scratch: content-addressed snapshots, history, diffs and safe checkout. Try it live in your browser.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0b0d12',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}

import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'D&D VTT',
  description: 'Virtual tabletop for D&D 5.5e',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

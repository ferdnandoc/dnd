import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'D&D VTT',
  description: 'Mesa virtual para D&D 5.5e',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}

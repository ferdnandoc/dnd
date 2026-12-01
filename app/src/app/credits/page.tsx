import type { Metadata } from 'next';
import Link from 'next/link';
import { SRD_ATTRIBUTION } from '@/lib/compendium/kinds';

export const metadata: Metadata = { title: 'Credits - D&D VTT' };

export default function CreditsPage() {
  return (
    <main className="mx-auto max-w-2xl p-4 sm:p-6">
      <Link href="/compendium" className="text-sm text-zinc-400 hover:text-zinc-300">
        ← Compendium
      </Link>
      <h1 className="mb-4 mt-2 text-xl font-semibold">Credits</h1>
      <p className="mb-4 break-words text-sm leading-relaxed text-zinc-300">{SRD_ATTRIBUTION}</p>
      <p className="text-sm leading-relaxed text-zinc-300">This site is compatible with fifth edition (5E compatible).</p>
    </main>
  );
}

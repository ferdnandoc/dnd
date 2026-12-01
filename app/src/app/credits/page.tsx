import type { Metadata } from 'next';
import Link from 'next/link';
import { SRD_ATTRIBUTION } from '@/lib/compendium/kinds';

export const metadata: Metadata = { title: 'Credits - D&D VTT' };

export default function CreditsPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-6 sm:px-6">
      <Link href="/compendium" className="inline-flex min-h-11 items-center text-aux text-mist hover:text-bone">
        Back to compendium
      </Link>
      <h1 className="mb-4 text-title">Credits</h1>
      <p className="mb-4 max-w-measure break-words text-body text-bone">{SRD_ATTRIBUTION}</p>
      <p className="max-w-measure text-body text-bone">This site is compatible with fifth edition (5E compatible).</p>
    </main>
  );
}

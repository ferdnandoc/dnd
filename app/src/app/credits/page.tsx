import type { Metadata } from 'next';
import Link from 'next/link';
import { catalogSource, SOUNDTRACK_CATALOG } from '@/lib/soundtrackCatalog';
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
      <h2 className="mb-2 mt-6 text-section">Music</h2>
      <p className="mb-2 max-w-measure text-body text-bone">
        The music that comes with the site is from OpenGameArt, dedicated to the public domain by its authors under{' '}
        <a href="https://creativecommons.org/publicdomain/zero/1.0/" className="text-teal underline">
          CC0 1.0
        </a>
        . Volume and format were changed.
      </p>
      <ul className="space-y-1 text-aux text-mist">
        {SOUNDTRACK_CATALOG.map((track) => (
          <li key={track.file}>
            <a href={catalogSource(track)} className="text-bone underline">
              {track.name}
            </a>
            , {track.author}
          </li>
        ))}
      </ul>
    </main>
  );
}

import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { AdventureLibraryUpload } from '@/components/admin/AdventureLibraryUpload';
import { AdventureLibraryRow } from '@/components/admin/AdventureLibraryRow';
import { LIBRARY_LIST_COLUMNS, type LibraryEntry } from '@/lib/adventures/library';

export const metadata = { title: 'Adventure library' };

export default async function AdminAdventuresPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: me } = await supabase.from('profiles').select('is_site_admin').eq('id', user.id).single();
  if (!me?.is_site_admin) redirect('/campaigns');

  const { data } = await supabase.from('adventure_library').select(LIBRARY_LIST_COLUMNS).order('title');
  const entries = (data ?? []) as unknown as LibraryEntry[];

  return (
    <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
      <Link href="/admin" className="inline-flex min-h-11 items-center text-aux text-mist hover:text-bone">
        Back to admin
      </Link>
      <h1 className="mb-2 text-title">Adventure library</h1>
      <p className="mb-1 max-w-measure text-body text-mist">
        Upload an adventure once. Any game master can then install it in any campaign from the list, without sending the file again.
      </p>
      <p className="mb-6 max-w-measure text-aux text-mist">
        Installing is additive: it never changes what a campaign already has. Removing an adventure here does not touch campaigns that
        installed it.
      </p>

      <AdventureLibraryUpload existing={entries} />

      <h2 className="mb-2 mt-8 text-section">In the library ({entries.length})</h2>
      <ul className="divide-y divide-line panel" data-testid="library-list">
        {entries.length ? (
          entries.map((entry) => <AdventureLibraryRow key={entry.id} entry={entry} />)
        ) : (
          <li className="px-4 py-6 text-center text-aux text-mist">Nothing here yet. Add your first adventure above.</li>
        )}
      </ul>
    </main>
  );
}

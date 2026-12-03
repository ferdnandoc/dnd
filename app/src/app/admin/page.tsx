import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { AdminUploadForm } from '@/components/AdminUploadForm';

const KIND_LABEL: Record<string, string> = { book: 'Book', adventure: 'Adventure', other: 'Other' };

export default async function AdminPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase.from('profiles').select('is_site_admin').eq('id', user.id).single();
  if (!profile?.is_site_admin) redirect('/campaigns');

  const { data: sources } = await supabase
    .from('compendium_sources')
    .select('*')
    .order('created_at', { ascending: false });

  return (
    <main className="mx-auto max-w-2xl px-4 py-6 sm:px-6">
      <Link href="/campaigns" className="inline-flex min-h-11 items-center text-aux text-mist hover:text-bone">
        Back to campaigns
      </Link>
      <h1 className="mb-2 text-title">Admin</h1>
      <p className="mb-6 max-w-measure text-body text-mist">Tools only you can see.</p>

      <nav aria-label="Admin tools" className="mb-10 divide-y divide-line panel">
        <Link href="/admin/invites" className="row-link block px-4 py-3 hover:bg-slate-hover">
          <span className="block text-body">Invites</span>
          <span className="block text-aux text-mist">Choose which Google emails can sign in.</span>
        </Link>
        <Link href="/admin/compendium" className="row-link block px-4 py-3 hover:bg-slate-hover">
          <span className="block text-body">Compendium admin</span>
          <span className="block text-aux text-mist">Import monsters, spells and items in bulk.</span>
        </Link>
        <Link href="/admin/adventures" className="row-link block px-4 py-3 hover:bg-slate-hover">
          <span className="block text-body">Adventure library</span>
          <span className="block text-aux text-mist">Keep adventure packages that game masters install in their campaigns.</span>
        </Link>
      </nav>

      <h2 className="mb-1 text-section">Documents</h2>
      <p className="mb-3 max-w-measure text-aux text-mist">
        Books, adventures and other Markdown files that feed the compendium.
      </p>
      <ul className="mb-6 divide-y divide-line panel">
        {sources?.length ? (
          sources.map((source) => (
            <li key={source.id}>
              <Link href={`/admin/${source.id}`} className="flex items-center justify-between px-4 py-3 hover:bg-slate-hover">
                <span>{source.name}</span>
                <span className="text-aux text-mist">{KIND_LABEL[source.kind] ?? source.kind}</span>
              </Link>
            </li>
          ))
        ) : (
          <li className="px-4 py-6 text-center text-aux text-mist">No documents yet.</li>
        )}
      </ul>

      <AdminUploadForm userId={user.id} />
    </main>
  );
}

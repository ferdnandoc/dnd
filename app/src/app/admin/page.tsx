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
    <main className="mx-auto max-w-2xl p-6">
      <Link href="/campaigns" className="text-sm text-zinc-400 hover:text-zinc-300">
        ← Campaigns
      </Link>
      <h1 className="mb-1 mt-2 text-xl font-semibold">Admin — Compendium</h1>
      <p className="mb-4 text-xs text-zinc-400">
        Books, adventures, and other Markdown documents that feed the compendium. Visible only to you.
      </p>
      <Link
        href="/admin/invites"
        className="mb-3 flex items-center justify-between rounded-md border border-zinc-800 px-4 py-3 text-sm hover:bg-zinc-900"
      >
        <span>Invites (who can sign in)</span>
        <span className="text-zinc-500">→</span>
      </Link>
      <Link
        href="/admin/compendium"
        className="mb-6 flex items-center justify-between rounded-md border border-zinc-800 px-4 py-3 text-sm hover:bg-zinc-900"
      >
        <span>Monsters, spells, and items (bulk import)</span>
        <span className="text-zinc-500">→</span>
      </Link>

      <ul className="mb-6 divide-y divide-zinc-800 rounded-md border border-zinc-800">
        {sources?.length ? (
          sources.map((source) => (
            <li key={source.id}>
              <Link href={`/admin/${source.id}`} className="flex items-center justify-between px-4 py-3 hover:bg-zinc-900">
                <span>{source.name}</span>
                <span className="text-xs uppercase text-zinc-400">{KIND_LABEL[source.kind] ?? source.kind}</span>
              </Link>
            </li>
          ))
        ) : (
          <li className="px-4 py-6 text-center text-sm text-zinc-400">No documents yet.</li>
        )}
      </ul>

      <AdminUploadForm userId={user.id} />
    </main>
  );
}

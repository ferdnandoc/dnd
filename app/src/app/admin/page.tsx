import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export default async function AdminPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase.from('profiles').select('is_site_admin').eq('id', user.id).single();
  if (!profile?.is_site_admin) redirect('/campaigns');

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
          <span className="block text-aux text-mist">One compendium for everything you upload: packs, documents and imports.</span>
        </Link>
        <Link href="/admin/adventures" className="row-link block px-4 py-3 hover:bg-slate-hover">
          <span className="block text-body">Adventure library</span>
          <span className="block text-aux text-mist">Keep adventure packages that game masters install in their campaigns.</span>
        </Link>
      </nav>
    </main>
  );
}

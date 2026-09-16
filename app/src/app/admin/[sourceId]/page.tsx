import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { AdminSourceEditor } from '@/components/AdminSourceEditor';
import type { CompendiumSourceRow } from '@/lib/types';

export default async function AdminSourcePage({ params }: { params: Promise<{ sourceId: string }> }) {
  const { sourceId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase.from('profiles').select('is_site_admin').eq('id', user.id).single();
  if (!profile?.is_site_admin) redirect('/campaigns');

  const { data: sourceData } = await supabase.from('compendium_sources').select('*').eq('id', sourceId).single();
  if (!sourceData) notFound();
  // kind is DB-constrained to the CompendiumSourceKind union; narrowed like elsewhere in this app.
  const source = sourceData as unknown as CompendiumSourceRow;

  const { data: file, error: downloadError } = await supabase.storage.from('compendium').download(source.file_path);
  if (downloadError || !file) notFound();
  const content = await file.text();

  return (
    <main className="mx-auto max-w-4xl p-6">
      <Link href="/admin" className="text-sm text-zinc-500 hover:text-zinc-300">
        ← Compendium
      </Link>
      <h1 className="mb-4 mt-2 text-xl font-semibold">{source.name}</h1>

      <AdminSourceEditor source={source} initialContent={content} />
    </main>
  );
}

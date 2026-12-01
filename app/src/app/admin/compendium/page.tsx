import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { CompendiumImportForm } from '@/components/compendium/admin/CompendiumImportForm';
import type { CompendiumPackRow } from '@/lib/compendium';
import { ENTRY_CATEGORIES, KIND_LABEL, TYPED_KINDS, tableOf, type CompendiumKind } from '@/lib/compendium/kinds';

const ALL_KINDS: CompendiumKind[] = [...TYPED_KINDS, ...ENTRY_CATEGORIES];

export default async function AdminCompendiumPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase.from('profiles').select('is_site_admin').eq('id', user.id).single();
  if (!profile?.is_site_admin) redirect('/campaigns');

  const [{ data: packRows }, kindCounts] = await Promise.all([
    supabase.from('compendium_packs').select('*').order('name'),
    // Three typed tables, and the generic table grouped by category.
    Promise.all(
      ALL_KINDS.map(async (kind) => {
        const table = tableOf(kind);
        const { count } =
          table === 'compendium_entries'
            ? await supabase.from('compendium_entries').select('*', { count: 'exact', head: true }).eq('category', kind)
            : await supabase.from(table).select('*', { count: 'exact', head: true });
        return [kind, count ?? 0] as const;
      }),
    ),
  ]);
  const packs = (packRows ?? []) as unknown as CompendiumPackRow[];
  const counts = kindCounts.filter(([, n]) => n > 0);

  return (
    <main className="mx-auto max-w-3xl p-6">
      <Link href="/admin" className="text-sm text-zinc-400 hover:text-zinc-300">
        ← Admin
      </Link>
      <h1 className="mb-1 mt-2 text-xl font-semibold">Structured compendium</h1>
      <p className="mb-6 text-xs text-zinc-400">
        Entries are grouped in packs. Pick a pack, load a JSON file, check the preview and confirm. Records with a{' '}
        <code>slug</code> that already exists in the same pack are updated, not duplicated. See{' '}
        <Link href="/compendium" className="underline hover:text-zinc-300">
          /compendium
        </Link>{' '}
        to browse what&apos;s already loaded.
      </p>

      <div className="mb-6 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400" data-testid="kind-counts">
        {counts.map(([kind, n]) => (
          <span key={kind}>
            {KIND_LABEL[kind]}: <span className="text-zinc-300">{n}</span>
          </span>
        ))}
        {counts.length === 0 && <span>No entries yet.</span>}
      </div>

      <div className="space-y-6">
        <CompendiumImportForm packs={packs} userId={user.id} />
      </div>
    </main>
  );
}

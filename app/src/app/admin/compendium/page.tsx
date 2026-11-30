import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { CompendiumBulkImportForm } from '@/components/CompendiumBulkImportForm';
import { COMPENDIUM_LABEL, type CompendiumEntityKind } from '@/lib/compendium';

const ENTITIES: CompendiumEntityKind[] = ['monster', 'spell', 'item'];

export default async function AdminCompendiumPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase.from('profiles').select('is_site_admin').eq('id', user.id).single();
  if (!profile?.is_site_admin) redirect('/campaigns');

  const [{ count: monsterCount }, { count: spellCount }, { count: itemCount }] = await Promise.all([
    supabase.from('compendium_monsters').select('*', { count: 'exact', head: true }),
    supabase.from('compendium_spells').select('*', { count: 'exact', head: true }),
    supabase.from('compendium_items').select('*', { count: 'exact', head: true }),
  ]);
  const counts: Record<CompendiumEntityKind, number> = {
    monster: monsterCount ?? 0,
    spell: spellCount ?? 0,
    item: itemCount ?? 0,
  };

  return (
    <main className="mx-auto max-w-3xl p-6">
      <Link href="/admin" className="text-sm text-zinc-400 hover:text-zinc-300">
        ← Admin
      </Link>
      <h1 className="mb-1 mt-2 text-xl font-semibold">Structured compendium</h1>
      <p className="mb-6 text-xs text-zinc-400">
        Monster, spell, and item entries used by the rest of the site (tokens, character sheets, board). Paste a
        JSON array at a time to bulk import — items with a <code>slug</code> matching an existing one are updated,
        not duplicated. See <Link href="/compendium" className="underline hover:text-zinc-300">/compendium</Link>{' '}
        to browse what&apos;s already loaded.
      </p>

      <div className="mb-6 flex gap-4 text-xs text-zinc-400">
        {ENTITIES.map((entity) => (
          <span key={entity}>
            {COMPENDIUM_LABEL[entity]}: <span className="text-zinc-300">{counts[entity]}</span>
          </span>
        ))}
      </div>

      <div className="space-y-4">
        {ENTITIES.map((entity) => (
          <CompendiumBulkImportForm key={entity} entity={entity} userId={user.id} />
        ))}
      </div>
    </main>
  );
}

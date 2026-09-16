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
      <Link href="/admin" className="text-sm text-zinc-500 hover:text-zinc-300">
        ← Admin
      </Link>
      <h1 className="mb-1 mt-2 text-xl font-semibold">Compêndio estruturado</h1>
      <p className="mb-6 text-xs text-zinc-500">
        Blocos de monstros, feitiços e itens usados pelo resto do site (tokens, fichas, tabuleiro). Cole um array
        JSON por vez para inserir em massa — itens com o mesmo <code>slug</code> de um já existente são atualizados,
        não duplicados. Veja <Link href="/compendium" className="underline hover:text-zinc-300">/compendium</Link>{' '}
        para navegar o que já está cadastrado.
      </p>

      <div className="mb-6 flex gap-4 text-xs text-zinc-500">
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

import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { CharacterSheetForm } from '@/components/CharacterSheetForm';

export default async function CharacterPage({
  params,
}: {
  params: Promise<{ id: string; characterId: string }>;
}) {
  const { id: campaignId, characterId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // RLS already restricts this row to its owner or the campaign's DM - any
  // other member's query simply returns no row, which we treat as 404.
  const { data: character } = await supabase.from('characters').select('*').eq('id', characterId).single();
  if (!character) notFound();

  const { data: membership } = await supabase
    .from('campaign_members')
    .select('role')
    .eq('campaign_id', campaignId)
    .eq('user_id', user.id)
    .single();
  const isDm = membership?.role === 'dm';

  return (
    <main className="mx-auto max-w-3xl p-6">
      <Link href={`/campaigns/${campaignId}`} className="text-sm text-zinc-500 hover:text-zinc-300">
        ← Campanha
      </Link>
      <div className="mb-4 mt-2 flex items-center justify-between">
        <h1 className="text-xl font-semibold">{character.name}</h1>
        <span className="text-xs uppercase text-zinc-500">Visível só para o dono e o Mestre</span>
      </div>

      <CharacterSheetForm character={character} canDelete={isDm} />
    </main>
  );
}

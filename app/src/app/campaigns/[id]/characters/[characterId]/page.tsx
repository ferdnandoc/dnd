import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { CharacterSheet } from '@/components/character/CharacterSheet';
import { ChatPanel } from '@/components/chat/ChatPanel';
import type { ChatMember } from '@/lib/chat';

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
  // The sheet must also belong to the campaign in the URL, otherwise rolls and
  // chat would target a different campaign than the sheet's own.
  const { data: character } = await supabase.from('characters').select('*').eq('id', characterId).single();
  if (!character || character.campaign_id !== campaignId) notFound();

  const { data: membership } = await supabase
    .from('campaign_members')
    .select('role')
    .eq('campaign_id', campaignId)
    .eq('user_id', user.id)
    .single();
  const isDm = membership?.role === 'dm';

  const { data: memberRows } = await supabase
    .from('campaign_members')
    .select('user_id, profiles(display_name)')
    .eq('campaign_id', campaignId)
    .eq('role', 'player');
  const playerOptions = (memberRows ?? []).map((m) => {
    const profile = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles;
    return { user_id: m.user_id, display_name: profile?.display_name ?? 'Player' };
  });

  const { data: chatRows } = await supabase
    .from('campaign_members')
    .select('user_id, role, profiles(display_name)')
    .eq('campaign_id', campaignId);
  const chatMembers: ChatMember[] = (chatRows ?? []).map((m) => {
    const profile = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles;
    return {
      user_id: m.user_id,
      display_name: profile?.display_name ?? 'Player',
      role: m.role === 'dm' ? 'dm' : 'player',
    };
  });

  return (
    <main className="mx-auto max-w-3xl p-6 lg:mr-80">
      <Link href={`/campaigns/${campaignId}`} className="text-sm text-zinc-500 hover:text-zinc-300">
        ← Campaign
      </Link>
      <div className="mb-4 mt-2 flex items-center justify-between">
        <h1 className="text-xl font-semibold">{character.name}</h1>
        <span className="text-xs uppercase text-zinc-500">Visible only to the owner and the DM</span>
      </div>

      <CharacterSheet
        character={character}
        campaignId={campaignId}
        userId={user.id}
        canDelete={isDm}
        isDm={isDm}
        players={playerOptions}
      />
      <ChatPanel campaignId={campaignId} userId={user.id} isDm={isDm} members={chatMembers} />
    </main>
  );
}

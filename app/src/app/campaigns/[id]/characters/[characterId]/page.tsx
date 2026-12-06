import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { CharacterSheet } from '@/components/character/CharacterSheet';
import { ChatPanel } from '@/components/chat/ChatPanel';
import type { ChatMember } from '@/lib/chat';
import { loadCharacterPickLists } from '@/lib/characterPickLists';
import { CopyToCampaign } from '@/components/character/CopyToCampaign';
import { copyTargets, type CampaignOption } from '@/lib/characterCopy';

export default async function CharacterPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; characterId: string }>;
  searchParams: Promise<{ edit?: string }>;
}) {
  const { id: campaignId, characterId } = await params;
  const { edit } = await searchParams;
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

  const lists = await loadCharacterPickLists(supabase, campaignId, isDm);

  // Only the owner can copy a sheet away, into another campaign they belong to.
  let copyOptions: CampaignOption[] = [];
  if (character.owner_user_id === user.id) {
    const { data: mine } = await supabase.from('campaign_members').select('campaigns(id, name)').eq('user_id', user.id);
    const all = (mine ?? [])
      .map((m) => (Array.isArray(m.campaigns) ? m.campaigns[0] : m.campaigns))
      .filter((c): c is CampaignOption => !!c);
    copyOptions = copyTargets(all, campaignId);
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-6 pb-24 sm:px-6 lg:mr-80 lg:pb-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <Link href={`/campaigns/${campaignId}`} className="inline-flex min-h-11 items-center text-aux text-mist hover:text-bone">
          Back to campaign
        </Link>
        <Link
          href={`/campaigns/${campaignId}/characters/${characterId}/print`}
          className="inline-flex min-h-11 items-center text-aux text-mist hover:text-bone"
        >
          Print sheet
        </Link>
      </div>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="min-w-0 break-words text-title">{character.name}</h1>
        <span className="text-aux text-mist">Only the owner and the game master can see this sheet</span>
      </div>

      <CharacterSheet
        character={character}
        campaignId={campaignId}
        userId={user.id}
        canDelete={isDm}
        isDm={isDm}
        players={playerOptions}
        lists={lists}
        startInEdit={edit === '1'}
      />
      {character.owner_user_id === user.id && <CopyToCampaign characterId={characterId} targets={copyOptions} />}
      <ChatPanel campaignId={campaignId} userId={user.id} isDm={isDm} members={chatMembers} />
    </main>
  );
}

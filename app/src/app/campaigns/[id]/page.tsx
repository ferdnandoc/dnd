import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { ChatPanel } from '@/components/chat/ChatPanel';
import type { ChatMember } from '@/lib/chat';
import { MapUploadForm } from '@/components/MapUploadForm';
import { DeleteMapButton } from '@/components/DeleteMapButton';
import { CreateCharacterForm } from '@/components/CreateCharacterForm';

export default async function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: campaign } = await supabase.from('campaigns').select('*').eq('id', id).single();
  if (!campaign) notFound();

  const { data: membership } = await supabase
    .from('campaign_members')
    .select('role')
    .eq('campaign_id', id)
    .eq('user_id', user.id)
    .single();
  const isDm = membership?.role === 'dm';

  const { data: maps } = await supabase
    .from('maps')
    .select('*')
    .eq('campaign_id', id)
    .order('created_at', { ascending: false });

  // RLS already scopes this to characters the current user may see (their
  // own, or all of them if they're the DM) - no extra filtering needed here.
  const { data: characters } = await supabase
    .from('characters')
    .select('id, name, race, class, level, owner_user_id, profiles!characters_owner_user_id_fkey(display_name)')
    .eq('campaign_id', id)
    .order('created_at', { ascending: true });

  const { data: memberRows } = await supabase
    .from('campaign_members')
    .select('user_id, profiles(display_name)')
    .eq('campaign_id', id)
    .eq('role', 'player');
  const playerOptions = (memberRows ?? []).map((m) => {
    const profile = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles;
    return { user_id: m.user_id, display_name: profile?.display_name ?? 'Player' };
  });

  const { data: chatRows } = await supabase
    .from('campaign_members')
    .select('user_id, role, profiles(display_name)')
    .eq('campaign_id', id);
  const chatMembers: ChatMember[] = (chatRows ?? []).map((m) => {
    const profile = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles;
    return {
      user_id: m.user_id,
      display_name: profile?.display_name ?? 'Player',
      role: m.role === 'dm' ? 'dm' : 'player',
    };
  });

  return (
    <main className="mx-auto max-w-2xl p-6 lg:mr-80">
      <Link href="/campaigns" className="text-sm text-zinc-400 hover:text-zinc-300">
        ← Campaigns
      </Link>
      <div className="mb-1 mt-2 flex items-center justify-between">
        <h1 className="text-xl font-semibold">{campaign.name}</h1>
        <span className="text-xs uppercase text-zinc-400">{isDm ? 'DM' : 'Player'}</span>
      </div>
      {isDm && (
        <p className="mb-6 text-xs text-zinc-400">
          Invite code: <code className="rounded bg-zinc-900 px-1 py-0.5">{campaign.id}</code>
        </p>
      )}

      <h2 className="mb-2 mt-6 text-sm font-medium text-zinc-300">Maps</h2>
      <ul className="mb-6 divide-y divide-zinc-800 rounded-md border border-zinc-800">
        {maps?.length ? (
          maps.map((map) => (
            <li key={map.id} className="flex items-center">
              <Link
                href={`/campaigns/${id}/maps/${map.id}`}
                className="flex flex-1 items-center justify-between px-4 py-3 hover:bg-zinc-900"
              >
                <span>{map.name}</span>
                <span className="text-xs text-zinc-400">
                  {map.grid_cols}×{map.grid_rows}
                </span>
              </Link>
              {isDm && (
                <div className="pr-3">
                  <DeleteMapButton mapId={map.id} mapName={map.name} imagePath={map.image_path} />
                </div>
              )}
            </li>
          ))
        ) : (
          <li className="px-4 py-6 text-center text-sm text-zinc-400">No maps yet.</li>
        )}
      </ul>

      {isDm && <MapUploadForm campaignId={id} userId={user.id} />}

      <h2 className="mb-2 mt-8 text-sm font-medium text-zinc-300">
        Character sheets
        <span className="ml-2 font-normal normal-case text-zinc-400">
          — only the owner and the DM can see each sheet
        </span>
      </h2>
      <ul className="mb-4 divide-y divide-zinc-800 rounded-md border border-zinc-800">
        {characters?.length ? (
          characters.map((character) => {
            const owner = Array.isArray(character.profiles) ? character.profiles[0] : character.profiles;
            return (
              <li key={character.id}>
                <Link
                  href={`/campaigns/${id}/characters/${character.id}`}
                  className="flex items-center justify-between px-4 py-3 hover:bg-zinc-900"
                >
                  <span>
                    {character.name}
                    {character.race || character.class ? (
                      <span className="ml-2 text-xs text-zinc-400">
                        {[character.race, character.class].filter(Boolean).join(' ')} · level {character.level}
                      </span>
                    ) : null}
                  </span>
                  {isDm && (
                    <span className="text-xs text-zinc-400">{owner ? owner.display_name : 'no owner'}</span>
                  )}
                </Link>
              </li>
            );
          })
        ) : (
          <li className="px-4 py-6 text-center text-sm text-zinc-400">
            {isDm ? 'No character sheets yet.' : 'You don’t have a character sheet in this campaign yet.'}
          </li>
        )}
      </ul>

      <CreateCharacterForm campaignId={id} userId={user.id} isDm={isDm} players={playerOptions} />
      <ChatPanel campaignId={id} userId={user.id} isDm={isDm} members={chatMembers} />
    </main>
  );
}

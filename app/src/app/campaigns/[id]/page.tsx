import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { ChatPanel } from '@/components/chat/ChatPanel';
import type { ChatMember } from '@/lib/chat';
import { MapUploadForm } from '@/components/MapUploadForm';
import { DeleteMapButton } from '@/components/DeleteMapButton';
import { CreateCharacterForm } from '@/components/CreateCharacterForm';
import { InvitePlayers } from '@/components/InvitePlayers';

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

  const { data: me } = await supabase.from('profiles').select('is_site_admin').eq('id', user.id).single();
  const isAdmin = !!me?.is_site_admin;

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
    <main className="mx-auto max-w-2xl px-4 py-6 pb-24 sm:px-6 lg:mr-80 lg:pb-6">
      <Link href="/campaigns" className="inline-flex min-h-11 items-center text-aux text-mist hover:text-bone">
        Back to campaigns
      </Link>
      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="min-w-0 break-words text-title">{campaign.name}</h1>
        <span className="text-aux text-mist">{isDm ? 'Game master' : 'Player'}</span>
      </div>
      {isDm && <InvitePlayers campaignId={id} campaignName={campaign.name} isAdmin={isAdmin} />}

      <h2 className="mb-2 text-section">Maps</h2>
      <ul className="mb-6 divide-y divide-line rounded-md border border-line bg-slate">
        {maps?.length ? (
          maps.map((map) => (
            <li key={map.id} className="flex items-center">
              <Link
                href={`/campaigns/${id}/maps/${map.id}`}
                className="flex flex-1 items-center justify-between px-4 py-3 hover:bg-slate-hover"
              >
                <span>{map.name}</span>
                <span className="text-aux text-mist">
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
          <li className="px-4 py-6 text-center text-aux text-mist">No maps yet.</li>
        )}
      </ul>

      {isDm && <MapUploadForm campaignId={id} userId={user.id} />}

      <h2 className="mb-1 mt-10 text-section">Players ({playerOptions.length})</h2>
      <ul className="mb-8 divide-y divide-line rounded-md border border-line bg-slate" data-testid="player-list">
        {playerOptions.length ? (
          playerOptions.map((p) => (
            <li key={p.user_id} className="px-4 py-3 text-body">
              {p.display_name}
            </li>
          ))
        ) : (
          <li className="px-4 py-6 text-center text-aux text-mist">No players yet. Share the invite code.</li>
        )}
      </ul>

      <h2 className="mb-1 mt-10 text-section">Character sheets</h2>
      <p className="mb-2 text-aux text-mist">Only the owner and the game master can see each sheet.</p>
      <ul className="mb-4 divide-y divide-line rounded-md border border-line bg-slate">
        {characters?.length ? (
          characters.map((character) => {
            const owner = Array.isArray(character.profiles) ? character.profiles[0] : character.profiles;
            return (
              <li key={character.id}>
                <Link
                  href={`/campaigns/${id}/characters/${character.id}`}
                  className="flex items-center justify-between px-4 py-3 hover:bg-slate-hover"
                >
                  <span>
                    {character.name}
                    {character.race || character.class ? (
                      <span className="ml-2 text-aux text-mist">
                        {[character.race, character.class].filter(Boolean).join(' ')} · level {character.level}
                      </span>
                    ) : null}
                  </span>
                  {isDm && (
                    <span className="text-aux text-mist">{owner ? owner.display_name : 'no owner'}</span>
                  )}
                </Link>
              </li>
            );
          })
        ) : (
          <li className="px-4 py-6 text-center text-aux text-mist">
            {isDm ? 'No character sheets yet.' : 'You don’t have a character sheet in this campaign yet.'}
          </li>
        )}
      </ul>

      <CreateCharacterForm campaignId={id} userId={user.id} isDm={isDm} players={playerOptions} />
      <ChatPanel campaignId={id} userId={user.id} isDm={isDm} members={chatMembers} />
    </main>
  );
}

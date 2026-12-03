import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { ChatPanel } from '@/components/chat/ChatPanel';
import type { ChatMember } from '@/lib/chat';
import { MapUploadForm } from '@/components/MapUploadForm';
import { DeleteMapButton } from '@/components/DeleteMapButton';
import { loadCharacterPickLists } from '@/lib/characterPickLists';
import { CreateCharacterForm } from '@/components/CreateCharacterForm';
import { InvitePlayers } from '@/components/InvitePlayers';
import { AnchorButton } from '@/components/ui/AnchorButton';
import { FirstSessionChecklist } from '@/components/FirstSessionChecklist';
import { deriveFirstSession } from '@/lib/firstSession';
import { DeleteCampaign } from '@/components/DeleteCampaign';
import { TokenMark } from '@/components/brand/TokenMark';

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

  const { data: me } = await supabase.from('profiles').select('is_site_admin, username_set').eq('id', user.id).single();
  const isAdmin = !!me?.is_site_admin;

  const { data: maps } = await supabase
    .from('maps')
    .select('*')
    .eq('campaign_id', id)
    .order('created_at', { ascending: false });

  const lists = await loadCharacterPickLists(supabase, id, isDm);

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

  // Game master only: counts for the "Next step" rail (RLS already lets the DM read all of this).
  let firstSession = null;
  if (isDm) {
    const latestMap = maps?.[0] ?? null;
    const [invitesRes, tokensRes, encounterRes] = await Promise.all([
      isAdmin && user.email
        ? supabase.from('site_invites').select('email', { count: 'exact', head: true }).neq('email', user.email.toLowerCase())
        : Promise.resolve(null),
      latestMap
        ? supabase.from('tokens').select('id', { count: 'exact', head: true }).eq('map_id', latestMap.id)
        : Promise.resolve(null),
      latestMap
        ? supabase.from('encounters').select('id, round').eq('map_id', latestMap.id).eq('status', 'active').limit(1)
        : Promise.resolve(null),
    ]);
    const activeEncounter = encounterRes?.data?.[0] ?? null;
    let combatants = 0;
    if (activeEncounter) {
      const { count } = await supabase
        .from('encounter_combatants')
        .select('id', { count: 'exact', head: true })
        .eq('encounter_id', activeEncounter.id);
      combatants = count ?? 0;
    }
    const revealed = latestMap && Array.isArray(latestMap.fog_revealed_cells) ? latestMap.fog_revealed_cells.length : 0;
    firstSession = deriveFirstSession(id, {
      usernameSet: !!me?.username_set,
      invitedOthers: invitesRes ? (invitesRes.count ?? 0) : null,
      players: playerOptions.length,
      maps: maps?.length ?? 0,
      map: latestMap
        ? {
            id: latestMap.id,
            gridCellSizePx: latestMap.grid_cell_size_px,
            gridOffsetXPx: latestMap.grid_offset_x_px,
            gridOffsetYPx: latestMap.grid_offset_y_px,
            fogEnabled: latestMap.fog_enabled,
            revealedCells: revealed,
            tokens: tokensRes?.count ?? 0,
            installed: latestMap.image_bucket === 'adventure-assets',
          }
        : null,
      ownedCharacters: (characters ?? []).filter((c) => c.owner_user_id).length,
      unownedCharacters: (characters ?? []).filter((c) => !c.owner_user_id).length,
      encounter: activeEncounter ? { round: activeEncounter.round, combatants } : null,
    });
  }

  return (
    <>
    <div aria-hidden className="table-band" />
    <main className="mx-auto max-w-2xl px-4 py-6 pb-24 sm:px-6 lg:mr-80 lg:pb-6">
      <Link href="/campaigns" className="inline-flex min-h-11 items-center text-aux text-mist hover:text-bone">
        Back to campaigns
      </Link>
      <div className="mb-8 mt-4 flex items-center gap-4">
        <TokenMark name={campaign.name} size="lg" />
        <div className="min-w-0">
          <h1 className="break-words text-display">{campaign.name}</h1>
          <span className="text-aux text-mist">{isDm ? 'Game master' : 'Player'}</span>
        </div>
      </div>
      {firstSession && <FirstSessionChecklist campaignId={id} session={firstSession} />}
      {isDm && <InvitePlayers campaignId={id} campaignName={campaign.name} isAdmin={isAdmin} />}

      <Link href={`/campaigns/${id}/journal`} className="mb-6 inline-flex min-h-11 items-center font-semibold text-teal underline underline-offset-2 hover:text-teal-hover">
        Journal: handouts{isDm ? ', session notes and rollable tables' : ''}
      </Link>

      <h2 className="section-rule mb-2 text-section">Maps</h2>
      <ul className="mb-6 divide-y divide-line panel">
        {maps?.length ? (
          maps.map((map) => (
            <li key={map.id} className="flex flex-wrap items-center">
              <Link
                href={`/campaigns/${id}/maps/${map.id}`}
                className="row-link flex min-w-[12rem] flex-1 items-center justify-between px-4 py-3 hover:bg-slate-hover"
              >
                <span>{map.name}</span>
                <span className="flex items-center gap-3 text-aux text-mist">
                  {!map.visible_to_players && <span className="text-ember">Hidden</span>}
                  <span>
                    {map.grid_cols}×{map.grid_rows}
                  </span>
                </span>
              </Link>
              {isDm && (
                <div className="px-3 py-1">
                  <DeleteMapButton mapId={map.id} mapName={map.name} imagePath={map.image_path} imageBucket={map.image_bucket} />
                </div>
              )}
            </li>
          ))
        ) : (
          <li className="px-4 py-6 text-center text-aux text-mist">
            {isDm ? (
              <>
                <p className="mb-3">No maps yet. Upload an image of your scene below.</p>
                <AnchorButton href="#add-map">Upload a map</AnchorButton>
              </>
            ) : (
              'No maps yet. Your game master will add one.'
            )}
          </li>
        )}
      </ul>

      {isDm && (
        <p className="mb-3 text-aux text-mist">
          Have a ready-made adventure file?{' '}
          <Link href={`/campaigns/${id}/adventures/install`} className="font-semibold text-teal underline underline-offset-2 hover:text-teal-hover">
            Install an adventure
          </Link>
        </p>
      )}
      {isDm && <MapUploadForm campaignId={id} userId={user.id} />}

      <h2 className="section-rule mb-2 mt-10 text-section">Players ({playerOptions.length})</h2>
      <ul className="mb-8 divide-y divide-line panel" data-testid="player-list">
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

      <h2 className="section-rule mb-1 mt-10 text-section">Character sheets</h2>
      <p className="mb-2 text-aux text-mist">Only the owner and the game master can see each sheet.</p>
      <ul className="mb-4 divide-y divide-line panel">
        {characters?.length ? (
          characters.map((character) => {
            const owner = Array.isArray(character.profiles) ? character.profiles[0] : character.profiles;
            return (
              <li key={character.id}>
                <Link
                  href={`/campaigns/${id}/characters/${character.id}`}
                  className="row-link flex items-center justify-between px-4 py-3 hover:bg-slate-hover"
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
            {isDm ? (
              <>
                <p className="mb-3">No character sheets yet. Create one for each player.</p>
                <AnchorButton href="#create-character">Create character</AnchorButton>
              </>
            ) : (
              'You don’t have a character sheet yet. Ask your game master, or create yours below.'
            )}
          </li>
        )}
      </ul>

      <CreateCharacterForm campaignId={id} userId={user.id} isDm={isDm} players={playerOptions} lists={lists} />
      <ChatPanel campaignId={id} userId={user.id} isDm={isDm} members={chatMembers} />
      {isDm && <DeleteCampaign campaignId={id} campaignName={campaign.name} />}
    </main>
    </>
  );
}

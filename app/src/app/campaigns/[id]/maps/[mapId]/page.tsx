import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { MapPageShell } from '@/components/vtt/MapPageShell';
import type { ChatMember } from '@/lib/chat';
import { MapTable } from '@/components/vtt/MapTable';
import { MapStrip } from '@/components/vtt/MapStrip';
import type { MapRow, TokenRow } from '@/lib/types';
import { fetchBooks } from '@/lib/adventures/bookQuery';
import { parseSceneGm, parseTokenNotes } from '@/lib/adventures/sceneGm';
import type { BookPanelData } from '@/components/vtt/book/types';

export default async function MapPage({
  params,
}: {
  params: Promise<{ id: string; mapId: string }>;
}) {
  const { id: campaignId, mapId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: mapData } = await supabase.from('maps').select('*').eq('id', mapId).single();
  if (!mapData) notFound();
  // Narrowed from the DB's generic Json/string columns: fog_revealed_cells always
  // defaults to '[]' (never null) and `kind`/`role` are DB-constrained enums.
  const map = mapData as unknown as MapRow;

  const { data: membership } = await supabase
    .from('campaign_members')
    .select('role')
    .eq('campaign_id', campaignId)
    .eq('user_id', user.id)
    .single();
  const isDm = membership?.role === 'dm';

  const { data: tokensData } = await supabase
    .from('tokens')
    .select('*')
    .eq('map_id', mapId)
    .order('created_at', { ascending: true });
  const tokens = (tokensData ?? []) as unknown as TokenRow[];

  const { data: players } = await supabase
    .from('campaign_members')
    .select('user_id, profiles(display_name)')
    .eq('campaign_id', campaignId)
    .eq('role', 'player');

  const playerOptions = (players ?? []).map((p) => {
    const profile = Array.isArray(p.profiles) ? p.profiles[0] : p.profiles;
    return { user_id: p.user_id, display_name: profile?.display_name ?? 'Player' };
  });

  const { data: me } = isDm
    ? await supabase.from('profiles').select('is_site_admin').eq('id', user.id).single()
    : { data: null };
  const isAdmin = !!me?.is_site_admin;

  const { data: monsterOptions } = isDm
    ? await supabase.from('compendium_monsters').select('slug, name, size').order('name')
    : { data: null };

  const { data: characterRows } = isDm
    ? await supabase
        .from('characters')
        .select('id, name, owner_user_id')
        .eq('campaign_id', campaignId)
        .order('name')
    : { data: null };
  // A character without an owner maps to '' (the form's "No owner" choice).
  const characterOptions = (characterRows ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    owner_user_id: c.owner_user_id ?? '',
  }));

  // Sheets for the Sheet tab: id, name and owner only (the sheet itself is read by the tab with the user's own
  // session). RLS lets a player read just their own characters and the game master all of them.
  const { data: sheetRows } = await supabase
    .from('characters')
    .select('id, name, owner_user_id')
    .eq('campaign_id', campaignId)
    .order('name');
  const sheetCharacters = (sheetRows ?? []).map((c) => ({ id: c.id, name: c.name, owner_user_id: c.owner_user_id }));

  // Buckets `maps` and `tokens` are public; images from an installed adventure live in the private
  // bucket and are read through signed URLs made here with the user's own session (1 hour; the map
  // page refreshes them before they expire). A failed signing leaves the URL empty: the board then
  // shows its "could not load" state instead of a broken link.
  const SIGNED_SECONDS = 60 * 60;
  let mapImageUrl: string;
  if (map.image_bucket === 'adventure-assets') {
    const { data: signed } = await supabase.storage.from('adventure-assets').createSignedUrl(map.image_path, SIGNED_SECONDS);
    mapImageUrl = signed?.signedUrl ?? '';
  } else {
    mapImageUrl = supabase.storage.from('maps').getPublicUrl(map.image_path).data.publicUrl;
  }
  const tokenImageUrls: Record<string, string> = {};
  const privatePaths = new Set<string>();
  for (const token of tokens) {
    if (!token.image_path || tokenImageUrls[token.image_path]) continue;
    if (token.image_bucket === 'adventure-assets') privatePaths.add(token.image_path);
    else tokenImageUrls[token.image_path] = supabase.storage.from('tokens').getPublicUrl(token.image_path).data.publicUrl;
  }
  if (privatePaths.size > 0) {
    const { data: signed } = await supabase.storage.from('adventure-assets').createSignedUrls([...privatePaths], SIGNED_SECONDS);
    for (const row of signed ?? []) if (row.path && row.signedUrl) tokenImageUrls[row.path] = row.signedUrl;
  }

  // The scene notes, token notes and Book of an installed adventure are for the game master only. A player gets no query here and
  // no prop: the Book tab does not exist for them (the tables are also DM-only in the database).
  let book: BookPanelData | null = null;
  if (isDm) {
    const books = await fetchBooks(supabase, campaignId).catch(() => []);
    const { data: sceneRow } = await supabase
      .from('adventure_objects')
      .select('install_id, source_key, gm_data')
      .eq('campaign_id', campaignId)
      .eq('object_type', 'scene')
      .eq('target_id', mapId)
      .maybeSingle();
    if (books.length > 0 || sceneRow) {
      // The keys of the tokens of a scene start with the key of the scene (a scene has at most 300).
      const { data: tokenRows } = sceneRow
        ? await supabase
            .from('adventure_objects')
            .select('target_id, gm_data')
            .eq('install_id', sceneRow.install_id)
            .eq('object_type', 'token')
            .like('source_key', `${sceneRow.source_key}/%`)
        : { data: null };
      book = {
        books,
        scene: sceneRow
          ? {
              installId: sceneRow.install_id,
              key: sceneRow.source_key,
              gm: parseSceneGm(sceneRow.gm_data),
              tokenNotes: parseTokenNotes(tokenRows ?? []),
            }
          : null,
      };
    }
  }

  // The strip of maps: RLS already hands a player only the maps that are shown and the folders that hold one.
  const [stripMaps, stripFolders, stripCampaign] = await Promise.all([
    supabase.from('maps').select('id, name, folder_id, visible_to_players, created_at').eq('campaign_id', campaignId).order('created_at'),
    supabase.from('map_folders').select('id, name, sort_order, created_at').eq('campaign_id', campaignId).order('sort_order'),
    supabase.from('campaigns').select('active_map_id').eq('id', campaignId).maybeSingle(),
  ]);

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
    <MapPageShell campaignId={campaignId} userId={user.id} isDm={isDm} members={chatMembers} title={map.name}>
      <MapStrip
        campaignId={campaignId}
        isDm={isDm}
        currentMapId={mapId}
        initialMaps={stripMaps.data ?? []}
        initialFolders={stripFolders.data ?? []}
        initialActiveId={stripCampaign.data?.active_map_id ?? null}
      />
      <MapTable
        map={map}
        tokens={tokens}
        isDm={isDm}
        userId={user.id}
        campaignId={campaignId}
        mapImageUrl={mapImageUrl}
        tokenImageUrls={tokenImageUrls}
        book={book}
        sheetCharacters={sheetCharacters}
        dmTools={
          isDm
            ? {
                isAdmin,
                players: playerOptions,
                monsterOptions: monsterOptions ?? [],
                characterOptions,
              }
            : null
        }
      />
    </MapPageShell>
  );
}

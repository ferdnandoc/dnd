import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { ChatPanel } from '@/components/chat/ChatPanel';
import type { ChatMember } from '@/lib/chat';
import { MapTable } from '@/components/vtt/MapTable';
import { TokenCreateForm } from '@/components/TokenCreateForm';
import { MapSettingsForm } from '@/components/MapSettingsForm';
import type { MapRow, TokenRow } from '@/lib/types';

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

  const mapImageUrl = supabase.storage.from('maps').getPublicUrl(map.image_path).data.publicUrl;
  const tokenImageUrls: Record<string, string> = {};
  for (const token of tokens) {
    if (token.image_path && !tokenImageUrls[token.image_path]) {
      tokenImageUrls[token.image_path] = supabase.storage.from('tokens').getPublicUrl(token.image_path).data.publicUrl;
    }
  }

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
    <main className="mx-auto max-w-5xl p-6 lg:mr-80">
      <Link href={`/campaigns/${campaignId}`} className="text-sm text-zinc-500 hover:text-zinc-300">
        ← Campaign
      </Link>
      <h1 className="mb-4 mt-2 text-xl font-semibold">{map.name}</h1>

      <div className="mb-4">
        <MapTable
          map={map}
          tokens={tokens}
          isDm={isDm}
          userId={user.id}
          campaignId={campaignId}
          mapImageUrl={mapImageUrl}
          tokenImageUrls={tokenImageUrls}
        />
      </div>

      {isDm && (
        <div className="space-y-4">
          <MapSettingsForm map={map} />
          <TokenCreateForm
            mapId={mapId}
            campaignId={campaignId}
            userId={user.id}
            players={playerOptions}
            monsterOptions={monsterOptions ?? []}
            characterOptions={characterOptions}
          />
        </div>
      )}
      <ChatPanel campaignId={campaignId} userId={user.id} isDm={isDm} members={chatMembers} />
    </main>
  );
}

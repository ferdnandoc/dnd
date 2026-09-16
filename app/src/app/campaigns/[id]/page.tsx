import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { MapUploadForm } from '@/components/MapUploadForm';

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

  return (
    <main className="mx-auto max-w-2xl p-6">
      <Link href="/campaigns" className="text-sm text-zinc-500 hover:text-zinc-300">
        ← Campanhas
      </Link>
      <div className="mb-1 mt-2 flex items-center justify-between">
        <h1 className="text-xl font-semibold">{campaign.name}</h1>
        <span className="text-xs uppercase text-zinc-500">{isDm ? 'Mestre' : 'Jogador'}</span>
      </div>
      {isDm && (
        <p className="mb-6 text-xs text-zinc-500">
          Código de convite: <code className="rounded bg-zinc-900 px-1 py-0.5">{campaign.id}</code>
        </p>
      )}

      <h2 className="mb-2 mt-6 text-sm font-medium text-zinc-300">Mapas</h2>
      <ul className="mb-6 divide-y divide-zinc-800 rounded-md border border-zinc-800">
        {maps?.length ? (
          maps.map((map) => (
            <li key={map.id}>
              <Link
                href={`/campaigns/${id}/maps/${map.id}`}
                className="flex items-center justify-between px-4 py-3 hover:bg-zinc-900"
              >
                <span>{map.name}</span>
                <span className="text-xs text-zinc-500">
                  {map.grid_cols}×{map.grid_rows}
                </span>
              </Link>
            </li>
          ))
        ) : (
          <li className="px-4 py-6 text-center text-sm text-zinc-500">Nenhum mapa ainda.</li>
        )}
      </ul>

      {isDm && <MapUploadForm campaignId={id} userId={user.id} />}
    </main>
  );
}

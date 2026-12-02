import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { CharacterCreator } from '@/components/creator/CharacterCreator';

export default async function NewCharacterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: campaign } = await supabase.from('campaigns').select('id, name').eq('id', id).single();
  if (!campaign) notFound();

  const { data: membership } = await supabase
    .from('campaign_members')
    .select('role')
    .eq('campaign_id', id)
    .eq('user_id', user.id)
    .single();
  if (!membership) notFound();
  const isDm = membership.role === 'dm';

  const { data: memberRows } = await supabase
    .from('campaign_members')
    .select('user_id, profiles(display_name)')
    .eq('campaign_id', id)
    .eq('role', 'player');
  const players = (memberRows ?? []).map((m) => {
    const profile = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles;
    return { user_id: m.user_id, display_name: profile?.display_name ?? 'Player' };
  });

  return (
    <main className="mx-auto max-w-5xl space-y-4 p-4">
      <Link href={`/campaigns/${id}`} className="inline-flex min-h-11 items-center text-aux text-teal hover:text-teal-hover">
        Back to {campaign.name}
      </Link>
      <h1 className="text-title">New character</h1>
      <CharacterCreator campaignId={id} userId={user.id} isDm={isDm} players={players} />
    </main>
  );
}

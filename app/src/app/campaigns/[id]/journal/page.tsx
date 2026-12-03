import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { JournalClient } from '@/components/journal/JournalClient';
import { parseEntries } from '@/lib/rollTable';

export default async function JournalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: campaign } = await supabase.from('campaigns').select('id, name').eq('id', id).single();
  if (!campaign) notFound();
  const { data: membership } = await supabase.from('campaign_members').select('role').eq('campaign_id', id).eq('user_id', user.id).single();
  if (!membership) notFound();
  const isDm = membership.role === 'dm';

  // RLS decides what comes back: the DM gets everything, players only the handouts being shown.
  const { data: entries } = await supabase.from('campaign_journal').select('*').eq('campaign_id', id).order('created_at', { ascending: false });
  const { data: tables } = isDm
    ? await supabase.from('campaign_roll_tables').select('*').eq('campaign_id', id).order('name')
    : { data: [] };

  return (
    <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
      <Link href={`/campaigns/${id}`} className="inline-flex min-h-11 items-center text-aux text-mist hover:text-bone">
        Back to {campaign.name}
      </Link>
      <h1 className="mb-4 mt-2 text-display">Journal</h1>
      <JournalClient
        campaignId={id}
        userId={user.id}
        isDm={isDm}
        initialEntries={entries ?? []}
        initialTables={(tables ?? []).map((t) => ({ id: t.id, name: t.name, entries: parseEntries(t.entries) }))}
      />
    </main>
  );
}

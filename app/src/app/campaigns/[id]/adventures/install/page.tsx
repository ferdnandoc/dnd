import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { AdventureInstaller } from '@/components/AdventureInstaller';
import { LIBRARY_LIST_COLUMNS, type LibraryEntry } from '@/lib/adventures/library';

export const metadata = { title: 'Install an adventure' };

export default async function InstallAdventurePage({ params }: { params: Promise<{ id: string }> }) {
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
  // Only the game master installs; anyone else is sent back to the campaign.
  if (membership?.role !== 'dm') redirect(`/campaigns/${id}`);

  // The library (every game master reads it) and what this campaign already has from it.
  const [{ data: library }, { data: installs }, { data: me }] = await Promise.all([
    supabase.from('adventure_library').select(LIBRARY_LIST_COLUMNS).order('title'),
    supabase.from('adventure_installs').select('adventure_slug, version').eq('campaign_id', id),
    supabase.from('profiles').select('is_site_admin').eq('id', user.id).single(),
  ]);

  return (
    <>
      <div aria-hidden className="table-band" />
      <main className="mx-auto max-w-3xl px-4 py-6 pb-24 sm:px-6">
        <Link href={`/campaigns/${id}`} className="inline-flex min-h-11 items-center text-aux text-mist hover:text-bone">
          Back to {campaign.name}
        </Link>
        <h1 className="mb-2 mt-4 text-display">Install an adventure</h1>
        <p className="mb-8 max-w-measure text-body text-mist">
          Pick an adventure from the library, or upload a file from your converter. You will see the scenes, monsters and Book it
          contains before anything is created. Installing into a campaign that is already running is safe: it only adds what is new
          and never changes what you have.
        </p>
        <AdventureInstaller
          campaignId={id}
          library={(library ?? []) as unknown as LibraryEntry[]}
          installed={installs ?? []}
          isSiteAdmin={!!me?.is_site_admin}
        />
      </main>
    </>
  );
}

import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { CompendiumExplorer } from '@/components/compendium/CompendiumExplorer';

export default async function CompendiumPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const { data: profile } = await supabase.from('profiles').select('is_site_admin').eq('id', user.id).single();
  // A game master runs at least one campaign. Only they (and the admin) get the bestiary and the other DM-only kinds.
  const { data: dmRows } = await supabase
    .from('campaign_members')
    .select('campaign_id')
    .eq('user_id', user.id)
    .eq('role', 'dm')
    .limit(1);
  const isAdmin = !!profile?.is_site_admin;
  const isDm = isAdmin || (dmRows?.length ?? 0) > 0;

  return (
    <main className="mx-auto max-w-7xl p-4 sm:p-6">
      <Link href="/campaigns" className="text-sm text-zinc-400 hover:text-zinc-300">
        ← Campaigns
      </Link>
      <h1 className="mb-1 mt-2 text-xl font-semibold">Compendium</h1>
      <p className="mb-6 text-xs text-zinc-400">
        Rules, creatures, spells, items, and character options available to the whole table (SRD 5.2 plus whatever the admin imports).
      </p>
      <CompendiumExplorer isAdmin={isAdmin} isDm={isDm} />
    </main>
  );
}

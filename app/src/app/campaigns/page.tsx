import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { CreateCampaignForm } from '@/components/CreateCampaignForm';
import { JoinCampaignForm } from '@/components/JoinCampaignForm';
import { SignOutButton } from '@/components/SignOutButton';

export default async function CampaignsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  const { data: memberships } = await supabase
    .from('campaign_members')
    .select('role, campaigns(id, name, dm_user_id, created_at)')
    .eq('user_id', user.id);

  const { data: profile } = await supabase.from('profiles').select('is_site_admin').eq('id', user.id).single();

  return (
    <main className="mx-auto max-w-2xl p-6">
      <div className="mb-8 flex items-center justify-between">
        <h1 className="text-xl font-semibold">Suas campanhas</h1>
        <div className="flex items-center gap-4">
          <Link href="/compendium" className="text-sm text-zinc-400 hover:text-zinc-100">
            Compêndio
          </Link>
          {profile?.is_site_admin && (
            <Link href="/admin" className="text-sm text-zinc-400 hover:text-zinc-100">
              Admin
            </Link>
          )}
          <SignOutButton />
        </div>
      </div>

      <ul className="mb-8 divide-y divide-zinc-800 rounded-md border border-zinc-800">
        {memberships?.length ? (
          memberships.map((m) => {
            const campaign = Array.isArray(m.campaigns) ? m.campaigns[0] : m.campaigns;
            if (!campaign) return null;
            return (
              <li key={campaign.id}>
                <Link
                  href={`/campaigns/${campaign.id}`}
                  className="flex items-center justify-between px-4 py-3 hover:bg-zinc-900"
                >
                  <span>{campaign.name}</span>
                  <span className="text-xs uppercase text-zinc-500">
                    {m.role === 'dm' ? 'Mestre' : 'Jogador'}
                  </span>
                </Link>
              </li>
            );
          })
        ) : (
          <li className="px-4 py-6 text-center text-sm text-zinc-500">
            Nenhuma campanha ainda. Crie uma ou entre com um código.
          </li>
        )}
      </ul>

      <div className="space-y-4">
        <CreateCampaignForm userId={user.id} />
        <JoinCampaignForm userId={user.id} />
      </div>
    </main>
  );
}

import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { CreateCampaignForm } from '@/components/CreateCampaignForm';
import { JoinCampaignForm } from '@/components/JoinCampaignForm';
import { SignOutButton } from '@/components/SignOutButton';
import { Notice } from '@/components/ui/Notice';
import { campaignDeletedNotice } from '@/lib/campaignDelete';
import { TokenMark } from '@/components/brand/TokenMark';
import { Wordmark } from '@/components/brand/Wordmark';

const navLink = 'inline-flex min-h-11 items-center rounded-md px-2 text-aux text-mist hover:text-bone';

export default async function CampaignsPage({
  searchParams,
}: {
  searchParams: Promise<{ deleted?: string | string[] }>;
}) {
  const { deleted } = await searchParams;
  const deletedName = Array.isArray(deleted) ? deleted[0] : deleted;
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

  const isAdmin = !!profile?.is_site_admin;
  const hasCampaigns = !!memberships?.length;

  return (
    <>
    <div aria-hidden className="table-band" />
    <main className="mx-auto max-w-2xl px-4 py-6 sm:px-6">
      <header className="mb-10 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <Wordmark className="text-bone" />
        <nav aria-label="Account and tools" className="-mx-2 flex w-full flex-wrap items-center gap-x-1 sm:mx-0 sm:w-auto">
          <Link href="/characters" className={navLink}>
            My characters
          </Link>
          <Link href="/compendium" className={navLink}>
            Compendium
          </Link>
          {isAdmin && (
            <>
              <Link href="/admin/invites" className={navLink}>
                Invites
              </Link>
              <Link href="/admin" className={navLink}>
                Admin
              </Link>
            </>
          )}
          <Link href="/profile" className={navLink}>
            Profile
          </Link>
          <SignOutButton />
        </nav>
        <h1 className="mt-6 w-full text-display">Your campaigns</h1>
      </header>

      {deletedName !== undefined && (
        <Notice tone="success" className="mb-6">
          {campaignDeletedNotice(deletedName)}
        </Notice>
      )}

      {hasCampaigns && (
        <ul className="mb-10 divide-y divide-line overflow-hidden panel">
          {memberships.map((m) => {
            const campaign = Array.isArray(m.campaigns) ? m.campaigns[0] : m.campaigns;
            if (!campaign) return null;
            return (
              <li key={campaign.id}>
                <Link
                  href={`/campaigns/${campaign.id}`}
                  className="row-link flex min-h-16 items-center gap-4 px-4 py-3 hover:bg-slate-hover"
                >
                  <TokenMark name={campaign.name} />
                  <span className="min-w-0 flex-1 break-words font-display text-section">{campaign.name}</span>
                  <span className="shrink-0 text-aux text-mist">{m.role === 'dm' ? 'Game master' : 'Player'}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {isAdmin && (
        <section
          aria-labelledby="create-heading"
          className={hasCampaigns ? 'mb-10' : 'mb-10 panel p-5'}
        >
          <h2 id="create-heading" className={hasCampaigns ? 'mb-3 text-section' : 'mb-1 text-section'}>
            {hasCampaigns ? 'New campaign' : 'Create your first campaign'}
          </h2>
          {!hasCampaigns && (
            <p className="mb-4 max-w-measure text-body text-mist">
              Name it and you land on its page, where you invite your players.
            </p>
          )}
          <CreateCampaignForm userId={user.id} />
        </section>
      )}

      <section aria-labelledby="join-heading">
        <h2 id="join-heading" className={isAdmin || hasCampaigns ? 'mb-1 text-aux font-semibold text-mist' : 'mb-1 text-section'}>
          {isAdmin || hasCampaigns ? 'Join with a code' : 'Join your first campaign'}
        </h2>
        {!hasCampaigns && !isAdmin && (
          <p className="mb-4 max-w-measure text-body text-mist">
            Ask your game master for the invite code, then paste it here.
          </p>
        )}
        {(isAdmin || hasCampaigns) && (
          <p className="mb-3 max-w-measure text-aux text-mist">Got an invite code from another game master? Paste it here.</p>
        )}
        <JoinCampaignForm userId={user.id} />
        {!isAdmin && (
          <p className="mt-6 max-w-measure text-aux text-mist">
            Only the site owner can create campaigns. Players join with a code.
          </p>
        )}
      </section>
    </main>
    </>
  );
}

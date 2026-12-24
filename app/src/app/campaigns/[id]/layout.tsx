import { SoundtrackProvider } from '@/components/soundtrack/SoundtrackProvider';
import { createClient } from '@/lib/supabase/server';

/** Shared by every page of a campaign: the soundtrack goes on while people move between them. */
export default async function CampaignLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: membership } = user
    ? await supabase.from('campaign_members').select('role').eq('campaign_id', id).eq('user_id', user.id).maybeSingle()
    : { data: null };
  // Who may open each page is decided by the page itself.
  if (!membership) return children;
  const isDm = membership.role === 'dm';
  const { data: me } = isDm && user ? await supabase.from('profiles').select('is_site_admin').eq('id', user.id).single() : { data: null };
  return (
    <SoundtrackProvider key={id} campaignId={id} isDm={isDm} isAdmin={!!me?.is_site_admin}>
      {children}
    </SoundtrackProvider>
  );
}

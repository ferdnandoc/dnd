import { SafetyProvider } from '@/components/safety/SafetyProvider';
import { createClient } from '@/lib/supabase/server';

/** Shared by every page of a campaign: a pause reaches people wherever they are in it. */
export default async function CampaignLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // Who may open each page is decided by the page itself.
  if (!user) return children;
  const [{ data: membership }, { data: safety }] = await Promise.all([
    supabase.from('campaign_members').select('role').eq('campaign_id', id).eq('user_id', user.id).maybeSingle(),
    supabase.from('campaigns').select('safety_lines, safety_veils, safety_paused_at').eq('id', id).maybeSingle(),
  ]);
  if (!membership || !safety) return children;
  return (
    <SafetyProvider key={id} campaignId={id} isDm={membership.role === 'dm'} initial={safety}>
      {children}
    </SafetyProvider>
  );
}

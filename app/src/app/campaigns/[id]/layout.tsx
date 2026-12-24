import { DiceProvider } from '@/components/dice/DiceProvider';
import { FloatingControls } from '@/components/FloatingControls';
import { SafetyProvider } from '@/components/safety/SafetyProvider';
import { SoundtrackProvider } from '@/components/soundtrack/SoundtrackProvider';
import { createClient } from '@/lib/supabase/server';

/** Shared by every page of a campaign: the soundtrack goes on, and a pause reaches people, wherever they are in it. */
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
  const isDm = membership.role === 'dm';
  const { data: me } = isDm ? await supabase.from('profiles').select('is_site_admin').eq('id', user.id).single() : { data: null };
  return (
    <SafetyProvider key={id} campaignId={id} isDm={isDm} initial={safety}>
      <SoundtrackProvider campaignId={id} isDm={isDm} isAdmin={!!me?.is_site_admin}>
        <DiceProvider campaignId={id} userId={user.id}>
          {children}
          <FloatingControls />
        </DiceProvider>
      </SoundtrackProvider>
    </SafetyProvider>
  );
}

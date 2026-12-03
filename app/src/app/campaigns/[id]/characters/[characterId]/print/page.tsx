import { notFound, redirect } from 'next/navigation';
import { PrintView } from '@/components/print/PrintView';
import { buildPrintSheet } from '@/lib/print/sheetPrint';
import { loadCampaignPrintSource } from '@/lib/printLoaders';
import { createClient } from '@/lib/supabase/server';

export default async function CampaignCharacterPrintPage({
  params,
}: {
  params: Promise<{ id: string; characterId: string }>;
}) {
  const { id: campaignId, characterId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Same rule as the sheet page: RLS shows the row only to its owner or the game master, and it
  // must belong to the campaign in the URL.
  const { data: character } = await supabase.from('characters').select('*').eq('id', characterId).maybeSingle();
  if (!character || character.campaign_id !== campaignId) notFound();

  const sheet = buildPrintSheet(await loadCampaignPrintSource(supabase, character));
  return (
    <PrintView
      sheet={sheet}
      backHref={`/campaigns/${campaignId}/characters/${characterId}`}
      backLabel="Back to character sheet"
    />
  );
}

import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { LibraryActions, type CampaignChoice } from '@/components/library/LibraryActions';
import { SheetPaper } from '@/components/print/SheetPaper';
import { buildPrintSheet } from '@/lib/print/sheetPrint';
import { loadLibraryPrintSource } from '@/lib/printLoaders';
import { createClient } from '@/lib/supabase/server';

export default async function LibraryCharacterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // RLS returns only the owner's own rows: any other id is simply not found.
  const { data: row } = await supabase.from('library_characters').select('*').eq('id', id).maybeSingle();
  if (!row) notFound();

  const { data: memberships } = await supabase.from('campaign_members').select('campaigns(id, name)').eq('user_id', user.id);
  const campaigns: CampaignChoice[] = (memberships ?? [])
    .map((m) => (Array.isArray(m.campaigns) ? m.campaigns[0] : m.campaigns))
    .filter((c): c is CampaignChoice => !!c)
    .sort((a, b) => a.name.localeCompare(b.name));

  const sheet = buildPrintSheet(await loadLibraryPrintSource(supabase, row));

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
      <Link href="/characters" className="inline-flex min-h-11 items-center text-aux text-mist hover:text-bone">
        Back to my characters
      </Link>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="break-words text-title">{row.name}</h1>
          <p className="text-aux text-mist">{sheet.subtitle}. Only you can see this character.</p>
        </div>
        <LibraryActions id={row.id} name={row.name} campaigns={campaigns} afterDelete="list" />
      </div>
      <div className="print-root overflow-x-auto pb-6">
        <SheetPaper sheet={sheet} />
      </div>
    </main>
  );
}

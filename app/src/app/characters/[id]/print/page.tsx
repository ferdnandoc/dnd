import { notFound, redirect } from 'next/navigation';
import { PrintView } from '@/components/print/PrintView';
import { buildPrintSheet } from '@/lib/print/sheetPrint';
import { loadLibraryPrintSource } from '@/lib/printLoaders';
import { createClient } from '@/lib/supabase/server';

export default async function LibraryCharacterPrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // RLS returns only the owner's own rows: any other id is simply not found.
  const { data: row } = await supabase.from('library_characters').select('*').eq('id', id).maybeSingle();
  if (!row) notFound();

  const sheet = buildPrintSheet(await loadLibraryPrintSource(supabase, row));
  return <PrintView sheet={sheet} backHref={`/characters/${id}`} backLabel="Back to character" />;
}

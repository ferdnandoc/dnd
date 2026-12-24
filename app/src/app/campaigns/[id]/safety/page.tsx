import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { SafetyAgreement } from '@/components/safety/SafetyAgreement';
import { createClient } from '@/lib/supabase/server';

export default async function SafetyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // RLS hands the campaign only to its members.
  const { data: campaign } = await supabase.from('campaigns').select('name').eq('id', id).maybeSingle();
  if (!campaign) notFound();

  return (
    <main className="mx-auto max-w-3xl px-4 py-6 pb-24 sm:px-6">
      <Link href={`/campaigns/${id}`} className="inline-flex min-h-11 items-center text-aux text-mist hover:text-bone">
        Back to {campaign.name}
      </Link>
      <h1 className="mb-4 mt-2 text-display">Safety</h1>
      <SafetyAgreement />
    </main>
  );
}

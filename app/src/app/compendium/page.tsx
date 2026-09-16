import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { CompendiumBrowser } from '@/components/CompendiumBrowser';

export default async function CompendiumPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  return (
    <main className="mx-auto max-w-3xl p-6">
      <Link href="/campaigns" className="text-sm text-zinc-500 hover:text-zinc-300">
        ← Campaigns
      </Link>
      <h1 className="mb-1 mt-2 text-xl font-semibold">Compendium</h1>
      <p className="mb-6 text-xs text-zinc-500">
        Monsters, spells, and items available to the whole table (SRD 5.2 plus whatever the admin imports).
      </p>
      <CompendiumBrowser />
    </main>
  );
}

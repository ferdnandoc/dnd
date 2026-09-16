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
        ← Campanhas
      </Link>
      <h1 className="mb-1 mt-2 text-xl font-semibold">Compêndio</h1>
      <p className="mb-6 text-xs text-zinc-500">
        Monstros, feitiços e itens disponíveis para toda a mesa (SRD 5.2 e o que o admin importar).
      </p>
      <CompendiumBrowser />
    </main>
  );
}

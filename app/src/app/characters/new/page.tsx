import Link from 'next/link';
import { redirect } from 'next/navigation';
import { CharacterCreator } from '@/components/creator/CharacterCreator';
import { loadCreatorData } from '@/lib/creatorData';
import { createClient } from '@/lib/supabase/server';

export default async function NewCharacterPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const data = await loadCreatorData(supabase);

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <Link href="/characters" className="inline-flex min-h-11 items-center text-aux text-mist hover:text-bone">
        Back to my characters
      </Link>
      <h1 className="mb-6 text-display">Create character</h1>
      <CharacterCreator userId={user.id} data={data} />
    </main>
  );
}

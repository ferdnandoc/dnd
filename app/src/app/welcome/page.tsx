import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { SignOutButton } from '@/components/SignOutButton';
import { UsernameForm } from '@/components/UsernameForm';
import { safeNextPath } from '@/lib/safeNext';
import { Wordmark } from '@/components/brand/Wordmark';

export default async function WelcomePage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase.from('profiles').select('display_name, username_set').eq('id', user.id).single();
  const destination = safeNextPath(next);
  if (profile?.username_set) redirect(destination);

  return (
    <>
    <div aria-hidden className="table-band" />
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-4 py-10">
      <Wordmark className="text-bone" />
      <div>
        <h1 className="text-display">Choose your username</h1>
        <p className="mt-2 max-w-measure text-body text-mist">
          This is the name other players and the game master see in chat, character sheets and on the map. Your email stays private.
          You can change it later from your profile.
        </p>
      </div>
      <UsernameForm mode="welcome" currentName={profile?.display_name ?? ''} next={destination} />
      <div className="text-center">
        <SignOutButton />
      </div>
    </main>
    </>
  );
}

import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { UsernameForm } from '@/components/UsernameForm';

export default async function ProfilePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase.from('profiles').select('display_name').eq('id', user.id).single();

  return (
    <main className="mx-auto max-w-md p-6">
      <Link href="/campaigns" className="text-sm text-zinc-400 hover:text-zinc-300">
        &larr; Campaigns
      </Link>
      <h1 className="mb-1 mt-2 text-xl font-semibold">Profile</h1>
      <p className="mb-6 text-sm text-zinc-400">
        Your username is shown to everyone in your campaigns. Changing it updates it everywhere.
      </p>

      <section className="mb-8">
        <h2 className="mb-1 text-sm font-medium text-zinc-300">Current username</h2>
        <p data-testid="current-username" className="mb-4 break-words text-lg">
          {profile?.display_name}
        </p>
        <UsernameForm mode="profile" currentName={profile?.display_name ?? ''} />
      </section>

      <section>
        <h2 className="mb-1 text-sm font-medium text-zinc-300">Account</h2>
        <p className="break-all text-sm" data-testid="account-email">
          {user.email}
        </p>
        <p className="mt-1 text-xs text-zinc-400">The Google account you sign in with. Only you can see it.</p>
      </section>
    </main>
  );
}

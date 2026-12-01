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
    <main className="mx-auto max-w-md px-4 py-6 sm:px-6">
      <Link href="/campaigns" className="inline-flex min-h-11 items-center text-aux text-mist hover:text-bone">
        Back to campaigns
      </Link>
      <h1 className="mb-2 text-title">Profile</h1>
      <p className="mb-8 max-w-measure text-body text-mist">
        Your username is shown to everyone in your campaigns. Changing it updates it everywhere.
      </p>

      <section className="mb-8">
        <h2 className="mb-1 text-section">Current username</h2>
        <p data-testid="current-username" className="mb-4 break-words text-body">
          {profile?.display_name}
        </p>
        <UsernameForm mode="profile" currentName={profile?.display_name ?? ''} />
      </section>

      <section>
        <h2 className="mb-1 text-section">Account</h2>
        <p className="break-all text-body" data-testid="account-email">
          {user.email}
        </p>
        <p className="mt-1 text-aux text-mist">The Google account you sign in with. Only you can see it.</p>
      </section>
    </main>
  );
}

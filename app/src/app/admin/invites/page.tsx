import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { InviteForm } from '@/components/admin/InviteForm';
import { RemoveInviteButton } from '@/components/admin/RemoveInviteButton';

export default async function AdminInvitesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: me } = await supabase.from('profiles').select('is_site_admin').eq('id', user.id).single();
  if (!me?.is_site_admin) redirect('/campaigns');

  const [{ data: invites }, { data: profiles }] = await Promise.all([
    supabase.from('site_invites').select('email, created_at').order('created_at', { ascending: false }),
    supabase.rpc('admin_list_profiles'),
  ]);
  const profileByEmail = new Map((profiles ?? []).map((p) => [p.email.trim().toLowerCase(), p]));

  return (
    <main className="mx-auto max-w-2xl px-4 py-6 sm:px-6">
      <Link href="/admin" className="inline-flex min-h-11 items-center text-aux text-mist hover:text-bone">
        Back to admin
      </Link>
      <h1 className="mb-2 text-title">Invites</h1>
      <p className="mb-1 max-w-measure text-body text-mist">Only the Google emails listed here can sign in.</p>
      <p className="mb-6 max-w-measure text-aux text-mist">
        Everyone you invite joins as a player. Removing an invite signs that person out and hides every campaign from
        them. After adding an email, send the player the invite code from your campaign page.
      </p>

      <InviteForm userId={user.id} />

      <ul className="mt-8 divide-y divide-line rounded-md border border-line bg-slate" data-testid="invite-list">
        {invites?.length ? (
          invites.map((invite) => {
            const profile = profileByEmail.get(invite.email);
            return (
              <li key={invite.email} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-body">
                <div className="min-w-0">
                  <div className="truncate">{invite.email}</div>
                  <div className="text-aux text-mist">
                    {profile ? `Joined as ${profile.display_name}` : 'Not signed in yet'}
                    {profile?.is_site_admin ? ' (owner)' : ''}
                  </div>
                </div>
                {profile?.is_site_admin ? (
                  <span className="text-aux text-mist">Cannot be removed</span>
                ) : (
                  <RemoveInviteButton email={invite.email} />
                )}
              </li>
            );
          })
        ) : (
          <li className="px-4 py-6 text-center text-aux text-mist">No invites yet. Add the Google email of the first player above.</li>
        )}
      </ul>
    </main>
  );
}

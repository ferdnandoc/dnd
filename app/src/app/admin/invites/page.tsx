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
    supabase.from('profiles').select('email, display_name, is_site_admin'),
  ]);
  const profileByEmail = new Map((profiles ?? []).map((p) => [p.email.trim().toLowerCase(), p]));

  return (
    <main className="mx-auto max-w-2xl p-6">
      <Link href="/admin" className="text-sm text-zinc-400 hover:text-zinc-300">
        ← Admin
      </Link>
      <h1 className="mb-1 mt-2 text-xl font-semibold">Invites</h1>
      <p className="mb-4 text-xs text-zinc-400">
        Only the Google emails listed here can sign in. Everyone you invite joins as a player; only you create campaigns.
        Removing an invite signs that person out on their next request and hides every campaign from them.
      </p>

      <InviteForm userId={user.id} />

      <ul className="mt-6 divide-y divide-zinc-800 rounded-md border border-zinc-800" data-testid="invite-list">
        {invites?.length ? (
          invites.map((invite) => {
            const profile = profileByEmail.get(invite.email);
            return (
              <li key={invite.email} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <div className="min-w-0">
                  <div className="truncate">{invite.email}</div>
                  <div className="text-xs text-zinc-400">
                    {profile ? `Joined as ${profile.display_name}` : 'Not signed in yet'}
                    {profile?.is_site_admin ? ' (owner)' : ''}
                  </div>
                </div>
                {profile?.is_site_admin ? (
                  <span className="text-xs text-zinc-500">Cannot be removed</span>
                ) : (
                  <RemoveInviteButton email={invite.email} />
                )}
              </li>
            );
          })
        ) : (
          <li className="px-4 py-6 text-center text-sm text-zinc-400">No invites yet.</li>
        )}
      </ul>
    </main>
  );
}

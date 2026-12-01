'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { normalizeInviteEmail } from '@/lib/invites';

export function InviteForm({ userId }: { userId: string }) {
  const router = useRouter();
  const [value, setValue] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = normalizeInviteEmail(value);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }

    setPending(true);
    const supabase = createClient();
    const { error } = await supabase.from('site_invites').insert({ email: parsed.email, created_by: userId });
    setPending(false);

    if (error) {
      setError(error.code === '23505' ? 'That email is already invited.' : error.message);
      return;
    }
    setValue('');
    router.refresh();
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-2">
      <div className="flex gap-2">
        <input
          type="email"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="friend@gmail.com"
          aria-label="Email to invite"
          className="flex-1 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-500 disabled:opacity-50"
        >
          Invite
        </button>
      </div>
      {error && <p className="text-sm text-red-400">{error}</p>}
    </form>
  );
}

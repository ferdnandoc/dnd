'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

/** Two-step removal: the first click asks for confirmation, the second revokes. */
export function RemoveInviteButton({ email }: { email: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    setPending(true);
    setError(null);
    const supabase = createClient();
    const { error } = await supabase.from('site_invites').delete().eq('email', email);
    setPending(false);
    if (error) {
      setError(error.message);
      return;
    }
    setConfirming(false);
    router.refresh();
  };

  if (!confirming) {
    return (
      <button onClick={() => setConfirming(true)} className="text-xs text-zinc-400 hover:text-red-400">
        Remove
      </button>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1 text-xs">
      <span className="text-zinc-300">Remove {email}? They lose access immediately.</span>
      <div className="flex gap-3">
        <button onClick={remove} disabled={pending} className="text-red-400 hover:text-red-300 disabled:opacity-50">
          Yes, remove
        </button>
        <button onClick={() => setConfirming(false)} className="text-zinc-400 hover:text-zinc-200">
          Cancel
        </button>
      </div>
      {error && <span className="text-red-400">{error}</span>}
    </div>
  );
}

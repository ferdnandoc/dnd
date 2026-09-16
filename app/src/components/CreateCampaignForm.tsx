'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export function CreateCampaignForm({ userId }: { userId: string }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Give the campaign a name.');
      return;
    }

    setPending(true);
    const supabase = createClient();
    const { error } = await supabase.from('campaigns').insert({ name: name.trim(), dm_user_id: userId });
    setPending(false);

    if (error) {
      setError(error.message);
      return;
    }
    setName('');
    router.refresh();
  };

  return (
    <form onSubmit={handleSubmit} className="flex gap-2">
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Campaign name"
        className="flex-1 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm"
      />
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-500 disabled:opacity-50"
      >
        Create campaign
      </button>
      {error && <p className="text-sm text-red-400">{error}</p>}
    </form>
  );
}

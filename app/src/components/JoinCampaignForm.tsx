'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

/** MVP invite flow: the campaign's UUID doubles as its invite code. */
export function JoinCampaignForm({ userId }: { userId: string }) {
  const router = useRouter();
  const [campaignId, setCampaignId] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!campaignId.trim()) {
      setError('Cole o código da campanha.');
      return;
    }

    setPending(true);
    const supabase = createClient();
    const { error } = await supabase
      .from('campaign_members')
      .insert({ campaign_id: campaignId.trim(), user_id: userId, role: 'player' });
    setPending(false);

    if (error) {
      setError('Código de campanha inválido ou você já é membro.');
      return;
    }
    setCampaignId('');
    router.refresh();
  };

  return (
    <form onSubmit={handleSubmit} className="flex gap-2">
      <input
        value={campaignId}
        onChange={(e) => setCampaignId(e.target.value)}
        placeholder="Código da campanha (ID)"
        className="flex-1 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm"
      />
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-zinc-800 px-4 py-2 text-sm font-medium hover:bg-zinc-700 disabled:opacity-50"
      >
        Entrar
      </button>
      {error && <p className="text-sm text-red-400">{error}</p>}
    </form>
  );
}

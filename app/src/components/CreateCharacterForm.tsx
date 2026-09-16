'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export function CreateCharacterForm({
  campaignId,
  userId,
  isDm,
  players,
}: {
  campaignId: string;
  userId: string;
  isDm: boolean;
  players: { user_id: string; display_name: string }[];
}) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [ownerId, setOwnerId] = useState(isDm ? '' : userId);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Dê um nome ao personagem.');
      return;
    }

    // The DM may create a sheet before assigning it to a player - it stays
    // visible only to the DM (owner_user_id null) until reassigned from the
    // sheet page.
    const owner = isDm ? ownerId || null : userId;

    setPending(true);
    const supabase = createClient();
    const { error } = await supabase
      .from('characters')
      .insert({ campaign_id: campaignId, owner_user_id: owner, name: name.trim(), created_by: userId });
    setPending(false);

    if (error) {
      setError(error.message);
      return;
    }
    setName('');
    router.refresh();
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-wrap gap-2">
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Nome do personagem"
        className="flex-1 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm"
      />
      {isDm && (
        <select
          value={ownerId}
          onChange={(e) => setOwnerId(e.target.value)}
          className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm"
        >
          <option value="">Sem dono ainda (só o Mestre vê)</option>
          {players.map((p) => (
            <option key={p.user_id} value={p.user_id}>
              {p.display_name}
            </option>
          ))}
        </select>
      )}
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-500 disabled:opacity-50"
      >
        Criar ficha
      </button>
      {error && <p className="w-full text-sm text-red-400">{error}</p>}
    </form>
  );
}

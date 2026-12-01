'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { buttonClasses } from '@/components/ui/styles';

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
      setError('Give the character a name.');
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
    <form id="create-character" onSubmit={handleSubmit} className="flex flex-wrap gap-2">
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Character name"
        className="min-w-[10rem] flex-1 rounded-md border border-line-strong bg-ink px-3 py-2 text-body text-bone placeholder:text-mist"
      />
      {isDm && (
        <select
          value={ownerId}
          onChange={(e) => setOwnerId(e.target.value)}
          className="min-w-0 rounded-md border border-line-strong bg-ink px-3 py-2 text-body text-bone placeholder:text-mist"
        >
          <option value="">No owner yet (only the DM sees it)</option>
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
        className={buttonClasses('primary')}
      >
        Criar ficha
      </button>
      {error && <p className="w-full text-sm text-danger-soft">{error}</p>}
    </form>
  );
}

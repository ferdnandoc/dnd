'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { describeFailureNow } from '@/lib/formMessages';
import { Combobox } from '@/components/ui/Combobox';
import type { PickLists } from '@/lib/characterOptions';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { inputClasses, selectClasses } from '@/components/ui/styles';

export function CreateCharacterForm({
  campaignId,
  userId,
  isDm,
  players,
  lists,
}: {
  campaignId: string;
  userId: string;
  isDm: boolean;
  players: { user_id: string; display_name: string }[];
  lists: PickLists;
}) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [race, setRace] = useState('');
  const [cls, setCls] = useState('');
  const [background, setBackground] = useState('');
  const [alignment, setAlignment] = useState('');
  const [ownerId, setOwnerId] = useState(isDm ? '' : userId);
  const [pending, setPending] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setNameError('Give the character a name.');
      return;
    }
    setNameError(null);

    // The DM may create a sheet before assigning it to a player. It stays visible only to
    // the DM (owner_user_id null) until it is assigned from the sheet page.
    const owner = isDm ? ownerId || null : userId;

    setPending(true);
    const supabase = createClient();
    const id = crypto.randomUUID();
    const { error: insertError } = await supabase
      .from('characters')
      .insert({
        id,
        campaign_id: campaignId,
        owner_user_id: owner,
        name: name.trim(),
        race: race.trim() || null,
        class: cls.trim() || null,
        background: background.trim() || null,
        alignment: alignment.trim() || null,
        created_by: userId,
      });

    if (insertError) {
      setPending(false);
      setError(describeFailureNow(insertError, 'create the character'));
      return;
    }
    // Open the new sheet in edit mode: it starts empty and the next step is filling it in.
    // The button stays busy while the next page loads.
    router.push(`/campaigns/${campaignId}/characters/${id}?edit=1`);
  };

  return (
    <form id="create-character" onSubmit={handleSubmit} noValidate className="space-y-3 panel p-4">
      <h3 className="text-section">New character</h3>
      <Field label="Character name" error={nameError}>
        {(props) => (
          <input
            {...props}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            autoComplete="off"
            className={inputClasses}
          />
        )}
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Combobox label="Race" value={race} onChange={setRace} options={lists.race} />
        <Combobox label="Class" value={cls} onChange={setCls} options={lists.class} />
        <Combobox label="Background" value={background} onChange={setBackground} options={lists.background} />
        <Combobox label="Alignment" value={alignment} onChange={setAlignment} options={lists.alignment} />
      </div>
      {isDm && (
        <Field label="Player" hint="Assign it later if you do not know yet. Until then only you can see the sheet.">
          {(props) => (
            <select {...props} value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className={selectClasses}>
              <option value="">Assign later</option>
              {players.map((p) => (
                <option key={p.user_id} value={p.user_id}>
                  {p.display_name}
                </option>
              ))}
            </select>
          )}
        </Field>
      )}
      <Button type="submit" loading={pending}>
        {pending ? 'Creating...' : 'Create character'}
      </Button>
      {error && (
        <p role="alert" className="text-aux text-danger-soft">
          {error}
        </p>
      )}
    </form>
  );
}

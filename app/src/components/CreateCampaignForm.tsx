'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { CREATE_CAMPAIGN_ERROR } from '@/lib/campaignForms';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { inputClasses } from '@/components/ui/styles';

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
    // The id is generated here instead of read back with insert().select(): the row only
    // becomes visible to its creator once the database adds the DM membership, so a
    // RETURNING read is refused by RLS.
    const id = crypto.randomUUID();
    const { error: insertError } = await supabase
      .from('campaigns')
      .insert({ id, name: name.trim(), dm_user_id: userId });

    if (insertError) {
      setPending(false);
      setError(CREATE_CAMPAIGN_ERROR);
      return;
    }
    // Keep the button busy while the next page loads.
    router.push(`/campaigns/${id}`);
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-3">
      <Field label="Campaign name" error={error}>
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
      <Button type="submit" loading={pending}>
        {pending ? 'Creating...' : 'Create campaign'}
      </Button>
    </form>
  );
}

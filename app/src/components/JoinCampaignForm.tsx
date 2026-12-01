'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { joinErrorMessage } from '@/lib/campaignForms';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { inputClasses } from '@/components/ui/styles';

/** MVP invite flow: the campaign's UUID doubles as its invite code. */
export function JoinCampaignForm({ userId }: { userId: string }) {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const campaignId = code.trim();
    if (!campaignId) {
      setError('Paste the invite code your game master sent you.');
      return;
    }

    setPending(true);
    const supabase = createClient();
    const { error: insertError } = await supabase
      .from('campaign_members')
      .insert({ campaign_id: campaignId, user_id: userId, role: 'player' });

    if (insertError) {
      setPending(false);
      setError(joinErrorMessage(insertError));
      return;
    }
    // Keep the button busy while the campaign page loads.
    router.push(`/campaigns/${campaignId}`);
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-3">
      <Field label="Invite code" hint="Paste the code your game master sent you." error={error}>
        {(props) => (
          <input
            {...props}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            className={`${inputClasses} font-mono text-aux`}
          />
        )}
      </Field>
      <Button type="submit" variant="secondary" loading={pending}>
        {pending ? 'Joining...' : 'Join campaign'}
      </Button>
    </form>
  );
}

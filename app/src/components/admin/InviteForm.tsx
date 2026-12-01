'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { normalizeInviteEmail } from '@/lib/invites';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { inputClasses } from '@/components/ui/styles';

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
    const { error: insertError } = await supabase
      .from('site_invites')
      .insert({ email: parsed.email, created_by: userId });
    setPending(false);

    if (insertError) {
      setError(
        insertError.code === '23505'
          ? 'That email is already invited.'
          : 'Could not add the invite. Try again.',
      );
      return;
    }
    setValue('');
    router.refresh();
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-3">
      <Field label="Google email to invite" hint="They must sign in with this exact Google account." error={error}>
        {(props) => (
          <input
            {...props}
            type="email"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="friend@gmail.com"
            autoComplete="off"
            className={inputClasses}
          />
        )}
      </Field>
      <Button type="submit" loading={pending}>
        {pending ? 'Adding...' : 'Add invite'}
      </Button>
    </form>
  );
}

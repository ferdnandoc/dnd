'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { describeFailureNow } from '@/lib/formMessages';
import { Button } from '@/components/ui/Button';
import { ConfirmInline } from '@/components/ui/ConfirmInline';

/** Two-step removal: the first click asks for confirmation inline, the second revokes. */
export function RemoveInviteButton({ email }: { email: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    setPending(true);
    setError(null);
    const supabase = createClient();
    const { error: deleteError } = await supabase.from('site_invites').delete().eq('email', email);
    setPending(false);
    if (deleteError) {
      setConfirming(false);
      setError(describeFailureNow(deleteError, 'remove the invite'));
      return;
    }
    setConfirming(false);
    router.refresh();
  };

  if (confirming) {
    return (
      <ConfirmInline
        className="w-64 max-w-full"
        message={`Remove ${email}? They lose access immediately.`}
        confirmLabel="Remove invite"
        pendingLabel="Removing..."
        pending={pending}
        onConfirm={() => void remove()}
        onCancel={() => setConfirming(false)}
      />
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button variant="secondary" size="sm" onClick={() => setConfirming(true)} aria-label={`Remove invite for ${email}`}>
        Remove
      </Button>
      {error && (
        <p role="alert" className="max-w-xs text-right text-aux text-danger-soft">
          {error}
        </p>
      )}
    </div>
  );
}

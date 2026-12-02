'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { describeFailureNow } from '@/lib/formMessages';
import { Button } from '@/components/ui/Button';
import { ConfirmInline } from '@/components/ui/ConfirmInline';

export function DeleteMapButton({
  mapId,
  mapName,
  imagePath,
  imageBucket = 'maps',
}: {
  mapId: string;
  mapName: string;
  imagePath: string;
  /** Images of an installed adventure stay in the private bucket: another scene (or a re-install) may use the same file. */
  imageBucket?: string;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  const handleDelete = async () => {
    setError(null);
    setWarning(null);
    setPending(true);
    const supabase = createClient();

    // select() tells apart a delete that removed the row from one that RLS silently ignored.
    const { data, error: deleteError } = await supabase.from('maps').delete().eq('id', mapId).select('id');
    if (deleteError || !data || data.length === 0) {
      setPending(false);
      setConfirming(false);
      setError(describeFailureNow(deleteError ?? { code: '42501' }, 'delete the map'));
      return;
    }

    // The map row is already gone; a failed file cleanup must not undo that.
    const { error: removeError } =
      imageBucket === 'maps' ? await supabase.storage.from('maps').remove([imagePath]) : { error: null };
    setPending(false);
    setConfirming(false);
    if (removeError) setWarning('The map was deleted, but its image file could not be removed. It is safe to ignore.');
    router.refresh();
  };

  if (confirming) {
    return (
      <ConfirmInline
        className="w-72 max-w-full"
        message={`Delete the map "${mapName}"? Every token on it is deleted too. This cannot be undone.`}
        confirmLabel="Delete map"
        pendingLabel="Deleting..."
        pending={pending}
        onConfirm={() => void handleDelete()}
        onCancel={() => setConfirming(false)}
      />
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button variant="secondary" size="sm" onClick={() => setConfirming(true)} aria-label={`Delete map ${mapName}`} className="border-danger/60 text-danger-soft">
        Delete
      </Button>
      {error && (
        <p role="alert" className="max-w-xs text-right text-aux text-danger-soft">
          {error}
        </p>
      )}
      {warning && (
        <p role="status" className="max-w-xs text-right text-aux text-mist">
          {warning}
        </p>
      )}
    </div>
  );
}

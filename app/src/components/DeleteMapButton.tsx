'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export function DeleteMapButton({
  mapId,
  mapName,
  imagePath,
}: {
  mapId: string;
  mapName: string;
  imagePath: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  const handleDelete = async () => {
    if (
      !window.confirm(
        `Delete map "${mapName}"? All tokens on this map will also be deleted. This cannot be undone.`,
      )
    ) {
      return;
    }
    setError(null);
    setWarning(null);
    setPending(true);
    const supabase = createClient();

    const { error: deleteError } = await supabase.from('maps').delete().eq('id', mapId);
    if (deleteError) {
      setPending(false);
      setError(deleteError.message);
      return;
    }

    // The map row is already gone; a failed file cleanup must not undo that.
    const { error: removeError } = await supabase.storage.from('maps').remove([imagePath]);
    if (removeError) {
      setPending(false);
      setWarning(`Map deleted, but its image file could not be removed: ${removeError.message}`);
      router.refresh();
      return;
    }
    router.refresh();
  };

  return (
    <div className="flex flex-col items-end">
      <button
        type="button"
        onClick={handleDelete}
        disabled={pending}
        aria-label={`Delete map ${mapName}`}
        className="min-h-10 min-w-10 rounded-md border border-danger/60 px-3 text-sm text-danger-soft hover:bg-danger/10 disabled:opacity-50"
      >
        {pending ? 'Deleting...' : 'Delete'}
      </button>
      {error && <p className="mt-1 text-xs text-danger-soft">{error}</p>}
      {warning && <p className="mt-1 text-xs text-amber-400">{warning}</p>}
    </div>
  );
}

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { buttonClasses } from '@/components/ui/styles';
import { gridDimsFor } from '@/lib/gridDims';

const DEFAULT_CELL_SIZE_PX = 64;

/** Reads an image file's real pixel dimensions client-side (no upload needed yet). */
function readImageSize(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read the image dimensions.'));
    };
    img.src = url;
  });
}

export function MapUploadForm({ campaignId, userId }: { campaignId: string; userId: string }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!file) {
      setError('Choose an image file.');
      return;
    }
    if (!name.trim()) {
      setError('Give the map a name.');
      return;
    }

    setPending(true);
    const supabase = createClient();

    const path = `${campaignId}/${crypto.randomUUID()}-${file.name}`;
    const { error: uploadError } = await supabase.storage.from('maps').upload(path, file);
    if (uploadError) {
      setPending(false);
      setError(uploadError.message);
      return;
    }

    // Maps aren't limited to any fixed grid size (e.g. 20x20) - the grid is
    // derived from the map image's real pixel dimensions, not a hardcoded
    // default, so a tiny tavern room and a sprawling regional map both get
    // grid_cols/grid_rows that actually match their art. The DM can still
    // fine-tune via "Calibrar grid" once the map is on the board.
    let gridCols: number | undefined;
    let gridRows: number | undefined;
    try {
      const { width, height } = await readImageSize(file);
      const dims = gridDimsFor(width, height, DEFAULT_CELL_SIZE_PX);
      gridCols = Math.max(1, dims.cols);
      gridRows = Math.max(1, dims.rows);
    } catch {
      // fall back to the table defaults - calibration still fixes it up
    }

    const { error: insertError } = await supabase.from('maps').insert({
      campaign_id: campaignId,
      name: name.trim(),
      image_path: path,
      created_by: userId,
      grid_cell_size_px: DEFAULT_CELL_SIZE_PX,
      ...(gridCols && gridRows ? { grid_cols: gridCols, grid_rows: gridRows } : {}),
    });
    setPending(false);

    if (insertError) {
      setError(insertError.message);
      return;
    }
    setName('');
    setFile(null);
    router.refresh();
  };

  return (
    <form id="add-map" onSubmit={handleSubmit} className="space-y-2 rounded-md border border-line bg-slate p-4">
      <p className="text-aux font-semibold text-bone">Add map</p>
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Map name"
        className="w-full min-w-0 rounded-md border border-line-strong bg-ink px-3 py-2 text-body text-bone placeholder:text-mist"
      />
      <input
        type="file"
        accept="image/*"
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        className="w-full text-sm text-mist"
      />
      <button
        type="submit"
        disabled={pending || !file}
        className={buttonClasses('primary')}
      >
        {pending ? 'Uploading...' : 'Upload map'}
      </button>
      {error && <p className="text-sm text-danger-soft">{error}</p>}
    </form>
  );
}

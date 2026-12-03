'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { isVideoPath, validateMapVideo } from '@/lib/mapMedia';
import { createClient } from '@/lib/supabase/client';
import { gridDimsFor } from '@/lib/gridDims';
import { describeFailureNow, formatMegabytes, MAP_IMAGE_MAX_BYTES, mapNameFromFile, safeFileName, validateMapImage } from '@/lib/formMessages';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { fileInputClasses, inputClasses } from '@/components/ui/styles';

const DEFAULT_CELL_SIZE_PX = 64;

/** Reads an image file's real pixel dimensions client-side (no upload needed yet). */
function readVideoSize(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve({ width: v.videoWidth, height: v.videoHeight });
    };
    v.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('unreadable video'));
    };
    v.src = url;
  });
}

const validateMapFile = (f: File) => (isVideoPath(f.name) || f.type.startsWith('video/') ? validateMapVideo(f) : validateMapImage(f));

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
      reject(new Error('unreadable image'));
    };
    img.src = url;
  });
}

type Errors = { name?: string; file?: string; form?: string };

export function MapUploadForm({ campaignId, userId }: { campaignId: string; userId: string }) {
  const router = useRouter();
  const [name, setName] = useState('');
  // Once the person types in the name field, choosing another file stops renaming the map.
  const [nameTouched, setNameTouched] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  // Changing the key remounts the file input, which is the only way to clear what it shows.
  const [inputKey, setInputKey] = useState(0);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [created, setCreated] = useState<{ id: string; name: string } | null>(null);

  const handleFile = (f: File | null) => {
    setCreated(null);
    setFile(f);
    if (!f) {
      setErrors((e) => ({ ...e, file: undefined }));
      return;
    }
    const problem = validateMapFile(f);
    setErrors({ file: problem ?? undefined });
    if (!nameTouched && !problem) setName(mapNameFromFile(f.name));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreated(null);
    const next: Errors = {};
    if (!file) next.file = 'Choose a PNG or JPG image, or an MP4 or WebM video.';
    else next.file = validateMapFile(file) ?? undefined;
    if (!name.trim()) next.name = 'Give the map a name.';
    if (next.file || next.name) {
      setErrors(next);
      return;
    }
    setErrors({});
    if (!file) return;

    setPending(true);
    const supabase = createClient();

    const path = `${campaignId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
    const { error: uploadError } = await supabase.storage.from('maps').upload(path, file);
    if (uploadError) {
      setPending(false);
      setErrors({ form: describeFailureNow(uploadError, 'upload the map') });
      return;
    }

    // Maps aren't limited to any fixed grid size (e.g. 20x20): the grid is derived from the
    // image's real pixel dimensions, so a tiny tavern room and a regional map both get
    // grid_cols/grid_rows that match their art. The DM can still fine-tune it with
    // "Calibrate grid" once the map is on the board.
    let gridCols: number | undefined;
    let gridRows: number | undefined;
    try {
      const { width, height } = await (isVideoPath(file.name) ? readVideoSize(file) : readImageSize(file));
      const dims = gridDimsFor(width, height, DEFAULT_CELL_SIZE_PX);
      gridCols = Math.max(1, dims.cols);
      gridRows = Math.max(1, dims.rows);
    } catch {
      // fall back to the table defaults - calibration still fixes it up
    }

    const id = crypto.randomUUID();
    const mapName = name.trim();
    const { error: insertError } = await supabase.from('maps').insert({
      id,
      campaign_id: campaignId,
      name: mapName,
      image_path: path,
      created_by: userId,
      grid_cell_size_px: DEFAULT_CELL_SIZE_PX,
      ...(gridCols && gridRows ? { grid_cols: gridCols, grid_rows: gridRows } : {}),
    });
    setPending(false);

    if (insertError) {
      // The image is already stored; remove it so a retry does not leave an orphan file.
      void supabase.storage.from('maps').remove([path]);
      setErrors({ form: describeFailureNow(insertError, 'save the map') });
      return;
    }
    setName('');
    setNameTouched(false);
    setFile(null);
    setInputKey((k) => k + 1);
    setCreated({ id, name: mapName });
    router.refresh();
  };

  return (
    <form id="add-map" onSubmit={handleSubmit} noValidate className="space-y-3 panel p-4">
      <h3 className="text-section">Add map</h3>
      <Field label="Map name" error={errors.name}>
        {(props) => (
          <input
            {...props}
            value={name}
            maxLength={80}
            autoComplete="off"
            onChange={(e) => {
              setName(e.target.value);
              setNameTouched(true);
            }}
            className={inputClasses}
          />
        )}
      </Field>
      <Field
        label="Image or video (PNG, JPG, MP4 or WebM)"
        hint={`Up to ${formatMegabytes(MAP_IMAGE_MAX_BYTES)}. We guess a ${DEFAULT_CELL_SIZE_PX} px grid; fine tune it on the map with Calibrate grid.`}
        error={errors.file}
      >
        {(props) => (
          <input
            {...props}
            key={inputKey}
            type="file"
            accept=".png,.jpg,.jpeg,.mp4,.webm,image/png,image/jpeg,video/mp4,video/webm"
            onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
            className={fileInputClasses}
          />
        )}
      </Field>
      <Button type="submit" loading={pending}>
        {pending ? 'Uploading...' : 'Upload map'}
      </Button>
      {errors.form && <Notice tone="error">{errors.form}</Notice>}
      {created && (
        <Notice tone="success" className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>Uploaded {created.name}.</span>
          <Link href={`/campaigns/${campaignId}/maps/${created.id}`} className="font-semibold underline">
            Open map
          </Link>
        </Notice>
      )}
    </form>
  );
}

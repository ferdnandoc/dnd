'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { AmbientLight, MapRow, VisionMode } from '@/lib/types';
import { Notice } from '@/components/ui/Notice';
import { selectClasses } from '@/components/ui/styles';
import { isSoundTheme, SOUND_THEMES } from '@/lib/soundThemes';
import { saveFogEnabled } from '@/lib/fogActions';

const SAVE_ERROR = 'Could not save. Try again.';
const VISION_HELP =
  'Manual: players see what the fog reveals. Dynamic: each player also sees only what their character can see.';
const VISION_OPTIONS: { value: VisionMode; label: string }[] = [
  { value: 'manual', label: 'Manual' },
  { value: 'dynamic', label: 'Dynamic' },
];
const AMBIENT_OPTIONS: { value: AmbientLight; label: string }[] = [
  { value: 'bright', label: 'Bright' },
  { value: 'dim', label: 'Dim' },
  { value: 'dark', label: 'Dark' },
];

// One choice out of a few, as a group of pressed buttons (the fog switch in the toolbar works the same way).
function ChoiceGroup<T extends string>({
  label,
  options,
  value,
  disabled,
  onChange,
  describedBy,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  disabled?: boolean;
  onChange: (v: T) => void;
  describedBy?: string;
}) {
  return (
    <div role="group" aria-label={label} aria-describedby={describedBy} className="space-y-1">
      <span className="block text-aux font-semibold text-bone">{label}</span>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            disabled={disabled}
            onClick={() => value !== o.value && onChange(o.value)}
            className={`min-h-11 rounded-md px-4 text-aux font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
              value === o.value
                ? 'bg-ember text-ink hover:bg-ember-hover'
                : 'border border-line-strong bg-slate text-bone hover:bg-slate-hover'
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function MapSettingsForm({
  map,
  onFogChange,
  onMapChange,
}: {
  map: MapRow;
  onFogChange?: (enabled: boolean) => void;
  /** Applies a saved or optimistic change to the map the page holds. */
  onMapChange?: (patch: Partial<MapRow>) => void;
}) {
  const router = useRouter();
  const [fogEnabled, setFogEnabled] = useState(map.fog_enabled);
  // The toolbar can flip fog too: follow the map the page holds.
  useEffect(() => setFogEnabled(map.fog_enabled), [map.fog_enabled]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visionPending, setVisionPending] = useState(false);
  const [visionError, setVisionError] = useState<string | null>(null);

  const handleChange = async (checked: boolean) => {
    const before = fogEnabled;
    setFogEnabled(checked);
    setPending(true);
    setError(null);
    onFogChange?.(checked);
    const failure = await saveFogEnabled(createClient(), map.id, checked);
    setPending(false);
    if (failure) {
      setFogEnabled(before);
      onFogChange?.(before);
      setError(failure);
      return;
    }
    router.refresh();
  };

  // Optimistic write of one vision column; reverts and shows the error when the database refuses.
  const saveVision = async (patch: { vision_mode: VisionMode } | { ambient_light: AmbientLight }) => {
    const before: Partial<MapRow> =
      'vision_mode' in patch ? { vision_mode: map.vision_mode } : { ambient_light: map.ambient_light };
    setVisionPending(true);
    setVisionError(null);
    onMapChange?.(patch);
    const { data, error: failure } = await createClient().from('maps').update(patch).eq('id', map.id).select('id');
    setVisionPending(false);
    if (failure || !data || data.length === 0) {
      onMapChange?.(before);
      setVisionError(SAVE_ERROR);
    }
  };

  const [themeError, setThemeError] = useState<string | null>(null);
  const saveTheme = async (sound_theme: string | null) => {
    const before = map.sound_theme;
    setThemeError(null);
    onMapChange?.({ sound_theme });
    const { data, error: failure } = await createClient().from('maps').update({ sound_theme }).eq('id', map.id).select('id');
    if (failure || !data || data.length === 0) {
      onMapChange?.({ sound_theme: before });
      setThemeError(SAVE_ERROR);
    }
  };

  return (
    <div className="space-y-3 rounded-md border border-line bg-ink p-4">
      <p className="text-aux text-mist">
        Grid: {map.grid_cols}x{map.grid_rows} cells of {map.grid_cell_size_px} px. Use &quot;Calibrate grid&quot; above
        the map to adjust it.
      </p>
      <div>
        <label className="flex items-center gap-2 text-body">
          <input
            type="checkbox"
            checked={fogEnabled}
            disabled={pending}
            onChange={(e) => handleChange(e.target.checked)}
            aria-describedby="fog-help"
            className="h-5 w-5 accent-teal"
          />
          Fog of war
        </label>
        <p id="fog-help" className="mt-1 text-aux text-ember">
          Players only see the cells you reveal.
        </p>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="space-y-3 border-t border-line pt-3">
        <ChoiceGroup
          label="Vision"
          options={VISION_OPTIONS}
          value={map.vision_mode}
          disabled={visionPending}
          onChange={(v) => saveVision({ vision_mode: v })}
          describedBy="vision-help"
        />
        <p id="vision-help" className="max-w-measure text-aux text-ember">
          {VISION_HELP}
        </p>
        {map.vision_mode === 'dynamic' && (
          <ChoiceGroup
            label="Ambient light"
            options={AMBIENT_OPTIONS}
            value={map.ambient_light}
            disabled={visionPending}
            onChange={(v) => saveVision({ ambient_light: v })}
          />
        )}
        {visionError && <Notice tone="error">{visionError}</Notice>}
      </div>
      <div className="space-y-1 border-t border-line pt-3">
        <label className="block space-y-1">
          <span className="block text-aux font-semibold text-bone">Music theme</span>
          <select className={selectClasses} value={map.sound_theme ?? ''} onChange={(e) => void saveTheme(e.target.value || null)} aria-describedby="sound-theme-help">
            <option value="">None</option>
            {map.sound_theme && !isSoundTheme(map.sound_theme) && <option value={map.sound_theme}>{map.sound_theme} (unknown)</option>}
            {SOUND_THEMES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <p id="sound-theme-help" className="max-w-measure text-aux text-mist">
          Plays when this is the active map, and changes to its combat music when a fight starts.
        </p>
        {themeError && <Notice tone="error">{themeError}</Notice>}
      </div>
    </div>
  );
}

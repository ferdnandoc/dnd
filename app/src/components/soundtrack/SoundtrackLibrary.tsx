'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ConfirmInline } from '@/components/ui/ConfirmInline';
import { Notice } from '@/components/ui/Notice';
import { checkBoxClasses, checkRowClasses, compactInputClasses, compactSelectClasses, fileInputClasses } from '@/components/ui/styles';
import { describeFailureNow, formatMegabytes, mapNameFromFile } from '@/lib/formMessages';
import { SOUND_THEMES, soundThemeLabel } from '@/lib/soundThemes';
import {
  builtinTrackUrl,
  formatDuration,
  TRACK_ACCEPT,
  TRACK_MAX_BYTES,
  TRACK_NAME_MAX,
  trackContentType,
  trackPath,
  validateTrackFile,
  type SoundtrackAction,
  type TrackMood,
} from '@/lib/soundtrack';
import { createClient } from '@/lib/supabase/client';
import { useSoundtrack } from './SoundtrackProvider';

type Track = { id: string; campaign_id: string | null; name: string; audio_path: string; duration_s: number; theme: string | null; mood: string };
type Place = { theme: string | null; mood: TrackMood };

/** "Dungeon, combat", "Any fight", or nothing for a track that is only played by hand. */
function placeLabel(t: { theme: string | null; mood: string }): string {
  if (t.theme) return `${soundThemeLabel(t.theme)}${t.mood === 'combat' ? ', combat' : ''}`;
  return t.mood === 'combat' ? 'Any fight' : '';
}

/** Where a track plays by itself. */
function PlaceFields({ value, onChange }: { value: Place; onChange: (next: Place) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <label className="flex min-w-0 flex-col gap-0.5 text-aux text-mist">
        Theme
        <select className={`${compactSelectClasses} w-full min-w-0`} value={value.theme ?? ''} onChange={(e) => onChange({ ...value, theme: e.target.value || null })}>
          <option value="">{value.mood === 'combat' ? 'Any fight' : 'None (by hand)'}</option>
          {SOUND_THEMES.map((t) => (
            <option key={t.key} value={t.key}>
              {t.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex min-w-0 flex-col gap-0.5 text-aux text-mist">
        Moment
        <select className={`${compactSelectClasses} w-full min-w-0`} value={value.mood} onChange={(e) => onChange({ ...value, mood: e.target.value as TrackMood })}>
          <option value="explore">Exploration</option>
          <option value="combat">Combat</option>
        </select>
      </label>
    </div>
  );
}

function readDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    const finish = (seconds: number) => {
      URL.revokeObjectURL(url);
      if (Number.isFinite(seconds) && seconds > 0) resolve(seconds);
      else reject(new Error('unreadable audio'));
    };
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => finish(audio.duration);
    audio.onerror = () => finish(NaN);
    audio.src = url;
  });
}

/** Game master: what the table hears, and the list of tracks of the campaign. */
export function SoundtrackLibrary() {
  const music = useSoundtrack()!;
  const { campaignId, isAdmin, now, auto, control, setTableVolume } = music;
  const supabase = useMemo(() => createClient(), []);
  const [tracks, setTracks] = useState<Track[] | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [uploading, setUploading] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [place, setPlace] = useState<Place>({ theme: null, mood: 'explore' });
  const [shared, setShared] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  // While the slider moves it shows the hand, not the last value saved.
  const [draftVolume, setDraftVolume] = useState<number | null>(null);
  const volumeTimer = useRef<number>();
  const fileRef = useRef<HTMLInputElement>(null);

  const reload = useCallback(async () => {
    const { data, error } = await supabase.from('soundtrack_tracks').select('id, campaign_id, name, audio_path, duration_s, theme, mood')
      .or(`campaign_id.eq.${campaignId},campaign_id.is.null`)
      .order('name');
    if (error) setErrors([describeFailureNow(error, 'load the tracks')]);
    else setTracks(data);
  }, [supabase, campaignId]);
  useEffect(() => void reload(), [reload]);
  useEffect(() => () => window.clearTimeout(volumeTimer.current), []);

  async function act(action: SoundtrackAction, trackId?: string) {
    setBusy(true);
    setErrors([]);
    const error = await control(action, trackId);
    setBusy(false);
    if (error) setErrors([describeFailureNow(error, 'change the music')]);
  }

  function changeVolume(volume: number) {
    setDraftVolume(volume);
    window.clearTimeout(volumeTimer.current);
    volumeTimer.current = window.setTimeout(async () => {
      const error = await setTableVolume(volume);
      setDraftVolume(null);
      if (error) setErrors([describeFailureNow(error, 'change the volume')]);
    }, 250);
  }

  /** Resolves to an error to show, or null. */
  async function uploadOne(file: File): Promise<string | null> {
    const problem = validateTrackFile(file);
    if (problem) return problem;
    const duration = await readDuration(file).catch(() => null);
    if (duration === null) return `${file.name}: this browser could not read the file. Export it as MP3 and choose it again.`;
    const id = crypto.randomUUID();
    const owner = isAdmin && shared ? null : campaignId;
    const path = trackPath(owner, id, file.name);
    // The storage trusts the type of the file itself over any option, so the file gets the right one.
    const body = new File([file], id, { type: trackContentType(file.name)! });
    const stored = await supabase.storage.from('soundtrack').upload(path, body);
    if (stored.error) return `${file.name}: ${describeFailureNow(stored.error, 'upload the track')}`;
    const { error } = await supabase
      .from('soundtrack_tracks')
      .insert({ id, ...place, campaign_id: owner, name: mapNameFromFile(file.name) || 'Track', audio_path: path, duration_s: duration });
    if (!error) return null;
    void supabase.storage.from('soundtrack').remove([path]);
    if (/too many tracks/.test(error.message)) return `${file.name}: the library is full (100 tracks for a campaign, 300 shared). Delete one first.`;
    return `${file.name}: ${describeFailureNow(error, 'save the track')}`;
  }

  async function upload(files: File[]) {
    setErrors([]);
    const problems: string[] = [];
    for (const [i, file] of files.entries()) {
      setUploading(files.length > 1 ? `Uploading ${i + 1} of ${files.length}...` : 'Uploading...');
      const problem = await uploadOne(file);
      if (problem) problems.push(problem);
      else await reload();
    }
    setUploading(null);
    if (problems.length > 0) setErrors(problems);
    if (fileRef.current) fileRef.current.value = '';
  }

  async function change(track: Track, patch: { name: string } | Place) {
    const { error } = await supabase.from('soundtrack_tracks').update(patch).eq('id', track.id);
    if (error) setErrors([describeFailureNow(error, 'change the track')]);
    else void reload();
  }

  async function remove(track: Track) {
    setBusy(true);
    const { error } = await supabase.from('soundtrack_tracks').delete().eq('id', track.id);
    setBusy(false);
    setDeleting(null);
    if (error) {
      setErrors([describeFailureNow(error, 'delete the track')]);
      return;
    }
    if (!builtinTrackUrl(track.audio_path)) void supabase.storage.from('soundtrack').remove([track.audio_path]);
    void reload();
  }

  const current = tracks?.find((t) => t.id === now?.trackId) ?? null;
  const volume = draftVolume ?? now?.volume ?? null;

  return (
    <div className="space-y-3">
      <h2 className="text-section">Music for the table</h2>
      {now && (
        <div className="space-y-2 rounded border border-teal/50 p-3" data-testid="soundtrack-now">
          <p className="truncate text-aux">
            <span className="text-mist">{now.playing ? 'Playing' : 'Paused'}:</span> <strong>{current?.name ?? 'Track'}</strong>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={busy} onClick={() => void act(now.playing ? 'pause' : 'resume')}>
              {now.playing ? 'Pause' : 'Resume'}
            </Button>
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => void act('stop')}>
              Stop
            </Button>
            <Button size="sm" variant="secondary" disabled={busy} aria-pressed={now.loop} onClick={() => void act(now.loop ? 'loop_off' : 'loop_on')}>
              Repeat: {now.loop ? 'on' : 'off'}
            </Button>
          </div>
          <label className="flex flex-col gap-1 text-aux text-mist">
            Volume for everyone
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round((volume ?? 1) * 100)}
              onChange={(e) => changeVolume(Number(e.target.value) / 100)}
              className="h-8 w-full accent-teal"
            />
          </label>
        </div>
      )}
      <label className={checkRowClasses}>
        <input type="checkbox" className={`${checkBoxClasses} accent-teal`} checked={auto} disabled={busy} onChange={(e) => void act(e.target.checked ? 'auto_on' : 'auto_off')} />
        Follow the active map and the combat
      </label>
      {tracks?.length === 0 && <p className="text-aux text-mist">No tracks yet. Add files from your computer; the players hear them but never see their names.</p>}
      {tracks && tracks.length > 0 && (
        <ul className={`space-y-1 ${editing || deleting ? '' : 'max-h-64 overflow-y-auto'}`}>
          {tracks.map((t) => (
            <li key={t.id} data-testid="soundtrack-track">
              {deleting === t.id ? (
                <ConfirmInline
                  message={`Delete "${t.name}"? ${t.campaign_id === null ? 'Every campaign loses it.' : 'The file is removed from the campaign.'}`}
                  confirmLabel="Delete"
                  pending={busy}
                  onConfirm={() => void remove(t)}
                  onCancel={() => setDeleting(null)}
                />
              ) : editing === t.id ? (
                <div className="space-y-2 rounded border border-line p-2">
                  <label className="flex flex-col gap-0.5 text-aux text-mist">
                    Name
                    <input
                      autoFocus
                      defaultValue={t.name}
                      maxLength={TRACK_NAME_MAX}
                      className={`${compactInputClasses} w-full`}
                      onBlur={(e) => {
                        const name = e.target.value.trim();
                        if (name && name !== t.name) void change(t, { name });
                      }}
                    />
                  </label>
                  <PlaceFields value={{ theme: t.theme, mood: t.mood as TrackMood }} onChange={(next) => void change(t, next)} />
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => setEditing(null)}>
                      Done
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => setDeleting(t.id)}>
                      Delete
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`Play ${t.name}`}
                    onClick={() => void act('play', t.id)}
                    className={`flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded px-2 text-left text-aux hover:bg-slate-hover focus-visible:outline-2 focus-visible:outline-teal md:min-h-9 ${
                      t.id === now?.trackId ? 'text-teal' : 'text-bone'
                    }`}
                  >
                    <span aria-hidden>▶</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{t.name}</span>
                      {(placeLabel(t) || t.campaign_id === null) && (
                        <span className="block truncate font-normal text-mist">
                          {[placeLabel(t), t.campaign_id === null ? 'shared' : ''].filter(Boolean).join(' - ')}
                        </span>
                      )}
                    </span>
                    <span className="num text-mist">{formatDuration(t.duration_s)}</span>
                  </button>
                  {(t.campaign_id !== null || isAdmin) && (
                    <button
                      type="button"
                      aria-label={`Edit ${t.name}`}
                      title="Name, theme and delete"
                      onClick={() => setEditing(t.id)}
                      className="min-h-11 min-w-9 rounded text-mist hover:bg-slate-hover hover:text-bone focus-visible:outline-2 focus-visible:outline-teal md:min-h-9"
                    >
                      <span aria-hidden>✎</span>
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <fieldset disabled={uploading !== null} className="space-y-2 border-t border-line pt-3">
        <legend className="sr-only">Add tracks</legend>
        <p aria-hidden className="text-aux font-semibold text-bone">
          Add tracks
        </p>
        <PlaceFields value={place} onChange={setPlace} />
        <p className="text-aux text-mist">A track with a theme plays by itself on maps of that theme. Choose the theme of a map in Map settings.</p>
        {isAdmin && (
          <label className={checkRowClasses}>
            <input type="checkbox" className={`${checkBoxClasses} accent-teal`} checked={shared} onChange={(e) => setShared(e.target.checked)} />
            Share with every campaign of the site
          </label>
        )}
        <label className="flex flex-col gap-1 text-aux text-mist">
          Files (MP3, M4A, OGG or WAV, up to {formatMegabytes(TRACK_MAX_BYTES)} each)
          <input
            ref={fileRef}
            type="file"
            multiple
            accept={TRACK_ACCEPT}
            className={fileInputClasses}
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              if (files.length > 0) void upload(files);
            }}
          />
        </label>
      </fieldset>
      {uploading && (
        <p role="status" className="text-aux text-teal">
          {uploading}
        </p>
      )}
      {errors.map((text) => (
        <Notice key={text} tone="error">
          {text}
        </Notice>
      ))}
    </div>
  );
}

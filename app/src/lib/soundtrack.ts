/** Pure helpers for the shared soundtrack: files, the common clock and each person's own volume. */
import type { StorageLike } from './collapsedSections';
import { formatMegabytes } from './formMessages';

/** What the campaign is playing, as soundtrack_now answered it. */
export type SoundtrackNow = {
  trackId: string;
  audioPath: string;
  playing: boolean;
  /** Seconds into the track at the moment `at`. */
  positionS: number;
  loop: boolean;
  /** Volume of the table, 0 to 1. */
  volume: number;
  /** This device's clock (ms) when the position was true. */
  at: number;
};

export type SoundtrackAction = 'play' | 'pause' | 'resume' | 'stop' | 'loop_on' | 'loop_off' | 'auto_on' | 'auto_off';

/** explore: walking around and talking. combat: from round 1 to the end of the fight. */
export type TrackMood = 'explore' | 'combat';

export const TRACK_MAX_BYTES = 30 * 1024 * 1024;
export const TRACK_NAME_MAX = 80;
export const TRACK_ACCEPT = '.mp3,.m4a,.ogg,.wav';

const CONTENT_TYPES: Record<string, string> = { mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', wav: 'audio/wav' };

function extensionOf(name: string): string {
  return /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? '';
}

/** The type sent to the storage: browsers disagree on m4a and wav, so it comes from the extension. */
export function trackContentType(name: string): string | null {
  return CONTENT_TYPES[extensionOf(name)] ?? null;
}

/** Null when the file can be used as a track, otherwise a message with the fix. */
export function validateTrackFile(file: { name: string; size: number }): string | null {
  if (!trackContentType(file.name)) return `${file.name}: not an MP3, M4A, OGG or WAV file.`;
  if (file.size === 0) return `${file.name}: the file is empty.`;
  if (file.size > TRACK_MAX_BYTES) {
    return `${file.name}: ${formatMegabytes(file.size)}. The limit is ${formatMegabytes(TRACK_MAX_BYTES)}. Export it as MP3 and choose it again.`;
  }
  return null;
}

/** Without a campaign the track is shared by the whole site. The name says nothing: a player can see the address. */
export function trackPath(campaignId: string | null, id: string, fileName: string): string {
  return `${campaignId ?? 'shared'}/${id}.${extensionOf(fileName)}`;
}

/** The address of a track that ships with the site; null for one that is in the storage. */
export function builtinTrackUrl(audioPath: string): string | null {
  return audioPath.startsWith('builtin/') ? `/soundtrack/${audioPath.slice('builtin/'.length)}` : null;
}

/** Reads the answer of soundtrack_now. Null when nothing is on. `at` is when the server worked it out. */
export function parseSoundtrackNow(raw: unknown, at: number): SoundtrackNow | null {
  const r = (Array.isArray(raw) ? raw[0] : raw) as Record<string, unknown> | null | undefined;
  if (!r || typeof r.track_id !== 'string' || typeof r.audio_path !== 'string') return null;
  return {
    trackId: r.track_id,
    audioPath: r.audio_path,
    playing: r.playing === true,
    positionS: typeof r.position_s === 'number' ? r.position_s : 0,
    loop: r.repeats === true,
    volume: typeof r.volume === 'number' ? r.volume : 1,
    at,
  };
}

/** Whether the music follows the active map and the combat. On until the game master turns it off. */
export function parseSoundtrackAuto(raw: unknown): boolean {
  const r = (Array.isArray(raw) ? raw[0] : raw) as Record<string, unknown> | null | undefined;
  return r?.auto !== false;
}

/** Where the music should be on this device. Duration is NaN until the browser knows it. */
export function expectedPosition(now: SoundtrackNow, clock: number, duration: number): number {
  const seconds = now.positionS + (now.playing ? Math.max(0, clock - now.at) / 1000 : 0);
  if (!Number.isFinite(duration) || duration <= 0) return seconds;
  return now.loop ? seconds % duration : Math.min(seconds, duration);
}

/** Below this the ear does not notice between two houses, and jumping would be worse than the difference. */
export const MAX_DRIFT_S = 1.5;

/** True when the player has to jump. Near the ends of a repeating track the short way round counts. */
export function shouldSeek(current: number, expected: number, duration: number, loop: boolean): boolean {
  let gap = Math.abs(current - expected);
  if (loop && Number.isFinite(duration) && duration > 0) gap = Math.min(gap, duration - gap);
  return gap > MAX_DRIFT_S;
}

/** `effects` is the volume of the sounds of attacks and spells; `muted` silences them too. */
export type OwnSound = { volume: number; effects: number; muted: boolean };
export const OWN_SOUND_KEY = 'dnd.soundtrack.own';
export const DEFAULT_OWN_SOUND: OwnSound = { volume: 1, effects: 0.8, muted: false };

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

export function readOwnSound(storage: StorageLike | null): OwnSound {
  try {
    const raw = JSON.parse(storage?.getItem(OWN_SOUND_KEY) ?? 'null') as Partial<OwnSound> | null;
    if (!raw || typeof raw.volume !== 'number' || !Number.isFinite(raw.volume)) return DEFAULT_OWN_SOUND;
    const effects = typeof raw.effects === 'number' && Number.isFinite(raw.effects) ? clamp01(raw.effects) : DEFAULT_OWN_SOUND.effects;
    return { volume: clamp01(raw.volume), effects, muted: raw.muted === true };
  } catch {
    return DEFAULT_OWN_SOUND;
  }
}

export function writeOwnSound(storage: StorageLike | null, own: OwnSound): void {
  try {
    storage?.setItem(OWN_SOUND_KEY, JSON.stringify(own));
  } catch {
    // not remembered
  }
}

/** The volume of the table and the person's own multiply: nobody hears louder than the game master set. */
export function outputVolume(table: number, own: OwnSound): number {
  return clamp01(table * own.volume);
}

/** "3:07", "1:02:05". */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const pad = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

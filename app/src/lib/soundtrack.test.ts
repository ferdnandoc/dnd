import { describe, expect, it } from 'vitest';
import {
  builtinTrackUrl,
  DEFAULT_OWN_SOUND,
  expectedPosition,
  formatDuration,
  outputVolume,
  OWN_SOUND_KEY,
  parseSoundtrackAuto,
  parseSoundtrackNow,
  readOwnSound,
  shouldSeek,
  TRACK_MAX_BYTES,
  trackContentType,
  trackPath,
  validateTrackFile,
  writeOwnSound,
  type SoundtrackNow,
} from './soundtrack';

const now = (patch: Partial<SoundtrackNow> = {}): SoundtrackNow => ({
  trackId: 't', audioPath: 'c/t.mp3', playing: true, positionS: 50, loop: true, volume: 1, at: 1000, ...patch,
});

describe('track files', () => {
  it('accepts the four formats and explains the rest', () => {
    expect(validateTrackFile({ name: 'Tavern.MP3', size: 10 })).toBeNull();
    expect(validateTrackFile({ name: 'a.flac', size: 10 })).toMatch(/not an MP3/);
    expect(validateTrackFile({ name: 'a.ogg', size: 0 })).toMatch(/empty/);
    expect(validateTrackFile({ name: 'a.wav', size: TRACK_MAX_BYTES + 1 })).toMatch(/limit is 30 MB/);
  });
  it('takes the type from the extension and leaves the title out of the path', () => {
    expect(trackContentType('x.m4a')).toBe('audio/mp4');
    expect(trackContentType('x')).toBeNull();
    expect(trackPath('c', 'id', 'The traitor is Bob.MP3')).toBe('c/id.mp3');
    expect(trackPath(null, 'id', 'a.ogg')).toBe('shared/id.ogg');
  });
});

it('plays the music of the site from the site', () => {
  expect(builtinTrackUrl('builtin/tavern-1.mp3')).toBe('/soundtrack/tavern-1.mp3');
  expect(builtinTrackUrl('shared/x.mp3')).toBeNull();
});

describe('the common clock', () => {
  it('advances while it plays, wraps when it repeats and stops at the end otherwise', () => {
    expect(expectedPosition(now(), 11000, 100)).toBe(60);
    expect(expectedPosition(now(), 71000, 100)).toBe(20);
    expect(expectedPosition(now({ loop: false }), 71000, 100)).toBe(100);
    expect(expectedPosition(now({ playing: false }), 71000, 100)).toBe(50);
    expect(expectedPosition(now(), 11000, NaN)).toBe(60);
  });
  it('jumps only for a difference one can hear, counting around the loop', () => {
    expect(shouldSeek(10, 11, 100, true)).toBe(false);
    expect(shouldSeek(10, 13, 100, true)).toBe(true);
    expect(shouldSeek(99.5, 0.4, 100, true)).toBe(false);
    expect(shouldSeek(99.5, 0.4, 100, false)).toBe(true);
  });
});

describe('parseSoundtrackNow', () => {
  it('reads a row and treats a missing track as silence', () => {
    const row = { track_id: 't', audio_path: 'c/t.mp3', playing: true, position_s: 3, repeats: false, volume: 0.5, auto: false };
    expect(parseSoundtrackNow([row], 7)).toEqual(now({ positionS: 3, loop: false, volume: 0.5, at: 7 }));
    expect(parseSoundtrackNow([{ ...row, track_id: null, audio_path: null }], 7)).toBeNull();
    expect(parseSoundtrackNow([], 7)).toBeNull();
    expect(parseSoundtrackNow(null, 7)).toBeNull();
    expect(parseSoundtrackAuto([row])).toBe(false);
    expect(parseSoundtrackAuto([])).toBe(true);
  });
});

describe('own volume', () => {
  it('is remembered, survives a broken storage and multiplies the volume of the table', () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    expect(readOwnSound(storage)).toEqual(DEFAULT_OWN_SOUND);
    writeOwnSound(storage, { volume: 0.4, effects: 0, muted: true });
    expect(readOwnSound(storage)).toEqual({ volume: 0.4, effects: 0, muted: true });
    // Saved before the effects existed.
    storage.setItem(OWN_SOUND_KEY, '{"volume":0.4,"muted":false}');
    expect(readOwnSound(storage)).toEqual({ volume: 0.4, effects: 0.8, muted: false });
    data.set(OWN_SOUND_KEY, '{oops');
    expect(readOwnSound(storage)).toEqual(DEFAULT_OWN_SOUND);
    expect(readOwnSound(null)).toEqual(DEFAULT_OWN_SOUND);
    expect(outputVolume(0.5, { volume: 0.5, effects: 1, muted: false })).toBe(0.25);
  });
});

it('formats durations', () => {
  expect(formatDuration(187)).toBe('3:07');
  expect(formatDuration(3725)).toBe('1:02:05');
});
